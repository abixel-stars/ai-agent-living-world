/**
 * Orchestrator: the single entry point the UI uses for Phase 3/4/6 work.
 * Chooses the remote orchestration service when configured and reachable,
 * otherwise the honest local simulation. Every state change flows into
 * the work store, the activity ticker, and the 3D presence overrides
 * (spec section 8: backend events drive avatar behavior).
 */
import { AGENTS } from '../data/worldData'
import { simEngine } from '../simulation/engine'
import { useAppStore } from '../state/useAppStore'
import { MEETING_NODES, MEETING_NODES_BY_ROOM } from '../world/layout'
import { RemoteBackend } from './apiClient'
import { isApiConfigured, readBackendConfig } from './config'
import { LocalBackend } from './localBackend'
import type {
  AnalyticsResponse,
  ChatRequest,
  ChatResponse,
  LayoutProp,
  MeetingInput,
  MeetingRecord,
  ServerEvent,
  StatusResponse,
  TaskInput,
  TaskRecord,
} from './protocol'
import { useWorkStore } from './workStore'

export interface WorkBackend {
  kind: 'local' | 'remote'
  status(): Promise<StatusResponse>
  listTasks(): Promise<TaskRecord[]>
  getTask(id: string): Promise<TaskRecord>
  createTask(input: TaskInput): Promise<TaskRecord>
  runTask(id: string): Promise<TaskRecord>
  pauseTask(id: string): Promise<TaskRecord>
  resumeTask(id: string): Promise<TaskRecord>
  cancelTask(id: string): Promise<TaskRecord>
  retryTask(id: string): Promise<TaskRecord>
  approveTask(id: string): Promise<TaskRecord>
  sendChat(req: ChatRequest): Promise<ChatResponse>
  listMeetings(): Promise<MeetingRecord[]>
  createMeeting(input: MeetingInput): Promise<MeetingRecord>
  startMeeting(id: string): Promise<MeetingRecord>
  endMeeting(id: string): Promise<MeetingRecord>
  addActionItem(meetingId: string, title: string, assigneeId: string): Promise<MeetingRecord>
  setActionItem(
    meetingId: string,
    itemId: string,
    patch: { done?: boolean; createTask?: boolean },
  ): Promise<{ meeting: MeetingRecord; taskId?: string }>
  getLayout(): Promise<LayoutProp[]>
  saveLayout(props: LayoutProp[]): Promise<LayoutProp[]>
  getAnalytics(activityMinutes: Record<string, number>): Promise<AnalyticsResponse>
  subscribe(listener: (e: ServerEvent) => void): () => void
}

const LAYOUT_STORAGE_KEY = 'aac-layout-v1'

let backend: WorkBackend | null = null
let started = false
let unsubscribe: (() => void) | null = null

function readLocalLayout(): LayoutProp[] {
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as LayoutProp[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeLocalLayout(props: LayoutProp[]): void {
  try {
    localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(props))
  } catch {
    // Storage blocked: layout stays in memory for this session.
  }
}

function pushWorkTicker(text: string): void {
  useAppStore.getState().pushTicker(text, 'work')
}

/** Spec section 8: task and meeting state drives where avatars go and
 *  what they do. Meetings win over running tasks; otherwise a running
 *  task sends its agent to its desk. Anything else resumes the schedule. */
export function syncPresence(): void {
  const { tasks, meetings } = useWorkStore.getState()
  const activeMeeting = meetings.find((m) => m.status === 'active')
  const meetingNodes = activeMeeting
    ? (MEETING_NODES_BY_ROOM[activeMeeting.location] ?? MEETING_NODES)
    : MEETING_NODES
  for (const agent of AGENTS) {
    if (activeMeeting && activeMeeting.inviteeIds.includes(agent.id)) {
      const idx = activeMeeting.inviteeIds.indexOf(agent.id)
      simEngine.setOverride(agent.id, {
        nodeId: meetingNodes[idx % meetingNodes.length],
        activity: 'meeting',
        label: `Rapat: ${activeMeeting.topic}`,
        pose: 'stand',
      })
      continue
    }
    const running = tasks.find(
      (t) =>
        t.assigneeId === agent.id && (t.status === 'running' || t.status === 'paused'),
    )
    if (running) {
      simEngine.setOverride(agent.id, {
        nodeId: `${agent.deskId}-approach`,
        activity: running.status === 'paused' ? 'sitting' : 'typing',
        label: `Mengerjakan: ${running.title}`,
        pose: 'sitDesk',
      })
      continue
    }
    simEngine.clearOverride(agent.id)
  }
}

function handleServerEvent(event: ServerEvent): void {
  const store = useWorkStore.getState()
  if (event.type === 'task.event') {
    store.upsertTask(event.task)
    if (
      event.event.type === 'task.started' ||
      event.event.type === 'task.completed' ||
      event.event.type === 'task.failed' ||
      event.event.type === 'task.cancelled' ||
      event.event.type === 'task.timed_out' ||
      event.event.type === 'task.approved'
    ) {
      pushWorkTicker(event.event.label)
    }
    syncPresence()
    return
  }
  if (event.type === 'meeting.turn') {
    const meeting = useWorkStore.getState().meetings.find((m) => m.id === event.meetingId)
    if (meeting) {
      store.upsertMeeting({ ...meeting, turns: [...meeting.turns, event.turn] })
    }
    return
  }
  if (event.type === 'meeting.ended') {
    store.upsertMeeting(event.meeting)
    pushWorkTicker(`Rapat selesai: ${event.meeting.topic}`)
    syncPresence()
    return
  }
  if (event.type === 'layout.changed') {
    store.setLayout(event.props, 'remote')
    store.setLayoutDirty(false)
  }
}

async function probeRemote(config: ReturnType<typeof readBackendConfig>): Promise<RemoteBackend | null> {
  const remote = new RemoteBackend(config, {
    onTasks: (tasks) => {
      useWorkStore.getState().setTasks(tasks)
      syncPresence()
    },
    onMeetings: (meetings) => {
      useWorkStore.getState().setMeetings(meetings)
      syncPresence()
    },
  })
  try {
    const status = await Promise.race([
      remote.status(),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('timeout')), 4000)
      }),
    ])
    useWorkStore.getState().setBackendStatus('remote', status, true)
    return remote
  } catch {
    return null
  }
}

