/**
 * Remote client for the Phase 3 orchestration service. Talks to the same
 * protocol the local simulation implements. Live updates arrive over
 * SSE when the service allows it; polling is the fallback so task and
 * meeting lists never go stale.
 */
import type { BackendConfig } from './config'
import type {
  AnalyticsResponse,
  ApiErrorBody,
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
import { ApiError } from './localBackend'

const POLL_MS = 3000

interface RefreshHooks {
  onTasks?: (tasks: TaskRecord[]) => void
  onMeetings?: (meetings: MeetingRecord[]) => void
}

export class RemoteBackend {
  kind = 'remote' as const
  private pollTimer: ReturnType<typeof setInterval> | null = null
  private eventSource: EventSource | null = null
  private listeners = new Set<(e: ServerEvent) => void>()
  private hooks: RefreshHooks = {}

  constructor(
    private config: BackendConfig,
    hooks: RefreshHooks = {},
  ) {
    this.hooks = hooks
  }

  setHooks(hooks: RefreshHooks): void {
    this.hooks = hooks
  }

  subscribe(listener: (e: ServerEvent) => void): () => void {
    this.listeners.add(listener)
    if (this.listeners.size === 1) this.startFeed()
    return () => {
      this.listeners.delete(listener)
      if (this.listeners.size === 0) this.stopFeed()
    }
  }

  private emit(event: ServerEvent): void {
    for (const listener of [...this.listeners]) listener(event)
  }

  private startFeed(): void {
    this.stopFeed()
    const url = `${this.config.apiBaseUrl}/api/events`
    try {
      const source = new EventSource(url)
      this.eventSource = source
      source.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(msg.data) as ServerEvent
          this.emit(parsed)
        } catch {
          // A malformed SSE line is ignored; polling still refreshes lists.
        }
      }
      source.onerror = () => {
        // SSE blocked (auth, proxy, or offline): fall back to polling.
        this.startPolling()
      }
      source.onopen = () => {
        this.stopPolling()
      }
    } catch {
      this.startPolling()
    }
  }

  private startPolling(): void {
    if (this.pollTimer) return
    this.pollTimer = setInterval(() => {
      void this.listTasks()
        .then((tasks) => this.hooks.onTasks?.(tasks))
        .catch(() => undefined)
      void this.listMeetings()
        .then((meetings) => this.hooks.onMeetings?.(meetings))
        .catch(() => undefined)
    }, POLL_MS)
  }

  private stopPolling(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer)
      this.pollTimer = null
    }
  }

  private stopFeed(): void {
    if (this.eventSource) {
      this.eventSource.close()
      this.eventSource = null
    }
    this.stopPolling()
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (this.config.apiKey) headers.Authorization = `Bearer ${this.config.apiKey}`
    const res = await fetch(`${this.config.apiBaseUrl}${path}`, {
      ...init,
      headers: { ...headers, ...(init?.headers ?? {}) },
      signal: init?.signal ?? AbortSignal.timeout(15000),
    })
    const text = await res.text()
    const body = text ? (JSON.parse(text) as T | ApiErrorBody) : null
    if (!res.ok) {
      const err = body as ApiErrorBody | null
      throw new ApiError(res.status, err?.error ?? `Layanan menjawab ${res.status}.`)
    }
    return body as T
  }

  status(): Promise<StatusResponse> {
    return this.request<StatusResponse>('/api/status')
  }

  listTasks(): Promise<TaskRecord[]> {
    return this.request<TaskRecord[]>('/api/tasks')
  }

  getTask(id: string): Promise<TaskRecord> {
    return this.request<TaskRecord>(`/api/tasks/${encodeURIComponent(id)}`)
  }

  createTask(input: TaskInput): Promise<TaskRecord> {
    return this.request<TaskRecord>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  }

  runTask(id: string): Promise<TaskRecord> {
    return this.request<TaskRecord>(`/api/tasks/${encodeURIComponent(id)}/run`, { method: 'POST' })
  }

  pauseTask(id: string): Promise<TaskRecord> {
    return this.request<TaskRecord>(`/api/tasks/${encodeURIComponent(id)}/pause`, { method: 'POST' })
  }

  resumeTask(id: string): Promise<TaskRecord> {
    return this.request<TaskRecord>(`/api/tasks/${encodeURIComponent(id)}/resume`, { method: 'POST' })
  }

  cancelTask(id: string): Promise<TaskRecord> {
    return this.request<TaskRecord>(`/api/tasks/${encodeURIComponent(id)}/cancel`, { method: 'POST' })
  }

  retryTask(id: string): Promise<TaskRecord> {
    return this.request<TaskRecord>(`/api/tasks/${encodeURIComponent(id)}/retry`, { method: 'POST' })
  }

  approveTask(id: string): Promise<TaskRecord> {
    return this.request<TaskRecord>(`/api/tasks/${encodeURIComponent(id)}/approve`, { method: 'POST' })
  }

  sendChat(req: ChatRequest): Promise<ChatResponse> {
    return this.request<ChatResponse>('/api/chat', {
      method: 'POST',
      body: JSON.stringify(req),
    })
  }

  listMeetings(): Promise<MeetingRecord[]> {
    return this.request<MeetingRecord[]>('/api/meetings')
  }

  createMeeting(input: MeetingInput): Promise<MeetingRecord> {
    return this.request<MeetingRecord>('/api/meetings', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  }

  startMeeting(id: string): Promise<MeetingRecord> {
    return this.request<MeetingRecord>(`/api/meetings/${encodeURIComponent(id)}/start`, {
      method: 'POST',
    })
  }

  endMeeting(id: string): Promise<MeetingRecord> {
    return this.request<MeetingRecord>(`/api/meetings/${encodeURIComponent(id)}/end`, {
      method: 'POST',
    })
  }

  async addActionItem(meetingId: string, title: string, assigneeId: string): Promise<MeetingRecord> {
    return this.request<MeetingRecord>(`/api/meetings/${encodeURIComponent(meetingId)}/action-items`, {
      method: 'POST',
      body: JSON.stringify({ title, assigneeId }),
    })
  }

  async setActionItem(
    meetingId: string,
    itemId: string,
    patch: { done?: boolean; createTask?: boolean },
  ): Promise<{ meeting: MeetingRecord; taskId?: string }> {
    const res = await this.request<{ meeting: MeetingRecord; taskId?: string }>(
      `/api/meetings/${encodeURIComponent(meetingId)}/action-items/${encodeURIComponent(itemId)}`,
      { method: 'PATCH', body: JSON.stringify(patch) },
    )
    return res
  }

  getLayout(): Promise<LayoutProp[]> {
    return this.request<LayoutProp[]>('/api/layout')
  }

  saveLayout(props: LayoutProp[]): Promise<LayoutProp[]> {
    return this.request<LayoutProp[]>('/api/layout', {
      method: 'PUT',
      body: JSON.stringify({ props }),
    })
  }

  async getAnalytics(activityMinutes: Record<string, number>): Promise<AnalyticsResponse> {
    // The service aggregates its own records; the client merges the
    // visual-clock minutes it owns before displaying.
    const base = await this.request<AnalyticsResponse>('/api/analytics')
    const merged: Record<string, number> = { ...base.activityMinutes }
    for (const [key, value] of Object.entries(activityMinutes)) {
      merged[key] = Math.max(merged[key] ?? 0, value)
    }
    return { ...base, activityMinutes: merged }
  }

  async reportActivityMinutes(minutes: Record<string, number>): Promise<void> {
    try {
      await this.request('/api/analytics/activity', {
        method: 'POST',
        body: JSON.stringify({ minutes }),
      })
    } catch {
      // Reporting activity is best-effort; the panel still computes locally.
    }
  }
}
