import { create } from 'zustand'
import type { LayoutPropKind } from '../world/catalog'
import type {
  ChatMessage,
  LayoutProp,
  MeetingRecord,
  StatusResponse,
  TaskRecord,
} from './protocol'

export interface GhostPosition {
  x: number
  z: number
  floor: 1 | 2
}

export interface BuildModeState {
  active: boolean
  /** Catalog kind being placed, or null when placing nothing. */
  catalogKind: LayoutPropKind | null
  selectedPropId: string | null
  ghost: GhostPosition | null
  /** When true, the next ground click moves the selected prop. */
  moveMode: boolean
}

interface WorkState {
  backendKind: 'local' | 'remote' | 'unknown'
  backendStatus: StatusResponse | null
  backendReachable: boolean
  tasks: TaskRecord[]
  meetings: MeetingRecord[]
  chatThreads: Record<string, ChatMessage[]>
  chatSending: Record<string, boolean>
  layoutProps: LayoutProp[]
  layoutSource: 'local' | 'remote' | 'none'
  layoutDirty: boolean
  buildMode: BuildModeState
  historyPast: LayoutProp[][]
  historyFuture: LayoutProp[][]
  taskDraftAssignee: string | null
  /** Agent whose chat thread the Teams panel should open. Consumed once. */
  chatTargetAgentId: string | null
  tasksError: string | null
  activityMinutes: Record<string, number>

  setBackendStatus: (kind: 'local' | 'remote', status: StatusResponse, reachable: boolean) => void
  setTasks: (tasks: TaskRecord[]) => void
  upsertTask: (task: TaskRecord) => void
  setMeetings: (meetings: MeetingRecord[]) => void
  upsertMeeting: (meeting: MeetingRecord) => void
  appendChat: (agentId: string, message: ChatMessage) => void
  setChatSending: (agentId: string, sending: boolean) => void
  setLayout: (props: LayoutProp[], source: 'local' | 'remote') => void
  setLayoutDirty: (dirty: boolean) => void
  setBuildMode: (patch: Partial<BuildModeState>) => void
  pushHistory: (snapshot: LayoutProp[]) => void
  undoLayout: () => LayoutProp[] | null
  redoLayout: () => LayoutProp[] | null
  setTaskDraftAssignee: (id: string | null) => void
  setChatTargetAgentId: (id: string | null) => void
  setTasksError: (error: string | null) => void
  setActivityMinutes: (minutes: Record<string, number>) => void
}

const EMPTY_BUILD_MODE: BuildModeState = {
  active: false,
  catalogKind: null,
  selectedPropId: null,
  ghost: null,
  moveMode: false,
}