export async function ensureStarted(): Promise<void> {
  if (started) return
  started = true
  const config = readBackendConfig()
  const store = useWorkStore.getState()
  if (isApiConfigured(config)) {
    const remote = await probeRemote(config)
    if (remote) {
      backend = remote
      try {
        const [tasks, meetings, layout] = await Promise.all([
          remote.listTasks(),
          remote.listMeetings(),
          remote.getLayout().catch(() => [] as LayoutProp[]),
        ])
        store.setTasks(tasks)
        store.setMeetings(meetings)
        const local = readLocalLayout()
        if (layout.length > 0) {
          store.setLayout(layout, 'remote')
        } else if (local.length > 0) {
          store.setLayout(local, 'local')
          store.setLayoutDirty(true)
        }
      } catch {
        store.setTasksError('Gagal memuat data dari layanan. Panel menampilkan data kosong.')
      }
      unsubscribe = remote.subscribe(handleServerEvent)
      syncPresence()
      return
    }
    pushWorkTicker('Layanan tugas tidak terjangkau, memakai simulasi lokal.')
  }
  const local = new LocalBackend()
  backend = local
  const status = await local.status()
  store.setBackendStatus('local', status, isApiConfigured(config))
  store.setTasks(await local.listTasks())
  store.setMeetings(await local.listMeetings())
  store.setLayout(await local.getLayout(), 'local')
  unsubscribe = local.subscribe(handleServerEvent)
  syncPresence()
}

export function getBackend(): WorkBackend {
  if (!backend) {
    backend = new LocalBackend()
  }
  return backend
}

export function stopWork(): void {
  if (unsubscribe) {
    unsubscribe()
    unsubscribe = null
  }
  started = false
  backend = null
}

async function mutate<T>(fn: () => Promise<T>): Promise<T> {
  useWorkStore.getState().setTasksError(null)
  try {
    return await fn()
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan.'
    useWorkStore.getState().setTasksError(message)
    throw err
  }
}

export async function refreshAll(): Promise<void> {
  const api = getBackend()
  const [tasks, meetings] = await Promise.all([api.listTasks(), api.listMeetings()])
  const store = useWorkStore.getState()
  store.setTasks(tasks)
  store.setMeetings(meetings)
  syncPresence()
}

export async function createTask(input: TaskInput): Promise<TaskRecord> {
  return mutate(async () => {
    const task = await getBackend().createTask(input)
    useWorkStore.getState().upsertTask(task)
    pushWorkTicker(`Tugas dibuat: ${task.title}`)
    syncPresence()
    return task
  })
}

export async function runTask(id: string): Promise<TaskRecord> {
  return mutate(async () => {
    const task = await getBackend().runTask(id)
    useWorkStore.getState().upsertTask(task)
    syncPresence()
    return task
  })
}

export async function pauseTask(id: string): Promise<TaskRecord> {
  return mutate(async () => {
    const task = await getBackend().pauseTask(id)
    useWorkStore.getState().upsertTask(task)
    syncPresence()
    return task
  })
}

export async function resumeTask(id: string): Promise<TaskRecord> {
  return mutate(async () => {
    const task = await getBackend().resumeTask(id)
    useWorkStore.getState().upsertTask(task)
    syncPresence()
    return task
  })
}

export async function cancelTask(id: string): Promise<TaskRecord> {
  return mutate(async () => {
    const task = await getBackend().cancelTask(id)
    useWorkStore.getState().upsertTask(task)
    syncPresence()
    return task
  })
}

