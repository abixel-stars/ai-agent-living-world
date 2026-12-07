/**
 * Wire protocol between the Living World client and the Phase 3
 * orchestration service (server/). Single source of truth for JSON
 * shapes. The server mirrors these types exactly; the client never
 * invents fields the server does not send.
 *
 * Every record carries `simulated: true` when no LLM provider is
 * configured, so the UI can never dress simulation up as real AI work.
 */

export type TaskStatus =
  | 'queued'
  | 'awaiting_approval'
  | 'running'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'timed_out'

export type TaskPriority = 'low' | 'normal' | 'high' | 'urgent'

export interface SubtaskInput {
  title: string
  assigneeId?: string
}

export interface TaskInput {
  title: string
  description?: string
  assigneeId?: string
  priority?: TaskPriority
  subtasks?: SubtaskInput[]
  requiresApproval?: boolean
  autoDecompose?: boolean
  deadlineMinutes?: number
  maxRetries?: number
}

export type SubtaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled'

export interface SubtaskRecord {
  id: string
  title: string
  assigneeId: string
  status: SubtaskStatus
  detail?: string
}

export type TaskEventType =
  | 'task.created'
  | 'task.assigned'
  | 'task.approved'
  | 'task.started'
  | 'llm.thinking'
  | 'tool.executing'
  | 'tool.completed'
  | 'subtask.completed'
  | 'task.completed'
  | 'task.failed'
  | 'task.cancelled'
  | 'task.retried'
  | 'task.timed_out'
  | 'task.paused'
  | 'task.resumed'

export interface TaskEventRecord {
  id: string
  taskId: string
  type: TaskEventType
  label: string
  agentId?: string
  at: string
  detail?: string
}

export interface ArtifactRecord {
  filename: string
  contentType: string
  /** Plain-text artifact content. Artifacts are text only in this phase. */
  content: string
}

export interface TaskRecord {
  id: string
  title: string
  description: string
  assigneeId: string
  priority: TaskPriority
  status: TaskStatus
  /** 0-100, derived from subtask completion. */
  progress: number
  createdAt: string
  updatedAt: string
  startedAt?: string
  finishedAt?: string
  requiresApproval: boolean
  approvedBy?: string
  simulated: boolean
  costRp: number
  tokensUsed: number
  error?: string
  attempts: number
  maxRetries: number
  subtasks: SubtaskRecord[]
  artifact?: ArtifactRecord
  events: TaskEventRecord[]
}

export interface ChatMessage {
  id: string
  role: 'user' | 'agent'
  agentId: string
  text: string
  at: string
  simulated: boolean
}

export interface ChatRequest {
  agentId: string
  message: string
  history?: ChatMessage[]
}

export interface ChatResponse {
  reply: string
  simulated: boolean
  model?: string
}

export type MeetingStatus = 'scheduled' | 'active' | 'done' | 'cancelled'

export type MeetingLocation = 'tamu' | 'santai'

export interface MeetingInput {
  topic: string
  goal?: string
  inviteeIds: string[]
  location: MeetingLocation
  durationMinutes?: number
}

export interface MeetingTurn {
  id: string
  speakerId: string
  text: string
  at: string
  simulated: boolean
}

export interface ActionItem {
  id: string
  title: string
  assigneeId: string
  taskId?: string
  done: boolean
}

export interface MeetingRecord {
  id: string
  topic: string
  goal: string
  inviteeIds: string[]
  location: MeetingLocation
  status: MeetingStatus
  createdAt: string
  startedAt?: string
  endedAt?: string
  turns: MeetingTurn[]
  minutes?: string
  actionItems: ActionItem[]
}

export interface StatusResponse {
  /** 'live' only when an LLM provider key is configured server-side. */
  mode: 'live' | 'simulated'
  backendConfigured: boolean
  llmConfigured: boolean
  provider?: string
  model?: string
  version: string
}

export interface LayoutProp {
  id: string
  kind: string
  x: number
  z: number
  rotY: number
  floor: 1 | 2
}

export interface PerAgentStats {
  agentId: string
  completed: number
  failed: number
  running: number
}

export interface AnalyticsResponse {
  totals: {
    tasks: number
    completed: number
    failed: number
    running: number
    queued: number
    meetings: number
    chatMessages: number
  }
  perAgent: PerAgentStats[]
  /** Simulated minutes per agent per activity, from the visual clock. */
  activityMinutes: Record<string, number>
  costRp: number
  tokensUsed: number
  generatedAt: string
}

export interface ApiErrorBody {
  error: string
  detail?: string
}

/** Server-sent event payloads on GET /api/events. */
export type ServerEvent =
  | { type: 'task.event'; taskId: string; event: TaskEventRecord; task: TaskRecord }
  | { type: 'meeting.turn'; meetingId: string; turn: MeetingTurn }
  | { type: 'meeting.ended'; meeting: MeetingRecord }
  | { type: 'layout.changed'; props: LayoutProp[] }
  | { type: 'ping'; at: string }

export const PROTOCOL_VERSION = '1'
