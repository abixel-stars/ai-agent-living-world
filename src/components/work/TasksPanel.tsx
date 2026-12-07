import { useEffect, useState } from 'react'
import { AGENTS } from '../../data/worldData'
import {
  approveTask,
  cancelTask,
  createTask,
  pauseTask,
  resumeTask,
  retryTask,
  runTask,
} from '../../backend/orchestrator'
import { useWorkStore } from '../../backend/workStore'
import type { TaskRecord, TaskStatus } from '../../backend/protocol'
import { BackendStatusLine, SimBadge, TasksErrorLine, formatRp } from './StatusBits'

const STATUS_LABEL: Record<TaskStatus, string> = {
  queued: 'Antre',
  running: 'Berjalan',
  paused: 'Jeda',
  awaiting_approval: 'Menunggu persetujuan',
  completed: 'Selesai',
  failed: 'Gagal',
  timed_out: 'Waktu habis',
  cancelled: 'Dibatalkan',
}

const STATUS_COLOR: Record<TaskStatus, string> = {
  queued: '#667085',
  running: '#175cd3',
  paused: '#8a5a00',
  awaiting_approval: '#7a3ea0',
  completed: '#1e6b2e',
  failed: '#9b2c2c',
  timed_out: '#9b2c2c',
  cancelled: '#667085',
}

function agentName(id: string): string {
  return AGENTS.find((a) => a.id === id)?.name ?? id
}

