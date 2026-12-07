import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { LayoutProp, MeetingRecord, TaskRecord } from './types.js'

/**
 * JSON file persistence. The file lives OUTSIDE the repo tree by
 * default (see config.dataFile) and is never written next to the code.
 * No database dependency. Postgres/Supabase persistence is Phase 5
 * scope. Tasks, meetings, layout props, activity minutes, and the chat
 * counter are stored; in-flight execution state is not.
 */

export interface PersistedState {
  tasks: TaskRecord[]
  meetings: MeetingRecord[]
  layout: LayoutProp[]
  activityMinutes: Record<string, number>
  chatMessages: number
}

export function emptyState(): PersistedState {
  return { tasks: [], meetings: [], layout: [], activityMinutes: {}, chatMessages: 0 }
}

export function newId(): string {
  return randomUUID()
}

export function nowIso(): string {
  return new Date().toISOString()
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export class Store {
  state: PersistedState = emptyState()
  private chain: Promise<void> = Promise.resolve()

  constructor(private readonly filePath: string) {}

  /** Loads the file if it exists. A corrupt file starts empty, never crashes boot. */
  load(): void {
    let raw: string
    try {
      raw = fs.readFileSync(this.filePath, 'utf8')
    } catch {
      return
    }
    try {
      const parsed: unknown = JSON.parse(raw)
      if (!isRecord(parsed)) throw new Error('Bentuk data tidak dikenal.')
      const state = emptyState()
      if (Array.isArray(parsed.tasks)) state.tasks = parsed.tasks as TaskRecord[]
      if (Array.isArray(parsed.meetings)) state.meetings = parsed.meetings as MeetingRecord[]
      if (Array.isArray(parsed.layout)) state.layout = parsed.layout as LayoutProp[]
      if (isRecord(parsed.activityMinutes)) {
        for (const [key, value] of Object.entries(parsed.activityMinutes)) {
          if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
            state.activityMinutes[key] = value
          }
        }
      }
      if (typeof parsed.chatMessages === 'number' && Number.isFinite(parsed.chatMessages)) {
        state.chatMessages = Math.max(0, Math.floor(parsed.chatMessages))
      }
      this.state = state
    } catch (error) {
      console.warn(
        `File data ${this.filePath} tidak bisa dibaca, mulai dari data kosong: ${
          error instanceof Error ? error.message : 'error tidak dikenal'
        }`,
      )
      this.state = emptyState()
      return
    }
    this.resetInterruptedWork()
  }

  /**
   * Work interrupted by a restart cannot resume mid-step: running tasks
   * go back to queued with their in-flight subtask back to pending, and
   * active meetings go back to scheduled so turns only start again
   * after an explicit start. Paused tasks stay paused.
   */
  private resetInterruptedWork(): void {
    for (const task of this.state.tasks) {
      if (task.status === 'running') {
        task.status = 'queued'
        task.startedAt = undefined
        for (const subtask of task.subtasks) {
          if (subtask.status === 'running') subtask.status = 'pending'
        }
        const done = task.subtasks.filter((s) => s.status === 'completed').length
        task.progress =
          task.subtasks.length === 0 ? 0 : Math.round((done / task.subtasks.length) * 100)
        task.updatedAt = nowIso()
      }
    }
    for (const meeting of this.state.meetings) {
      if (meeting.status === 'active') {
        meeting.status = 'scheduled'
        meeting.startedAt = undefined
      }
    }
  }

  /** Queued, serialized save. Failures are logged, never thrown. */
  save(): Promise<void> {
    this.chain = this.chain.then(() => this.writeFile()).catch((error: unknown) => {
      console.error(
        `Gagal menyimpan file data ${this.filePath}: ${
          error instanceof Error ? error.message : 'error tidak dikenal'
        }`,
      )
    })
    return this.chain
  }

  private async writeFile(): Promise<void> {
    const dir = path.dirname(this.filePath)
    await fs.promises.mkdir(dir, { recursive: true })
    const tmpPath = `${this.filePath}.tmp`
    await fs.promises.writeFile(tmpPath, `${JSON.stringify(this.state, null, 2)}\n`, 'utf8')
    await fs.promises.rename(tmpPath, this.filePath)
  }
}
