import { AGENTS, DECOMPOSE_TEMPLATE, agentById, isKnownAgentId } from './agents.js'
import { LLM_CONFIGURED, config } from './config.js'
import { ApiError } from './errors.js'
import { callLlm, llmCostRp, type LlmMessage } from './llm.js'
import { PROTOCOL_VERSION, type ActionItem, type AnalyticsResponse, type ChatResponse, type LayoutProp, type MeetingRecord, type MeetingTurn, type ServerEvent, type StatusResponse, type SubtaskRecord, type TaskEventRecord, type TaskEventType, type TaskRecord } from './types.js'
import { appendArtifactSection, readNote, withToolTimeout } from './tools.js'
import { newId, nowIso, type Store } from './store.js'
import type { ActionItemPatch, CreateMeetingInput, CreateTaskInput } from './validate.js'

/**
 * Task execution, meetings, chat, layout, and analytics. The worker is
 * a setInterval tick: each tick advances every running task by one
 * step phase and checks active meetings for their next turn. Pause
 * applies at a subtask boundary; an in-flight step finishes first.
 * Timeouts are checked between steps.
 */

type SseListener = (event: ServerEvent) => void

const listeners = new Set<SseListener>()

export function subscribeSse(listener: SseListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function broadcast(event: ServerEvent): void {
  for (const listener of [...listeners]) {
    try {
      listener(event)
    } catch {
      // A broken SSE listener must never stop the worker.
    }
  }
}

export function pingEvent(): ServerEvent {
  return { type: 'ping', at: nowIso() }
}

class StepFailed extends Error {}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}...` : text
}

function snapshot<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

interface TaskExec {
  buffer: string
  busy: boolean
  phase: 'ready' | 'thinkingDone'
  stepText: string
  stepTokens: number
}

interface MeetingExec {
  busy: boolean
  lastTurnAt: number
  nextIndex: number
}

const TURN_OPENERS = [
  (agent: string, topic: string): string =>
    `Dari sisi ${agent}, saya melihat topik "${topic}" perlu langkah awal yang jelas.`,
  (agent: string, topic: string): string =>
    `Saya setuju arahnya. Usulan saya: pecah "${topic}" jadi langkah kecil yang bisa diperiksa.`,
  (agent: string, topic: string): string =>
    `Catatan dari ${agent}: risiko terbesarnya ada di bagian yang belum terukur, jadi kita ukur dulu.`,
  (_agent: string, _topic: string): string =>
    'Saya bisa mengambil bagian eksekusinya setelah rencananya disepakati bersama.',
]

function simulatedStepText(task: TaskRecord, subtask: SubtaskRecord): string {
  const agent = agentById(subtask.assigneeId)
  return (
    `[Simulasi] ${agent.name} (${agent.role}) mengerjakan "${subtask.title}" ` +
    `untuk tugas "${task.title}". Hasil: langkah ini selesai dan dicatat dalam artefak teks. ` +
    'Ini bukan hasil kerja model AI.'
  )
}

function simulatedReply(agentId: string, message: string): string {
  const agent = agentById(agentId)
  const lower = message.toLowerCase()
  if (lower.includes('status') || lower.includes('tugas') || lower.includes('kerja')) {
    return (
      `Saya ${agent.name} (${agent.role}). Ini jawaban simulasi, bukan dari model AI: ` +
      'saya siap menerima tugas lewat panel Tasks. Tugas yang sedang berjalan bisa dilihat di sana, ' +
      'dan hasilnya dicatat sebagai artefak teks setelah selesai.'
    )
  }
  if (lower.includes('rapat') || lower.includes('meeting')) {
    return (
      `Saya ${agent.name} (${agent.role}). Ini jawaban simulasi, bukan dari model AI: ` +
      'rapat bisa dibuat dari panel Meetings, dan notulennya dicatat di sana setelah rapat selesai.'
    )
  }
  return (
    `Saya ${agent.name} (${agent.role}). Ini jawaban simulasi, bukan dari model AI. ` +
    `Saya mencatat pesanmu: "${message}". Untuk pekerjaan nyata, hubungkan provider AI di layanan backend, ` +
    'lalu kirim tugas lewat panel Tasks.'
  )
}

function simulatedTurnText(speakerId: string, topic: string, goal: string, index: number): string {
  const agent = agentById(speakerId)
  const opener = TURN_OPENERS[index % TURN_OPENERS.length](agent.role, topic)
  return goal ? `${opener} Tujuannya: ${goal}.` : opener
}

function buildMinutes(meeting: MeetingRecord, simulated: boolean): string {
  const names = meeting.inviteeIds.map((id) => agentById(id).name).join(', ')
  const perSpeaker = new Map<string, number>()
  for (const turn of meeting.turns) {
    perSpeaker.set(turn.speakerId, (perSpeaker.get(turn.speakerId) ?? 0) + 1)
  }
  const lines = [...perSpeaker.entries()].map(
    ([id, count]) => `${agentById(id).name}: ${count} giliran bicara`,
  )
  const lastPerSpeaker = new Map<string, string>()
  for (const turn of meeting.turns) {
    lastPerSpeaker.set(turn.speakerId, turn.text)
  }
  const lastLines = [...lastPerSpeaker.entries()].map(
    ([id, text]) => `${agentById(id).name}: "${text}"`,
  )
  const base =
    `Notulen rapat "${meeting.topic}". Peserta: ${names}. ` +
    `Total ${meeting.turns.length} giliran bicara. ${lines.join('. ')}. ` +
    `Tujuan: ${meeting.goal || 'tidak ditulis'}. ` +
    `Ucapan terakhir tiap pembicara: ${lastLines.join(' ')}`
  return simulated
    ? `${base} Notulen ini dibuat dari giliran bicara simulasi, bukan dari model AI.`
    : base
}

export class Engine {
  private readonly exec = new Map<string, TaskExec>()
  private readonly meetingExec = new Map<string, MeetingExec>()
  private timer: ReturnType<typeof setInterval> | null = null
  private ticking = false

  constructor(private readonly store: Store) {}

  start(): void {
    if (this.timer !== null) return
    this.timer = setInterval(() => {
      void this.tick()
    }, 500)
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  // -- status -----------------------------------------------------------

  status(): StatusResponse {
    const response: StatusResponse = {
      mode: LLM_CONFIGURED ? 'live' : 'simulated',
      backendConfigured: true,
      llmConfigured: LLM_CONFIGURED,
      version: PROTOCOL_VERSION,
    }
    if (LLM_CONFIGURED) {
      response.provider = config.llmProvider
      response.model = config.llmModel
    }
    return response
  }

  // -- tasks ------------------------------------------------------------

  listTasks(): TaskRecord[] {
    return [...this.store.state.tasks]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((task) => snapshot(task))
  }

  getTask(id: string): TaskRecord {
    return snapshot(this.getTaskOrThrow(id))
  }

  private getTaskOrThrow(id: string): TaskRecord {
    const task = this.store.state.tasks.find((candidate) => candidate.id === id)
    if (task === undefined) throw new ApiError(404, 'Tugas tidak ditemukan.')
    return task
  }

  private makeSubtasks(input: CreateTaskInput): SubtaskRecord[] {
    if (input.autoDecompose) {
      return DECOMPOSE_TEMPLATE.map((template) => ({
        id: newId(),
        title: template.title,
        assigneeId: template.assigneeId,
        status: 'pending' as const,
      }))
    }
    if (input.subtasks.length > 0) {
      return input.subtasks.map((subtask) => ({
        id: newId(),
        title: subtask.title,
        assigneeId: subtask.assigneeId ?? input.assigneeId,
        status: 'pending' as const,
      }))
    }
    return [
      {
        id: newId(),
        title: input.title,
        assigneeId: input.assigneeId,
        status: 'pending' as const,
      },
    ]
  }

  createTask(input: CreateTaskInput): TaskRecord {
    const task: TaskRecord = {
      id: newId(),
      title: input.title,
      description: input.description,
      assigneeId: input.assigneeId,
      priority: input.priority,
      status: input.requiresApproval ? 'awaiting_approval' : 'queued',
      progress: 0,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      requiresApproval: input.requiresApproval,
      simulated: !LLM_CONFIGURED,
      costRp: 0,
      tokensUsed: 0,
      attempts: 0,
      maxRetries: input.maxRetries,
      subtasks: this.makeSubtasks(input),
      events: [],
    }
    this.store.state.tasks.push(task)
    this.pushEvent(task, 'task.created', `Tugas dibuat: ${task.title}`, task.assigneeId)
    this.pushEvent(
      task,
      'task.assigned',
      `Ditugaskan ke ${agentById(task.assigneeId).name}`,
      task.assigneeId,
    )
    void this.store.save()
    return snapshot(task)
  }

  runTask(id: string): TaskRecord {
    const task = this.getTaskOrThrow(id)
    if (task.status === 'awaiting_approval') {
      throw new ApiError(409, 'Tugas menunggu persetujuan. Setujui dulu sebelum dijalankan.')
    }
    if (task.status !== 'queued') {
      throw new ApiError(409, `Tugas berstatus ${task.status}, tidak bisa dijalankan.`)
    }
    this.exec.delete(id)
    task.attempts += 1
    task.startedAt = nowIso()
    task.status = 'running'
    this.pushEvent(task, 'task.started', `Tugas dimulai: ${task.title}`, task.assigneeId)
    void this.store.save()
    return snapshot(task)
  }

  pauseTask(id: string): TaskRecord {
    const task = this.getTaskOrThrow(id)
    if (task.status !== 'running') {
      throw new ApiError(409, 'Hanya tugas berjalan yang bisa dijeda.')
    }
    task.status = 'paused'
    this.pushEvent(task, 'task.paused', `Tugas dijeda: ${task.title}`, task.assigneeId)
    void this.store.save()
    return snapshot(task)
  }

  resumeTask(id: string): TaskRecord {
    const task = this.getTaskOrThrow(id)
    if (task.status !== 'paused') {
      throw new ApiError(409, 'Hanya tugas jeda yang bisa dilanjutkan.')
    }
    task.status = 'running'
    this.pushEvent(task, 'task.resumed', `Tugas dilanjutkan: ${task.title}`, task.assigneeId)
    void this.store.save()
    return snapshot(task)
  }

  cancelTask(id: string): TaskRecord {
    const task = this.getTaskOrThrow(id)
    if (
      task.status !== 'queued' &&
      task.status !== 'awaiting_approval' &&
      task.status !== 'running' &&
      task.status !== 'paused'
    ) {
      throw new ApiError(409, `Tugas berstatus ${task.status}, tidak bisa dibatalkan.`)
    }
    this.exec.delete(id)
    for (const subtask of task.subtasks) {
      if (subtask.status === 'pending' || subtask.status === 'running') {
        subtask.status = 'cancelled'
      }
    }
    task.status = 'cancelled'
    task.finishedAt = nowIso()
    this.updateProgress(task)
    this.pushEvent(task, 'task.cancelled', `Tugas dibatalkan: ${task.title}`, task.assigneeId)
    void this.store.save()
    return snapshot(task)
  }

  retryTask(id: string): TaskRecord {
    const task = this.getTaskOrThrow(id)
    if (task.status !== 'failed' && task.status !== 'cancelled' && task.status !== 'timed_out') {
      throw new ApiError(409, 'Hanya tugas gagal, batal, atau timeout yang bisa diulang.')
    }
    this.exec.delete(id)
    for (const subtask of task.subtasks) {
      if (subtask.status === 'failed' || subtask.status === 'cancelled' || subtask.status === 'running') {
        subtask.status = 'pending'
      }
    }
    task.status = 'queued'
    task.error = undefined
    task.finishedAt = undefined
    task.startedAt = undefined
    task.artifact = undefined
    this.updateProgress(task)
    this.pushEvent(task, 'task.retried', `Tugas diulang: ${task.title}`, task.assigneeId)
    void this.store.save()
    return snapshot(task)
  }

  approveTask(id: string, approvedBy?: string): TaskRecord {
    const task = this.getTaskOrThrow(id)
    if (task.status !== 'awaiting_approval') {
      throw new ApiError(409, 'Tugas tidak menunggu persetujuan.')
    }
    task.status = 'queued'
    task.approvedBy = approvedBy ?? 'Abi (Owner)'
    this.pushEvent(task, 'task.approved', `Tugas disetujui: ${task.title}`, task.assigneeId)
    void this.store.save()
    return snapshot(task)
  }

  getArtifact(id: string): TaskRecord['artifact'] {
    const task = this.getTaskOrThrow(id)
    if (task.artifact === undefined) {
      throw new ApiError(404, 'Artefak belum tersedia untuk tugas ini.')
    }
    return snapshot(task.artifact)
  }

  // -- worker -----------------------------------------------------------

  private async tick(): Promise<void> {
    if (this.ticking) return
    this.ticking = true
    try {
      const now = Date.now()
      for (const task of this.store.state.tasks) {
        if (task.status !== 'running') continue
        if (this.isTimedOut(task, now)) {
          this.timeOutTask(task)
          continue
        }
        await this.advanceTask(task)
      }
      for (const meeting of this.store.state.meetings) {
        if (meeting.status === 'active') {
          await this.maybeTurn(meeting, now)
        }
      }
    } finally {
      this.ticking = false
    }
  }

  private isTimedOut(task: TaskRecord, now: number): boolean {
    if (task.startedAt === undefined) return false
    return now - Date.parse(task.startedAt) > config.taskTimeoutMs
  }

  private timeOutTask(task: TaskRecord): void {
    this.exec.delete(task.id)
    for (const subtask of task.subtasks) {
      if (subtask.status === 'running') subtask.status = 'failed'
    }
    task.status = 'timed_out'
    task.finishedAt = nowIso()
    task.error = `Tugas kehabisan waktu setelah ${config.taskTimeoutMs} ms.`
    this.updateProgress(task)
    this.pushEvent(
      task,
      'task.timed_out',
      `Tugas kehabisan waktu: ${task.title}`,
      task.assigneeId,
      task.error,
    )
    void this.store.save()
  }

  private execFor(id: string): TaskExec {
    let entry = this.exec.get(id)
    if (entry === undefined) {
      entry = { buffer: '', busy: false, phase: 'ready', stepText: '', stepTokens: 0 }
      this.exec.set(id, entry)
    }
    return entry
  }

  private async advanceTask(task: TaskRecord): Promise<void> {
    const exec = this.execFor(task.id)
    if (exec.busy) return
    if (task.status !== 'running') return
    const next = task.subtasks.find(
      (subtask) => subtask.status === 'pending' || subtask.status === 'running',
    )
    if (next === undefined) {
      this.finishTask(task)
      return
    }
    exec.busy = true
    try {
      if (exec.phase === 'ready') {
        if (next.status === 'pending') next.status = 'running'
        this.pushEvent(
          task,
          'llm.thinking',
          `${agentById(next.assigneeId).name} memikirkan langkah: ${next.title}`,
          next.assigneeId,
        )
        const result = await this.runStepWithRetries(task, next)
        const statusAfterStep: string = task.status
        if (
          statusAfterStep === 'cancelled' ||
          statusAfterStep === 'timed_out' ||
          statusAfterStep === 'failed'
        ) {
          return
        }
        exec.stepText = result.text
        exec.stepTokens = result.tokens
        exec.phase = 'thinkingDone'
        task.tokensUsed += result.tokens
        task.costRp += llmCostRp(result.tokens)
        task.updatedAt = nowIso()
        void this.store.save()
      } else {
        if (task.status !== 'running' && task.status !== 'paused') return
        this.pushEvent(
          task,
          'tool.executing',
          `Alat write_artifact: menulis bagian "${next.title}"`,
          next.assigneeId,
          `write_artifact, bagian: "${truncate(next.title, 80)}"`,
        )
        exec.buffer = await withToolTimeout(
          () => Promise.resolve(appendArtifactSection(exec.buffer, next.title, exec.stepText)),
          config.toolTimeoutMs,
          'write_artifact',
        )
        if (task.status !== 'running' && task.status !== 'paused') return
        this.pushEvent(
          task,
          'tool.completed',
          `Alat write_artifact selesai untuk "${next.title}"`,
          next.assigneeId,
        )
        next.status = 'completed'
        next.detail = exec.stepText
        exec.phase = 'ready'
        exec.stepText = ''
        exec.stepTokens = 0
        this.updateProgress(task)
        this.pushEvent(task, 'subtask.completed', `Subtugas selesai: ${next.title}`, next.assigneeId)
        if (
          !task.subtasks.some(
            (subtask) => subtask.status === 'pending' || subtask.status === 'running',
          )
        ) {
          this.finishTask(task)
        } else {
          void this.store.save()
        }
      }
    } catch (error) {
      const message =
        error instanceof StepFailed
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Langkah gagal tanpa pesan error.'
      this.failTask(task, message)
    } finally {
      exec.busy = false
    }
  }

  private async runStepWithRetries(
    task: TaskRecord,
    subtask: SubtaskRecord,
  ): Promise<{ text: string; tokens: number }> {
    if (!LLM_CONFIGURED) {
      return { text: simulatedStepText(task, subtask), tokens: 0 }
    }
    const agent = agentById(subtask.assigneeId)
    const userText =
      `Kerjakan subtugas berikut untuk tugas "${task.title}".\n` +
      `Deskripsi tugas: ${task.description || 'tidak ada deskripsi.'}\n` +
      `Subtugas: ${subtask.title}.\n` +
      `Konteks: ${readNote()}\n` +
      'Tulis hasil kerja singkat dalam 3 sampai 6 kalimat, Bahasa Indonesia.'
    let lastError: unknown
    const attempts = task.maxRetries + 1
    for (let i = 0; i < attempts; i++) {
      try {
        const result = await callLlm(agent.systemPrompt, [{ role: 'user', text: userText }])
        return { text: result.text, tokens: result.tokensUsed }
      } catch (error) {
        lastError = error
        if (i < attempts - 1) await sleep(1000)
      }
    }
    throw new StepFailed(
      lastError instanceof Error ? lastError.message : 'Provider AI gagal menjawab.',
    )
  }

  private finishTask(task: TaskRecord): void {
    const sections = task.subtasks.map((subtask) => {
      const agent = agentById(subtask.assigneeId)
      return (
        `## ${subtask.title}\nPelaksana: ${agent.name} (${agent.role})\n` +
        `${subtask.detail ?? 'Langkah selesai tanpa detail.'}`
      )
    })
    const modeLine = task.simulated
      ? 'Dibuat dalam mode simulasi. Bukan hasil kerja model AI.'
      : `Dibuat dalam mode live oleh model ${config.llmModel}.`
    const header = task.description
      ? `${task.title}\n${task.description}\n`
      : `${task.title}\n`
    task.artifact = {
      filename: `hasil-${task.id}.txt`,
      contentType: 'text/plain',
      content: `${header}\n${modeLine}\n\n${sections.join('\n\n')}\n`,
    }
    task.status = 'completed'
    task.finishedAt = nowIso()
    this.updateProgress(task)
    this.pushEvent(task, 'task.completed', `Tugas selesai: ${task.title}`, task.assigneeId)
    this.exec.delete(task.id)
    void this.store.save()
  }

  private failTask(task: TaskRecord, message: string): void {
    for (const subtask of task.subtasks) {
      if (subtask.status === 'running') subtask.status = 'failed'
    }
    task.status = 'failed'
    task.finishedAt = nowIso()
    task.error = message
    this.updateProgress(task)
    this.pushEvent(task, 'task.failed', `Tugas gagal: ${task.title}`, task.assigneeId, message)
    this.exec.delete(task.id)
    void this.store.save()
  }

  private updateProgress(task: TaskRecord): void {
    const done = task.subtasks.filter((subtask) => subtask.status === 'completed').length
    task.progress =
      task.subtasks.length === 0 ? 0 : Math.round((done / task.subtasks.length) * 100)
    task.updatedAt = nowIso()
  }

  private pushEvent(
    task: TaskRecord,
    type: TaskEventType,
    label: string,
    agentId?: string,
    detail?: string,
  ): TaskEventRecord {
    const event: TaskEventRecord = {
      id: newId(),
      taskId: task.id,
      type,
      label,
      at: nowIso(),
    }
    if (agentId !== undefined) event.agentId = agentId
    if (detail !== undefined) event.detail = detail
    task.events.push(event)
    task.updatedAt = nowIso()
    broadcast({ type: 'task.event', taskId: task.id, event: snapshot(event), task: snapshot(task) })
    return event
  }

  // -- chat -------------------------------------------------------------

  async sendChat(
    agentId: string,
    message: string,
    history: Array<{ role: 'user' | 'agent'; text: string }>,
  ): Promise<ChatResponse> {
    this.store.state.chatMessages += 1
    void this.store.save()
    if (!LLM_CONFIGURED) {
      return { reply: simulatedReply(agentId, message), simulated: true }
    }
    const agent = agentById(agentId)
    const messages: LlmMessage[] = history.map((entry) => ({
      role: entry.role === 'agent' ? 'assistant' : 'user',
      text: entry.text,
    }))
    messages.push({ role: 'user', text: message })
    try {
      const result = await callLlm(agent.systemPrompt, messages)
      return { reply: result.text, simulated: false, model: result.model }
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Provider AI gagal menjawab.'
      throw new ApiError(502, 'Model AI gagal menjawab.', detail)
    }
  }

  // -- meetings ---------------------------------------------------------

  listMeetings(): MeetingRecord[] {
    return [...this.store.state.meetings]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((meeting) => snapshot(meeting))
  }

  getMeeting(id: string): MeetingRecord {
    return snapshot(this.getMeetingOrThrow(id))
  }

  private getMeetingOrThrow(id: string): MeetingRecord {
    const meeting = this.store.state.meetings.find((candidate) => candidate.id === id)
    if (meeting === undefined) throw new ApiError(404, 'Rapat tidak ditemukan.')
    return meeting
  }

  createMeeting(input: CreateMeetingInput): MeetingRecord {
    const meeting: MeetingRecord = {
      id: newId(),
      topic: input.topic,
      goal: input.goal,
      inviteeIds: input.inviteeIds,
      location: input.location,
      status: 'scheduled',
      createdAt: nowIso(),
      turns: [],
      actionItems: [],
    }
    this.store.state.meetings.push(meeting)
    void this.store.save()
    return snapshot(meeting)
  }

  startMeeting(id: string): MeetingRecord {
    const meeting = this.getMeetingOrThrow(id)
    if (meeting.status !== 'scheduled') {
      throw new ApiError(409, 'Hanya rapat terjadwal yang bisa dimulai.')
    }
    meeting.status = 'active'
    meeting.startedAt = nowIso()
    this.meetingExec.set(id, { busy: false, lastTurnAt: Date.now(), nextIndex: 0 })
    void this.store.save()
    return snapshot(meeting)
  }

  private async maybeTurn(meeting: MeetingRecord, now: number): Promise<void> {
    let exec = this.meetingExec.get(meeting.id)
    if (exec === undefined) {
      exec = { busy: false, lastTurnAt: now, nextIndex: meeting.turns.length }
      this.meetingExec.set(meeting.id, exec)
    }
    if (exec.busy) return
    if (now - exec.lastTurnAt < config.turnIntervalMs) return
    exec.busy = true
    try {
      const speakerId = meeting.inviteeIds[exec.nextIndex % meeting.inviteeIds.length]
      const turn = await this.generateTurn(meeting, speakerId, exec.nextIndex)
      meeting.turns.push(turn)
      exec.nextIndex += 1
      exec.lastTurnAt = Date.now()
      broadcast({ type: 'meeting.turn', meetingId: meeting.id, turn: snapshot(turn) })
      void this.store.save()
    } finally {
      exec.busy = false
    }
  }

  private async generateTurn(
    meeting: MeetingRecord,
    speakerId: string,
    index: number,
  ): Promise<MeetingTurn> {
    const templateText = simulatedTurnText(speakerId, meeting.topic, meeting.goal, index)
    if (!LLM_CONFIGURED) {
      return { id: newId(), speakerId, text: templateText, at: nowIso(), simulated: true }
    }
    const agent = agentById(speakerId)
    const recent = meeting.turns
      .slice(-3)
      .map((turn) => `${agentById(turn.speakerId).name}: ${turn.text}`)
      .join('\n')
    const userText =
      `Kamu sedang rapat tentang "${meeting.topic}". Tujuan rapat: ${meeting.goal || 'tidak ditulis.'}\n` +
      `Giliran bicara sebelumnya:\n${recent || 'belum ada.'}\n` +
      `Ucapkan satu giliran bicara singkat, 1 sampai 3 kalimat, Bahasa Indonesia, sebagai ${agent.name}.`
    try {
      const result = await callLlm(agent.systemPrompt, [{ role: 'user', text: userText }])
      return { id: newId(), speakerId, text: result.text, at: nowIso(), simulated: false }
    } catch {
      // Turn generation never fails a meeting: fall back to the template.
      return { id: newId(), speakerId, text: templateText, at: nowIso(), simulated: true }
    }
  }

  async endMeeting(id: string): Promise<MeetingRecord> {
    const meeting = this.getMeetingOrThrow(id)
    if (meeting.status !== 'active') {
      throw new ApiError(409, 'Hanya rapat aktif yang bisa diakhiri.')
    }
    this.meetingExec.delete(id)
    meeting.status = 'done'
    meeting.endedAt = nowIso()
    const templateMinutes = buildMinutes(meeting, !LLM_CONFIGURED)
    if (!LLM_CONFIGURED) {
      meeting.minutes = templateMinutes
    } else {
      try {
        meeting.minutes = await this.generateMinutes(meeting)
      } catch {
        meeting.minutes =
          `${templateMinutes} Catatan: ringkasan model gagal dibuat, memakai ringkasan template.`
      }
    }
    broadcast({ type: 'meeting.ended', meeting: snapshot(meeting) })
    void this.store.save()
    return snapshot(meeting)
  }

  private async generateMinutes(meeting: MeetingRecord): Promise<string> {
    const turnsText = meeting.turns
      .map((turn) => `${agentById(turn.speakerId).name}: ${turn.text}`)
      .join('\n')
    const userText =
      `Buat notulen rapat berikut.\nTopik: ${meeting.topic}\n` +
      `Tujuan: ${meeting.goal || 'tidak ditulis.'}\n` +
      `Peserta: ${meeting.inviteeIds.map((entry) => agentById(entry).name).join(', ')}\n` +
      `Giliran bicara:\n${turnsText || 'tidak ada giliran bicara.'}\n` +
      'Tulis notulen 3 sampai 5 kalimat: apa yang dibahas, kesepakatan, dan langkah berikutnya.'
    const result = await callLlm(
      'Kamu notulis rapat di Agent Automation Corp. Tulis notulen singkat dalam Bahasa Indonesia.',
      [{ role: 'user', text: userText }],
    )
    return result.text
  }

  addActionItem(meetingId: string, title: string, assigneeId?: string): MeetingRecord {
    const meeting = this.getMeetingOrThrow(meetingId)
    const resolvedAssignee =
      assigneeId !== undefined && isKnownAgentId(assigneeId)
        ? assigneeId
        : meeting.inviteeIds[0]
    const item: ActionItem = {
      id: newId(),
      title,
      assigneeId: resolvedAssignee,
      done: false,
    }
    meeting.actionItems.push(item)
    void this.store.save()
    return snapshot(meeting)
  }

  setActionItem(
    meetingId: string,
    itemId: string,
    patch: ActionItemPatch,
  ): { meeting: MeetingRecord; taskId?: string } {
    const meeting = this.getMeetingOrThrow(meetingId)
    const item = meeting.actionItems.find((candidate) => candidate.id === itemId)
    if (item === undefined) throw new ApiError(404, 'Action item tidak ditemukan.')
    if (patch.done !== undefined) item.done = patch.done
    let taskId: string | undefined
    if (patch.createTask === true) {
      if (item.taskId !== undefined) {
        taskId = item.taskId
      } else {
        const task = this.createTask({
          title: item.title,
          description: `Action item dari rapat "${meeting.topic}".`,
          assigneeId: item.assigneeId,
          priority: 'normal',
          subtasks: [],
          requiresApproval: false,
          autoDecompose: false,
          maxRetries: 2,
        })
        item.taskId = task.id
        taskId = task.id
      }
    }
    void this.store.save()
    const result: { meeting: MeetingRecord; taskId?: string } = { meeting: snapshot(meeting) }
    if (taskId !== undefined) result.taskId = taskId
    return result
  }

  // -- layout and analytics ---------------------------------------------

  getLayout(): LayoutProp[] {
    return snapshot(this.store.state.layout)
  }

  saveLayout(props: LayoutProp[]): LayoutProp[] {
    this.store.state.layout = [...props]
    broadcast({ type: 'layout.changed', props: snapshot(props) })
    void this.store.save()
    return snapshot(props)
  }

  analytics(): AnalyticsResponse {
    const tasks = this.store.state.tasks
    const perAgent = AGENTS.map((agent) => ({
      agentId: agent.id,
      completed: tasks.filter(
        (task) => task.assigneeId === agent.id && task.status === 'completed',
      ).length,
      failed: tasks.filter((task) => task.assigneeId === agent.id && task.status === 'failed')
        .length,
      running: tasks.filter((task) => task.assigneeId === agent.id && task.status === 'running')
        .length,
    }))
    return {
      totals: {
        tasks: tasks.length,
        completed: tasks.filter((task) => task.status === 'completed').length,
        failed: tasks.filter((task) => task.status === 'failed').length,
        running: tasks.filter((task) => task.status === 'running').length,
        queued: tasks.filter(
          (task) => task.status === 'queued' || task.status === 'awaiting_approval',
        ).length,
        meetings: this.store.state.meetings.length,
        chatMessages: this.store.state.chatMessages,
      },
      perAgent,
      activityMinutes: { ...this.store.state.activityMinutes },
      costRp: tasks.reduce((sum, task) => sum + task.costRp, 0),
      tokensUsed: tasks.reduce((sum, task) => sum + task.tokensUsed, 0),
      generatedAt: nowIso(),
    }
  }
}