function timeLabel(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function durationLabel(task: TaskRecord): string {
  if (!task.startedAt) return ''
  const end = task.finishedAt ? new Date(task.finishedAt).getTime() : Date.now()
  const ms = Math.max(0, end - new Date(task.startedAt).getTime())
  if (ms < 1000) return `${Math.round(ms)} mdtk`
  return `${(ms / 1000).toFixed(1)} dtk`
}

export function TasksPanel(): React.ReactElement {
  const tasks = useWorkStore((s) => s.tasks)
  const backendStatus = useWorkStore((s) => s.backendStatus)
  const taskDraftAssignee = useWorkStore((s) => s.taskDraftAssignee)
  const setTaskDraftAssignee = useWorkStore((s) => s.setTaskDraftAssignee)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [assigneeId, setAssigneeId] = useState('')
  const [priority, setPriority] = useState<'low' | 'normal' | 'high'>('normal')
  const [requiresApproval, setRequiresApproval] = useState(false)
  const [creating, setCreating] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    if (taskDraftAssignee) {
      setAssigneeId(taskDraftAssignee)
      setTaskDraftAssignee(null)
    }
  }, [taskDraftAssignee, setTaskDraftAssignee])

  const handleCreate = async (): Promise<void> => {
    if (!title.trim() || creating) return
    setCreating(true)
    try {
      await createTask({
        title: title.trim(),
        description: description.trim() || undefined,
        assigneeId: assigneeId || undefined,
        priority,
        requiresApproval,
      })
      setTitle('')
      setDescription('')
      setAssigneeId('')
      setPriority('normal')
      setRequiresApproval(false)
    } catch {
      // Pesan galat sudah ditampilkan lewat TasksErrorLine.
    } finally {
      setCreating(false)
    }
  }

  const act = async (id: string, fn: (taskId: string) => Promise<TaskRecord>): Promise<void> => {
    setBusyId(id)
    try {
      await fn(id)
    } catch {
      // Pesan galat sudah ditampilkan lewat TasksErrorLine.
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <h2 style={{ margin: 0, fontSize: 17 }}>Tugas</h2>
        <span style={{ fontSize: 12, color: '#667085' }}>{tasks.length} tugas</span>
        <span style={{ marginLeft: 'auto' }}>
          <SimBadge simulated={backendStatus?.mode !== 'live'} />
        </span>
      </div>
      <BackendStatusLine />
      <TasksErrorLine />

      <section
        style={{
          border: '1px solid #e4e7ec',
          borderRadius: 10,
          padding: 12,
          marginBottom: 14,
          background: '#fcfcfd',
        }}
      >
        <h3 style={{ margin: '0 0 8px', fontSize: 13 }}>Tugas baru</h3>
        <label style={{ display: 'block', fontSize: 12, color: '#475467', marginBottom: 4 }}>
          Judul
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Buat draf laporan mingguan"
            style={inputStyle}
          />
        </label>
        <label style={{ display: 'block', fontSize: 12, color: '#475467', marginBottom: 4 }}>
          Deskripsi
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Perintah untuk agen (opsional)"
            rows={2}
            style={{ ...inputStyle, resize: 'vertical' }}
          />
        </label>
        <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
          <label style={{ flex: 1, fontSize: 12, color: '#475467' }}>
            Agen
            <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} style={inputStyle}>
              <option value="">Otomatis</option>
              {AGENTS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.role})
                </option>
              ))}
            </select>
          </label>
          <label style={{ width: 110, fontSize: 12, color: '#475467' }}>
            Prioritas
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as 'low' | 'normal' | 'high')}
              style={inputStyle}
            >
              <option value="low">Rendah</option>
              <option value="normal">Normal</option>
              <option value="high">Tinggi</option>
            </select>
          </label>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#475467', marginBottom: 10 }}>
          <input
            type="checkbox"
            checked={requiresApproval}
            onChange={(e) => setRequiresApproval(e.target.checked)}
          />
          Minta persetujuan sebelum selesai
        </label>
        <button type="button" onClick={() => void handleCreate()} disabled={!title.trim() || creating} style={primaryButtonStyle}>
          {creating ? 'Membuat...' : 'Buat tugas'}
        </button>
      </section>

      {tasks.length === 0 && (
        <p style={{ fontSize: 13, color: '#667085' }}>
          Belum ada tugas. Buat tugas pertama di atas, lalu jalankan dari daftar ini.
        </p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {tasks.map((task) => {
          const busy = busyId === task.id
          return (
            <article key={task.id} style={cardStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 14, flex: 1 }}>{task.title}</strong>
                <span style={{ fontSize: 12, fontWeight: 700, color: STATUS_COLOR[task.status] }}>
                  {STATUS_LABEL[task.status]}
                </span>
              </div>
              <p style={{ fontSize: 12, color: '#667085', margin: '4px 0' }}>
                {agentName(task.assigneeId)} · Prioritas {task.priority} · Percobaan {task.attempts}
                {task.simulated ? ' · Simulasi' : ''}
              </p>
              {task.description && (
                <p style={{ fontSize: 13, margin: '4px 0', whiteSpace: 'pre-wrap' }}>{task.description}</p>
              )}
              {task.error && (
                <p style={{ fontSize: 12, color: '#9b2c2c', margin: '4px 0' }}>{task.error}</p>
              )}
              <p style={{ fontSize: 12, color: '#667085', margin: '4px 0' }}>
                Biaya {formatRp(task.costRp ?? 0)}
                {task.tokensUsed ? ` · ${task.tokensUsed.toLocaleString('id-ID')} token` : ''}
                {task.progress > 0 ? ` · ${task.progress}%` : ''}
                {durationLabel(task) ? ` · ${durationLabel(task)}` : ''}
              </p>
              {task.events.length > 0 && (
                <ul style={{ fontSize: 12, color: '#475467', margin: '6px 0 0', paddingLeft: 16 }}>
                  {task.events.slice(-4).map((event) => (
                    <li key={event.id}>
                      {timeLabel(event.at)} {event.label}
                    </li>
                  ))}
                </ul>
              )}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                {task.status === 'queued' && (
                  <button type="button" disabled={busy} onClick={() => void act(task.id, runTask)} style={smallButtonStyle}>
                    Jalankan
                  </button>
                )}
                {task.status === 'running' && (
                  <button type="button" disabled={busy} onClick={() => void act(task.id, pauseTask)} style={smallButtonStyle}>
                    Jeda
                  </button>
                )}
                {task.status === 'paused' && (
                  <button type="button" disabled={busy} onClick={() => void act(task.id, resumeTask)} style={smallButtonStyle}>
                    Lanjutkan
                  </button>
                )}
                {task.status === 'awaiting_approval' && (
                  <button type="button" disabled={busy} onClick={() => void act(task.id, approveTask)} style={primarySmallButtonStyle}>
                    Setujui hasil
                  </button>
                )}
                {(task.status === 'failed' || task.status === 'timed_out') && (
                  <button type="button" disabled={busy} onClick={() => void act(task.id, retryTask)} style={smallButtonStyle}>
                    Ulangi
                  </button>
                )}
                {(task.status === 'queued' ||
                  task.status === 'running' ||
                  task.status === 'paused' ||
                  task.status === 'awaiting_approval') && (
                  <button type="button" disabled={busy} onClick={() => void act(task.id, cancelTask)} style={smallButtonStyle}>
                    Batalkan
                  </button>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  marginTop: 4,
  padding: '7px 9px',
  fontSize: 13,
  border: '1px solid #d0d5dd',
  borderRadius: 8,
  background: '#fff',
}

const cardStyle: React.CSSProperties = {
  border: '1px solid #e4e7ec',
  borderRadius: 10,
  padding: 12,
  background: '#fff',
}

const smallButtonStyle: React.CSSProperties = {
  fontSize: 12,
  padding: '6px 10px',
  borderRadius: 8,
  border: '1px solid #d0d5dd',
  background: '#fff',
  cursor: 'pointer',
}

const primarySmallButtonStyle: React.CSSProperties = {
  ...smallButtonStyle,
  background: '#175cd3',
  borderColor: '#175cd3',
  color: '#fff',
}

const primaryButtonStyle: React.CSSProperties = {
  fontSize: 13,
  fontWeight: 600,
  padding: '8px 14px',
  borderRadius: 8,
  border: 'none',
  background: '#175cd3',
  color: '#fff',
  cursor: 'pointer',
}