export const useWorkStore = create<WorkState>((set, get) => ({
  backendKind: 'unknown',
  backendStatus: null,
  backendReachable: false,
  tasks: [],
  meetings: [],
  chatThreads: {},
  chatSending: {},
  layoutProps: [],
  layoutSource: 'none',
  layoutDirty: false,
  buildMode: EMPTY_BUILD_MODE,
  historyPast: [],
  historyFuture: [],
  taskDraftAssignee: null,
  chatTargetAgentId: null,
  tasksError: null,
  activityMinutes: {},

  setBackendStatus: (backendKind, backendStatus, backendReachable) =>
    set({ backendKind, backendStatus, backendReachable }),
  setTasks: (tasks) => set({ tasks }),
  upsertTask: (task) =>
    set((s) => {
      const exists = s.tasks.some((t) => t.id === task.id)
      return {
        tasks: exists
          ? s.tasks.map((t) => (t.id === task.id ? task : t))
          : [task, ...s.tasks],
      }
    }),
  setMeetings: (meetings) => set({ meetings }),
  upsertMeeting: (meeting) =>
    set((s) => {
      const exists = s.meetings.some((m) => m.id === meeting.id)
      return {
        meetings: exists
          ? s.meetings.map((m) => (m.id === meeting.id ? meeting : m))
          : [meeting, ...s.meetings],
      }
    }),
  appendChat: (agentId, message) =>
    set((s) => ({
      chatThreads: {
        ...s.chatThreads,
        [agentId]: [...(s.chatThreads[agentId] ?? []), message],
      },
    })),
  setChatSending: (agentId, sending) =>
    set((s) => ({ chatSending: { ...s.chatSending, [agentId]: sending } })),
  setLayout: (layoutProps, layoutSource) => set({ layoutProps, layoutSource }),
  setLayoutDirty: (layoutDirty) => set({ layoutDirty }),
  setBuildMode: (patch) => set((s) => ({ buildMode: { ...s.buildMode, ...patch } })),
  pushHistory: (snapshot) =>
    set((s) => ({
      historyPast: [...s.historyPast.slice(-49), snapshot.map((p) => ({ ...p }))],
      historyFuture: [],
    })),
  undoLayout: () => {
    const { historyPast, historyFuture, layoutProps } = get()
    const prev = historyPast[historyPast.length - 1]
    if (!prev) return null
    set({
      historyPast: historyPast.slice(0, -1),
      historyFuture: [layoutProps.map((p) => ({ ...p })), ...historyFuture].slice(0, 50),
      layoutProps: prev.map((p) => ({ ...p })),
    })
    return prev
  },
  redoLayout: () => {
    const { historyPast, historyFuture, layoutProps } = get()
    const next = historyFuture[0]
    if (!next) return null
    set({
      historyFuture: historyFuture.slice(1),
      historyPast: [...historyPast, layoutProps.map((p) => ({ ...p }))].slice(-50),
      layoutProps: next.map((p) => ({ ...p })),
    })
    return next
  },
  setTaskDraftAssignee: (taskDraftAssignee) => set({ taskDraftAssignee }),
  setChatTargetAgentId: (chatTargetAgentId) => set({ chatTargetAgentId }),
  setTasksError: (tasksError) => set({ tasksError }),
  setActivityMinutes: (activityMinutes) => set({ activityMinutes }),
}))

/** Counts derived from the app's own work state. Single computation path
 *  for the Analytics panel, so local and remote modes can never disagree
 *  with what the panels show. */
export interface AnalyticsComputed {
  tasks: number
  completed: number
  failed: number
  running: number
  queued: number
  meetings: number
  chatMessages: number
  perAgent: Array<{ agentId: string; completed: number; failed: number; running: number }>
  costRp: number
  tokensUsed: number
}

export function computeAnalytics(
  tasks: TaskRecord[],
  meetings: MeetingRecord[],
  chatThreads: Record<string, ChatMessage[]>,
  agentIds: string[],
): AnalyticsComputed {
  const chatMessages = Object.values(chatThreads).reduce((n, list) => n + list.length, 0)
  return {
    tasks: tasks.length,
    completed: tasks.filter((t) => t.status === 'completed').length,
    failed: tasks.filter((t) => t.status === 'failed' || t.status === 'timed_out').length,
    running: tasks.filter((t) => t.status === 'running' || t.status === 'paused').length,
    queued: tasks.filter((t) => t.status === 'queued' || t.status === 'awaiting_approval').length,
    meetings: meetings.length,
    chatMessages,
    perAgent: agentIds.map((agentId) => ({
      agentId,
      completed: tasks.filter((t) => t.assigneeId === agentId && t.status === 'completed').length,
      failed: tasks.filter(
        (t) => t.assigneeId === agentId && (t.status === 'failed' || t.status === 'timed_out'),
      ).length,
      running: tasks.filter(
        (t) => t.assigneeId === agentId && (t.status === 'running' || t.status === 'paused'),
      ).length,
    })),
    costRp: tasks.reduce((n, t) => n + (t.costRp ?? 0), 0),
    tokensUsed: tasks.reduce((n, t) => n + (t.tokensUsed ?? 0), 0),
  }
}
