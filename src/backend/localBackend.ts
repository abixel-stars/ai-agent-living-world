/**
 * Local simulation backend: implements the same surface as the Phase 3
 * orchestration service, in the browser, with timers. Every record it
 * produces is labeled simulated, so the UI can never present this as
 * real AI work. Used only when no API base URL is configured (or the
 * configured service is unreachable).
 */
import { AGENTS } from '../data/worldData'
import type {
  ActionItem,
  AnalyticsResponse,
  ApiErrorBody,
  ChatRequest,
  ChatResponse,
  LayoutProp,
  MeetingInput,
  MeetingRecord,
  MeetingTurn,
  ServerEvent,
  StatusResponse,
  SubtaskRecord,
  TaskEventRecord,
  TaskEventType,
  TaskInput,
  TaskRecord,
} from './protocol'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

function nowIso(): string {
  return new Date().toISOString()
}

const STEP_DELAY_MS = 1100
const TURN_INTERVAL_MS = 6000

const DECOMPOSE_TEMPLATE: Array<{ title: string; assigneeId: string }> = [
  { title: 'Susun rencana dan ruang lingkup', assigneeId: 'rizky' },
  { title: 'Implementasi awal', assigneeId: 'bimo' },
  { title: 'Periksa hasil dan catat temuan', assigneeId: 'ayu' },
  { title: 'Eksekusi serah terima', assigneeId: 'fajar' },
]

function agentById(id: string) {
  return AGENTS.find((a) => a.id === id) ?? AGENTS[0]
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
  const openers = [
    `Dari sisi ${agent.role}, saya melihat topik "${topic}" perlu langkah awal yang jelas.`,
    `Saya setuju arahnya. Usulan saya: pecah "${topic}" jadi langkah kecil yang bisa diperiksa.`,
    `Catatan dari ${agent.role}: risiko terbesarnya ada di bagian yang belum terukur, jadi kita ukur dulu.`,
    `Saya bisa mengambil bagian eksekusinya setelah rencananya disepakati bersama.`,
  ]
  const base = openers[index % openers.length]
  return goal ? `${base} Tujuannya: ${goal}.` : base
}

function buildMinutes(meeting: MeetingRecord): string {
  const names = meeting.inviteeIds.map((id) => agentById(id).name).join(', ')
  const perSpeaker = new Map<string, number>()
  for (const turn of meeting.turns) {
    perSpeaker.set(turn.speakerId, (perSpeaker.get(turn.speakerId) ?? 0) + 1)
  }
  const lines = [...perSpeaker.entries()].map(
    ([id, n]) => `${agentById(id).name}: ${n} giliran bicara`,
  )
  return (
    `Notulen simulasi rapat "${meeting.topic}". Peserta: ${names}. ` +
    `Total ${meeting.turns.length} giliran bicara. ${lines.join('. ')}. ` +
    `Tujuan: ${meeting.goal || 'tidak ditulis'}. ` +
    'Notulen ini dibuat dari giliran bicara simulasi, bukan dari model AI.'
  )
}

interface RunningHandle {
  timers: ReturnType<typeof setTimeout>[]
}

export class LocalBackend {
  kind = 'local' as const
  private tasks = new Map<string, TaskRecord>()
  private meetings = new Map<string, MeetingRecord>()
  private chatCount = 0
  private listeners = new Set<(e: ServerEvent) => void>()
  private runners = new Map<string, RunningHandle>()
  private meetingTimers = new Map<string, ReturnType<typeof setInterval>>()
  private layoutProps: LayoutProp[] = []
  private eventSeq = 0

