import { isKnownAgentId } from './agents.js'
import { ApiError } from './errors.js'
import type {
  ChatMessage,
  LayoutProp,
  MeetingLocation,
  TaskPriority,
} from './types.js'

/**
 * Request validation. Every failure is a 400 ApiError with an
 * Indonesian message, matching the messages the local simulation
 * throws for the same problems. Unknown or extra fields are ignored;
 * the protocol never gains extra required fields here.
 */

export interface CreateTaskInput {
  title: string
  description: string
  assigneeId: string
  priority: TaskPriority
  subtasks: Array<{ title: string; assigneeId?: string }>
  requiresApproval: boolean
  autoDecompose: boolean
  maxRetries: number
}

export interface CreateMeetingInput {
  topic: string
  goal: string
  inviteeIds: string[]
  location: MeetingLocation
}

export interface ActionItemPatch {
  done?: boolean
  createTask?: boolean
}

const PRIORITIES: TaskPriority[] = ['low', 'normal', 'high', 'urgent']
const LOCATIONS: MeetingLocation[] = ['tamu', 'santai']

function bad(message: string): ApiError {
  return new ApiError(400, message)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requiredString(
  body: Record<string, unknown>,
  field: string,
  emptyMessage: string,
  maxLength: number,
): string {
  const value = body[field]
  if (typeof value !== 'string' || value.trim() === '') throw bad(emptyMessage)
  const trimmed = value.trim()
  if (trimmed.length > maxLength) throw bad(`${field} terlalu panjang.`)
  return trimmed
}

function optionalString(
  body: Record<string, unknown>,
  field: string,
  maxLength: number,
): string | undefined {
  const value = body[field]
  if (value === undefined) return undefined
  if (typeof value !== 'string') throw bad(`${field} harus berupa teks.`)
  const trimmed = value.trim()
  if (trimmed.length > maxLength) throw bad(`${field} terlalu panjang.`)
  return trimmed === '' ? undefined : trimmed
}

function optionalBoolean(body: Record<string, unknown>, field: string): boolean | undefined {
  const value = body[field]
  if (value === undefined) return undefined
  if (typeof value !== 'boolean') throw bad(`${field} harus berupa true atau false.`)
  return value
}

function optionalInt(
  body: Record<string, unknown>,
  field: string,
  min: number,
  max: number,
): number | undefined {
  const value = body[field]
  if (value === undefined) return undefined
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw bad(`${field} harus berupa bilangan bulat antara ${min} dan ${max}.`)
  }
  return value
}

function optionalPositiveNumber(
  body: Record<string, unknown>,
  field: string,
  max: number,
): number | undefined {
  const value = body[field]
  if (value === undefined) return undefined
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > max) {
    throw bad(`${field} harus berupa angka lebih dari 0 dan paling besar ${max}.`)
  }
  return value
}

export function parseTaskInput(body: unknown): CreateTaskInput {
  if (!isRecord(body)) throw bad('Body JSON harus berupa objek.')
  const title = requiredString(body, 'title', 'Judul tugas wajib diisi.', 500)
  const description = optionalString(body, 'description', 4000) ?? ''
  const rawAssignee = optionalString(body, 'assigneeId', 100)
  const assigneeId = rawAssignee !== undefined && isKnownAgentId(rawAssignee) ? rawAssignee : 'bimo'
  const rawPriority = body.priority
  let priority: TaskPriority = 'normal'
  if (rawPriority !== undefined) {
    if (typeof rawPriority !== 'string' || !(PRIORITIES as string[]).includes(rawPriority)) {
      throw bad('Prioritas tidak dikenal.')
    }
    priority = rawPriority as TaskPriority
  }
  const subtasks: CreateTaskInput['subtasks'] = []
  if (body.subtasks !== undefined) {
    if (!Array.isArray(body.subtasks)) throw bad('subtasks harus berupa daftar.')
    if (body.subtasks.length > 50) throw bad('subtasks paling banyak 50.')
    for (const entry of body.subtasks) {
      if (!isRecord(entry)) throw bad('Setiap subtask harus berupa objek.')
      const subTitle = requiredString(entry, 'title', 'Judul subtask wajib diisi.', 500)
      const subAssignee = optionalString(entry, 'assigneeId', 100)
      subtasks.push(
        subAssignee !== undefined ? { title: subTitle, assigneeId: subAssignee } : { title: subTitle },
      )
    }
  }
  const requiresApproval = optionalBoolean(body, 'requiresApproval') ?? false
  const autoDecompose = optionalBoolean(body, 'autoDecompose') ?? false
  // Accepted for forward compatibility. No field for it exists on
  // TaskRecord, and TASK_TIMEOUT_MS governs the timeout in this phase.
  optionalPositiveNumber(body, 'deadlineMinutes', 10080)
  const maxRetries = optionalInt(body, 'maxRetries', 0, 10) ?? 2
  return { title, description, assigneeId, priority, subtasks, requiresApproval, autoDecompose, maxRetries }
}