export async function retryTask(id: string): Promise<TaskRecord> {
  return mutate(async () => {
    const task = await getBackend().retryTask(id)
    useWorkStore.getState().upsertTask(task)
    syncPresence()
    return task
  })
}

export async function approveTask(id: string): Promise<TaskRecord> {
  return mutate(async () => {
    const task = await getBackend().approveTask(id)
    useWorkStore.getState().upsertTask(task)
    syncPresence()
    return task
  })
}

export async function sendChatMessage(agentId: string, text: string): Promise<void> {
  const trimmed = text.trim()
  if (!trimmed) return
  const store = useWorkStore.getState()
  store.setChatSending(agentId, true)
  const userMessage = {
    id: `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    role: 'user' as const,
    agentId,
    text: trimmed,
    at: new Date().toISOString(),
    simulated: false,
  }
  store.appendChat(agentId, userMessage)
  try {
    const history = useWorkStore.getState().chatThreads[agentId] ?? []
    const res = await getBackend().sendChat({ agentId, message: trimmed, history })
    useWorkStore.getState().appendChat(agentId, {
      id: `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      role: 'agent',
      agentId,
      text: res.reply,
      at: new Date().toISOString(),
      simulated: res.simulated,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Pesan gagal terkirim.'
    useWorkStore.getState().setTasksError(message)
  } finally {
    useWorkStore.getState().setChatSending(agentId, false)
  }
}

export async function createMeeting(input: MeetingInput): Promise<MeetingRecord> {
  return mutate(async () => {
    const meeting = await getBackend().createMeeting(input)
    useWorkStore.getState().upsertMeeting(meeting)
    return meeting
  })
}

export async function startMeeting(id: string): Promise<MeetingRecord> {
  return mutate(async () => {
    const meeting = await getBackend().startMeeting(id)
    useWorkStore.getState().upsertMeeting(meeting)
    pushWorkTicker(`Rapat dimulai: ${meeting.topic}`)
    syncPresence()
    return meeting
  })
}

export async function endMeeting(id: string): Promise<MeetingRecord> {
  return mutate(async () => {
    const meeting = await getBackend().endMeeting(id)
    useWorkStore.getState().upsertMeeting(meeting)
    pushWorkTicker(`Rapat selesai: ${meeting.topic}`)
    syncPresence()
    return meeting
  })
}

export async function addMeetingActionItem(
  meetingId: string,
  title: string,
  assigneeId: string,
): Promise<MeetingRecord> {
  return mutate(async () => {
    const meeting = await getBackend().addActionItem(meetingId, title, assigneeId)
    useWorkStore.getState().upsertMeeting(meeting)
    return meeting
  })
}

export async function setMeetingActionItem(
  meetingId: string,
  itemId: string,
  patch: { done?: boolean; createTask?: boolean },
): Promise<{ meeting: MeetingRecord; taskId?: string }> {
  return mutate(async () => {
    const res = await getBackend().setActionItem(meetingId, itemId, patch)
    useWorkStore.getState().upsertMeeting(res.meeting)
    if (res.taskId) {
      const task = await getBackend().getTask(res.taskId)
      useWorkStore.getState().upsertTask(task)
      syncPresence()
    }
    return res
  })
}

/** Layout mutations: history snapshot, store update, local mirror, and a
 *  dirty flag when a remote service owns the canonical copy. */
export function applyLayoutProps(next: LayoutProp[], source: 'local' | 'remote'): void {
  const store = useWorkStore.getState()
  store.pushHistory(store.layoutProps)
  store.setLayout(next, source)
  writeLocalLayout(next)
  if (store.backendKind === 'remote') store.setLayoutDirty(true)
  else store.setLayoutDirty(false)
}

export async function saveLayoutToRemote(): Promise<void> {
  const store = useWorkStore.getState()
  await mutate(async () => {
    const saved = await getBackend().saveLayout(store.layoutProps)
    store.setLayout(saved, 'remote')
    store.setLayoutDirty(false)
  })
}

export function undoLayoutChange(): void {
  const prev = useWorkStore.getState().undoLayout()
  if (prev) {
    writeLocalLayout(prev)
    useWorkStore.getState().setLayoutDirty(useWorkStore.getState().backendKind === 'remote')
  }
}

export function redoLayoutChange(): void {
  const next = useWorkStore.getState().redoLayout()
  if (next) {
    writeLocalLayout(next)
    useWorkStore.getState().setLayoutDirty(useWorkStore.getState().backendKind === 'remote')
  }
}

/** Feed the engine's visual-clock activity totals into the store (and the
 *  remote service when one is configured). Called on a slow interval by
 *  the simulation driver, never every frame. */
export function sampleActivity(): void {
  const minutes = simEngine.getActivityMinutes()
  useWorkStore.getState().setActivityMinutes(minutes)
  const api = backend
  if (api && api.kind === 'remote') {
    const remote = api as RemoteBackend
    void remote.reportActivityMinutes(minutes)
  }
}