  subscribe(listener: (e: ServerEvent) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit(event: ServerEvent): void {
    for (const listener of [...this.listeners]) listener(event)
  }

  private pushEvent(task: TaskRecord, type: TaskEventType, label: string, detail?: string): TaskEventRecord {
    const event: TaskEventRecord = {
      id: uid('evt'),
      taskId: task.id,
      type,
      label,
      agentId: task.assigneeId,
      at: nowIso(),
      detail,
    }
    task.events.push(event)
    task.updatedAt = nowIso()
    this.emit({ type: 'task.event', taskId: task.id, event, task: { ...task } })
    return event
  }

  async status(): Promise<StatusResponse> {
    return {
      mode: 'simulated',
      backendConfigured: false,
      llmConfigured: false,
      version: '1',
    }
  }

  async listTasks(): Promise<TaskRecord[]> {
    return [...this.tasks.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  async getTask(id: string): Promise<TaskRecord> {
    const task = this.tasks.get(id)
    if (!task) throw new ApiError(404, 'Tugas tidak ditemukan.')
    return task
  }

  private makeSubtasks(input: TaskInput, assigneeId: string): SubtaskRecord[] {
    if (input.autoDecompose) {
      return DECOMPOSE_TEMPLATE.map((t) => ({
        id: uid('sub'),
        title: t.title,
        assigneeId: t.assigneeId,
        status: 'pending' as const,
      }))
    }
    if (input.subtasks && input.subtasks.length > 0) {
      return input.subtasks.map((s) => ({
        id: uid('sub'),
        title: s.title,
        assigneeId: s.assigneeId ?? assigneeId,
        status: 'pending' as const,
      }))
    }
    return [
      {
        id: uid('sub'),
        title: input.title,
        assigneeId,
        status: 'pending' as const,
      },
    ]
  }

  async createTask(input: TaskInput): Promise<TaskRecord> {
    const title = input.title.trim()
    if (!title) throw new ApiError(400, 'Judul tugas wajib diisi.')
    const assigneeId = input.assigneeId && AGENTS.some((a) => a.id === input.assigneeId)
      ? input.assigneeId
      : 'bimo'
    const task: TaskRecord = {
      id: uid('task'),
      title,
      description: input.description?.trim() ?? '',
      assigneeId,
      priority: input.priority ?? 'normal',
      status: input.requiresApproval ? 'awaiting_approval' : 'queued',
      progress: 0,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      requiresApproval: Boolean(input.requiresApproval),
      simulated: true,
      costRp: 0,
      tokensUsed: 0,
      attempts: 0,
      maxRetries: input.maxRetries ?? 2,
      subtasks: this.makeSubtasks(input, assigneeId),
      events: [],
    }
    this.tasks.set(task.id, task)
    this.pushEvent(task, 'task.created', `Tugas dibuat: ${task.title}`)
    this.pushEvent(task, 'task.assigned', `Ditugaskan ke ${agentById(assigneeId).name}`)
    return task
  }

  private clearRunner(id: string): void {
    const handle = this.runners.get(id)
    if (handle) {
      for (const timer of handle.timers) clearTimeout(timer)
      this.runners.delete(id)
    }
  }

  private updateProgress(task: TaskRecord): void {
    const done = task.subtasks.filter((s) => s.status === 'completed').length
    task.progress = task.subtasks.length === 0 ? 0 : Math.round((done / task.subtasks.length) * 100)
  }

  private buildArtifact(task: TaskRecord): void {
    const sections = task.subtasks.map((s) => {
      const detail = s.detail ?? 'Langkah simulasi selesai tanpa panggilan model AI.'
      return `## ${s.title}\nPelaksana: ${agentById(s.assigneeId).name} (${agentById(s.assigneeId).role})\n${detail}`
    })
    task.artifact = {
      filename: `hasil-${task.id}.txt`,
      contentType: 'text/plain',
      content:
        `${task.title}\n${task.description ? `${task.description}\n` : ''}\n` +
        `Dibuat dalam mode simulasi. Bukan hasil kerja model AI.\n\n${sections.join('\n\n')}\n`,
    }
  }

  private scheduleStep(task: TaskRecord): void {
    const handle: RunningHandle = { timers: [] }
    this.runners.set(task.id, handle)
    const step = () => {
      const current = this.tasks.get(task.id)
      if (!current || current.status !== 'running') return
      const next = current.subtasks.find((s) => s.status === 'pending' || s.status === 'running')
      if (!next) {
        this.buildArtifact(current)
        current.status = 'completed'
        current.finishedAt = nowIso()
        this.updateProgress(current)
        this.pushEvent(current, 'task.completed', `Tugas selesai: ${current.title}`)
        this.runners.delete(current.id)
        return
      }
      if (next.status === 'pending') {
        next.status = 'running'
        this.pushEvent(current, 'llm.thinking', `${agentById(next.assigneeId).name} memikirkan langkah: ${next.title}`)
        handle.timers.push(setTimeout(step, STEP_DELAY_MS))
        return
      }
      this.pushEvent(current, 'tool.executing', `Alat write_artifact: menulis bagian "${next.title}"`, 'Alat simulasi, tanpa akses eksternal')
      handle.timers.push(
        setTimeout(() => {
          const again = this.tasks.get(task.id)
          if (!again || again.status !== 'running') return
          this.pushEvent(again, 'tool.completed', `Alat write_artifact selesai untuk "${next.title}"`)
          next.status = 'completed'
          next.detail = `Bagian "${next.title}" ditulis sebagai artefak teks simulasi.`
          this.updateProgress(again)
          this.pushEvent(again, 'subtask.completed', `Subtugas selesai: ${next.title}`)
          this.scheduleStep(again)
        }, STEP_DELAY_MS),
      )
    }
    handle.timers.push(setTimeout(step, STEP_DELAY_MS))
  }

  async runTask(id: string): Promise<TaskRecord> {
    const task = await this.getTask(id)
    if (task.status === 'awaiting_approval') {
      throw new ApiError(409, 'Tugas menunggu persetujuan. Setujui dulu sebelum dijalankan.')
    }
    if (task.status !== 'queued' && task.status !== 'paused') {
      throw new ApiError(409, `Tugas berstatus ${task.status}, tidak bisa dijalankan.`)
    }
    if (task.status === 'queued') {
      task.attempts += 1
      task.startedAt = nowIso()
    }
    task.status = 'running'
    this.pushEvent(task, 'task.started', `Tugas dimulai: ${task.title}`)
    this.scheduleStep(task)
    return task
  }

  async pauseTask(id: string): Promise<TaskRecord> {
    const task = await this.getTask(id)
    if (task.status !== 'running') throw new ApiError(409, 'Hanya tugas berjalan yang bisa dijeda.')
    this.clearRunner(id)
    task.status = 'paused'
    this.pushEvent(task, 'task.paused', `Tugas dijeda: ${task.title}`)
    return task
  }

  async resumeTask(id: string): Promise<TaskRecord> {
    const task = await this.getTask(id)
    if (task.status !== 'paused') throw new ApiError(409, 'Hanya tugas jeda yang bisa dilanjutkan.')
    task.status = 'running'
    this.pushEvent(task, 'task.resumed', `Tugas dilanjutkan: ${task.title}`)
    this.scheduleStep(task)
    return task
  }

  async cancelTask(id: string): Promise<TaskRecord> {
    const task = await this.getTask(id)
    if (task.status === 'completed' || task.status === 'cancelled') {
      throw new ApiError(409, `Tugas berstatus ${task.status}, tidak bisa dibatalkan.`)
    }
    this.clearRunner(id)
    for (const sub of task.subtasks) {
      if (sub.status === 'pending' || sub.status === 'running') sub.status = 'cancelled'
    }
    task.status = 'cancelled'
    task.finishedAt = nowIso()
    this.updateProgress(task)
    this.pushEvent(task, 'task.cancelled', `Tugas dibatalkan: ${task.title}`)
    return task
  }

  async retryTask(id: string): Promise<TaskRecord> {
    const task = await this.getTask(id)
    if (task.status !== 'failed' && task.status !== 'cancelled' && task.status !== 'timed_out') {
      throw new ApiError(409, 'Hanya tugas gagal, batal, atau timeout yang bisa diulang.')
    }
    if (task.attempts > task.maxRetries) {
      throw new ApiError(409, 'Batas percobaan ulang tercapai.')
    }
    for (const sub of task.subtasks) {
      if (sub.status === 'failed' || sub.status === 'cancelled') sub.status = 'pending'
    }
    task.status = 'queued'
    task.error = undefined
    task.finishedAt = undefined
    this.updateProgress(task)
    this.pushEvent(task, 'task.retried', `Tugas diulang: ${task.title}`)
    return task
  }

  async approveTask(id: string): Promise<TaskRecord> {
    const task = await this.getTask(id)
    if (task.status !== 'awaiting_approval') {
      throw new ApiError(409, 'Tugas tidak menunggu persetujuan.')
    }
    task.status = 'queued'
    task.approvedBy = 'Abi (Owner)'
    this.pushEvent(task, 'task.approved', `Tugas disetujui: ${task.title}`)
    return task
  }

  async sendChat(req: ChatRequest): Promise<ChatResponse> {
    if (!req.message.trim()) throw new ApiError(400, 'Pesan kosong.')
    this.chatCount += 1
    return {
      reply: simulatedReply(req.agentId, req.message),
      simulated: true,
    }
  }

  async listMeetings(): Promise<MeetingRecord[]> {
    return [...this.meetings.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  async createMeeting(input: MeetingInput): Promise<MeetingRecord> {
    if (!input.topic.trim()) throw new ApiError(400, 'Topik rapat wajib diisi.')
    const inviteeIds = input.inviteeIds.filter((id) => AGENTS.some((a) => a.id === id))
    if (inviteeIds.length === 0) throw new ApiError(400, 'Undang minimal satu agent.')
    const meeting: MeetingRecord = {
      id: uid('meet'),
      topic: input.topic.trim(),
      goal: input.goal?.trim() ?? '',
      inviteeIds,
      location: input.location,
      status: 'scheduled',
      createdAt: nowIso(),
      turns: [],
      actionItems: [],
    }
    this.meetings.set(meeting.id, meeting)
    return meeting
  }

  async startMeeting(id: string): Promise<MeetingRecord> {
    const meeting = this.meetings.get(id)
    if (!meeting) throw new ApiError(404, 'Rapat tidak ditemukan.')
    if (meeting.status !== 'scheduled') throw new ApiError(409, 'Hanya rapat terjadwal yang bisa dimulai.')
    meeting.status = 'active'
    meeting.startedAt = nowIso()
    let turnIndex = 0
    const timer = setInterval(() => {
      const current = this.meetings.get(id)
      if (!current || current.status !== 'active') {
        clearInterval(timer)
        return
      }
      const speakerId = current.inviteeIds[turnIndex % current.inviteeIds.length]
      const turn: MeetingTurn = {
        id: uid('turn'),
        speakerId,
        text: simulatedTurnText(speakerId, current.topic, current.goal, turnIndex),
        at: nowIso(),
        simulated: true,
      }
      turnIndex += 1
      current.turns.push(turn)
      this.emit({ type: 'meeting.turn', meetingId: id, turn })
    }, TURN_INTERVAL_MS)
    this.meetingTimers.set(id, timer)
    return meeting
  }

  async endMeeting(id: string): Promise<MeetingRecord> {
    const meeting = this.meetings.get(id)
    if (!meeting) throw new ApiError(404, 'Rapat tidak ditemukan.')
    if (meeting.status !== 'active') throw new ApiError(409, 'Hanya rapat aktif yang bisa diakhiri.')
    const timer = this.meetingTimers.get(id)
    if (timer) clearInterval(timer)
    this.meetingTimers.delete(id)
    meeting.status = 'done'
    meeting.endedAt = nowIso()
    meeting.minutes = buildMinutes(meeting)
    this.emit({ type: 'meeting.ended', meeting: { ...meeting } })
    return meeting
  }

  async addActionItem(
    meetingId: string,
    title: string,
    assigneeId: string,
  ): Promise<MeetingRecord> {
    const meeting = this.meetings.get(meetingId)
    if (!meeting) throw new ApiError(404, 'Rapat tidak ditemukan.')
    if (!title.trim()) throw new ApiError(400, 'Judul action item wajib diisi.')
    const item: ActionItem = {
      id: uid('act'),
      title: title.trim(),
      assigneeId: AGENTS.some((a) => a.id === assigneeId) ? assigneeId : meeting.inviteeIds[0],
      done: false,
    }
    meeting.actionItems.push(item)
    return meeting
  }

  async setActionItem(
    meetingId: string,
    itemId: string,
    patch: { done?: boolean; createTask?: boolean },
  ): Promise<{ meeting: MeetingRecord; taskId?: string }> {
    const meeting = this.meetings.get(meetingId)
    if (!meeting) throw new ApiError(404, 'Rapat tidak ditemukan.')
    const item = meeting.actionItems.find((a) => a.id === itemId)
    if (!item) throw new ApiError(404, 'Action item tidak ditemukan.')
    if (typeof patch.done === 'boolean') item.done = patch.done
    let taskId: string | undefined
    if (patch.createTask && !item.taskId) {
      const task = await this.createTask({
        title: item.title,
        description: `Action item dari rapat "${meeting.topic}".`,
        assigneeId: item.assigneeId,
      })
      item.taskId = task.id
      taskId = task.id
    }
    return { meeting, taskId }
  }

  async getLayout(): Promise<LayoutProp[]> {
    try {
      const raw = localStorage.getItem('aac-layout-v1')
      if (raw) {
        const parsed = JSON.parse(raw) as LayoutProp[]
        this.layoutProps = parsed
      }
    } catch {
      // Corrupt local layout is ignored; the built-in house stays.
    }
    return [...this.layoutProps]
  }

  async saveLayout(props: LayoutProp[]): Promise<LayoutProp[]> {
    this.layoutProps = [...props]
    try {
      localStorage.setItem('aac-layout-v1', JSON.stringify(props))
    } catch {
      // Storage full or blocked: layout stays in memory for this session.
    }
    this.emit({ type: 'layout.changed', props: [...props] })
    return [...props]
  }

  async getAnalytics(activityMinutes: Record<string, number>): Promise<AnalyticsResponse> {
    const tasks = [...this.tasks.values()]
    const meetings = [...this.meetings.values()]
    return {
      totals: {
        tasks: tasks.length,
        completed: tasks.filter((t) => t.status === 'completed').length,
        failed: tasks.filter((t) => t.status === 'failed').length,
        running: tasks.filter((t) => t.status === 'running').length,
        queued: tasks.filter((t) => t.status === 'queued' || t.status === 'awaiting_approval').length,
        meetings: meetings.length,
        chatMessages: this.chatCount,
      },
      perAgent: AGENTS.map((a) => ({
        agentId: a.id,
        completed: tasks.filter((t) => t.assigneeId === a.id && t.status === 'completed').length,
        failed: tasks.filter((t) => t.assigneeId === a.id && t.status === 'failed').length,
        running: tasks.filter((t) => t.assigneeId === a.id && t.status === 'running').length,
      })),
      activityMinutes: { ...activityMinutes },
      costRp: 0,
      tokensUsed: 0,
      generatedAt: nowIso(),
    }
  }

  /** Keep the unused-event counter honest for linters: events carry ids. */
  nextEventId(): string {
    this.eventSeq += 1
    return `evt_local_${this.eventSeq}`
  }
}

export type { ApiErrorBody }