export function parseMeetingInput(body: unknown): CreateMeetingInput {
  if (!isRecord(body)) throw bad('Body JSON harus berupa objek.')
  const topic = requiredString(body, 'topic', 'Topik rapat wajib diisi.', 500)
  const goal = optionalString(body, 'goal', 2000) ?? ''
  if (!Array.isArray(body.inviteeIds)) throw bad('Undang minimal satu agent.')
  const seen = new Set<string>()
  const inviteeIds: string[] = []
  for (const entry of body.inviteeIds) {
    if (typeof entry !== 'string') throw bad('Undang minimal satu agent.')
    if (isKnownAgentId(entry) && !seen.has(entry)) {
      seen.add(entry)
      inviteeIds.push(entry)
    }
  }
  if (inviteeIds.length === 0) throw bad('Undang minimal satu agent.')
  const rawLocation = body.location
  if (typeof rawLocation !== 'string' || !(LOCATIONS as string[]).includes(rawLocation)) {
    throw bad('Lokasi rapat harus tamu atau santai.')
  }
  // Accepted for forward compatibility. No field for it exists on
  // MeetingRecord, and meetings only end through POST /api/meetings/:id/end.
  optionalPositiveNumber(body, 'durationMinutes', 10080)
  return { topic, goal, inviteeIds, location: rawLocation as MeetingLocation }
}

export interface ChatInput {
  agentId: string
  message: string
  history: ChatMessage[]
}

export function parseChatInput(body: unknown): ChatInput {
  if (!isRecord(body)) throw bad('Body JSON harus berupa objek.')
  const agentId = requiredString(body, 'agentId', 'Agent wajib diisi.', 100)
  const message = requiredString(body, 'message', 'Pesan kosong.', 4000)
  const history: ChatMessage[] = []
  if (body.history !== undefined) {
    if (!Array.isArray(body.history)) throw bad('history harus berupa daftar.')
    for (const entry of body.history.slice(-20)) {
      if (!isRecord(entry)) continue
      const role = entry.role === 'agent' ? 'agent' : entry.role === 'user' ? 'user' : undefined
      if (role === undefined || typeof entry.text !== 'string') continue
      history.push({
        id: typeof entry.id === 'string' ? entry.id : '',
        role,
        agentId: typeof entry.agentId === 'string' ? entry.agentId : agentId,
        text: entry.text,
        at: typeof entry.at === 'string' ? entry.at : '',
        simulated: entry.simulated === true,
      })
    }
  }
  return { agentId, message, history }
}

export function parseLayoutInput(body: unknown): LayoutProp[] {
  if (!isRecord(body)) throw bad('Body JSON harus berupa objek.')
  if (!Array.isArray(body.props)) throw bad('props harus berupa daftar.')
  if (body.props.length > 500) throw bad('props paling banyak 500.')
  const props: LayoutProp[] = []
  for (const entry of body.props) {
    if (!isRecord(entry)) throw bad('Setiap prop harus berupa objek.')
    const id = requiredString(entry, 'id', 'Setiap prop wajib punya id.', 200)
    const kind = requiredString(entry, 'kind', 'Setiap prop wajib punya kind.', 200)
    const x = entry.x
    const z = entry.z
    const rotY = entry.rotY
    if (
      typeof x !== 'number' ||
      typeof z !== 'number' ||
      typeof rotY !== 'number' ||
      !Number.isFinite(x) ||
      !Number.isFinite(z) ||
      !Number.isFinite(rotY)
    ) {
      throw bad('x, z, dan rotY harus berupa angka.')
    }
    if (entry.floor !== 1 && entry.floor !== 2) throw bad('floor harus 1 atau 2.')
    props.push({ id, kind, x, z, rotY, floor: entry.floor })
  }
  return props
}

export function parseActionItemInput(body: unknown): { title: string; assigneeId?: string } {
  if (!isRecord(body)) throw bad('Body JSON harus berupa objek.')
  const title = requiredString(body, 'title', 'Judul action item wajib diisi.', 500)
  const assigneeId = optionalString(body, 'assigneeId', 100)
  return assigneeId !== undefined ? { title, assigneeId } : { title }
}

export function parseActionItemPatch(body: unknown): ActionItemPatch {
  if (!isRecord(body)) throw bad('Body JSON harus berupa objek.')
  const done = optionalBoolean(body, 'done')
  const createTask = optionalBoolean(body, 'createTask')
  if (done === undefined && createTask === undefined) {
    throw bad('Tidak ada perubahan yang dikirim.')
  }
  const patch: ActionItemPatch = {}
  if (done !== undefined) patch.done = done
  if (createTask !== undefined) patch.createTask = createTask
  return patch
}

export function parseActivityInput(body: unknown): Record<string, number> {
  if (!isRecord(body)) throw bad('Body JSON harus berupa objek.')
  if (!isRecord(body.minutes)) throw bad('minutes harus berupa objek.')
  const minutes: Record<string, number> = {}
  for (const [key, value] of Object.entries(body.minutes)) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw bad('Setiap nilai minutes harus berupa angka 0 atau lebih.')
    }
    minutes[key] = value
  }
  return minutes
}

export function parseApproveInput(body: unknown): { approvedBy?: string } {
  if (body === undefined) return {}
  if (!isRecord(body)) throw bad('Body JSON harus berupa objek.')
  const approvedBy = optionalString(body, 'approvedBy', 200)
  return approvedBy !== undefined ? { approvedBy } : {}
}
