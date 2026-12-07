import { useState } from 'react'
import { AGENTS } from '../../data/worldData'
import {
  addMeetingActionItem,
  createMeeting,
  endMeeting,
  setMeetingActionItem,
  startMeeting,
} from '../../backend/orchestrator'
import { useWorkStore } from '../../backend/workStore'
import type { MeetingRecord, MeetingStatus } from '../../backend/protocol'
import { MEETING_FOCUS } from '../../world/layout'
import { useAppStore } from '../../state/useAppStore'
import { BackendStatusLine, SimBadge, TasksErrorLine } from './StatusBits'

const STATUS_LABEL: Record<MeetingStatus, string> = {
  scheduled: 'Terjadwal',
  active: 'Berlangsung',
  done: 'Selesai',
  cancelled: 'Dibatalkan',
}

const ROOM_LABEL: Record<string, string> = {
  tamu: 'Ruang Tamu',
  santai: 'Ruang Santai',
}

function meetingRoom(meeting: MeetingRecord): string {
  return ROOM_LABEL[meeting.location] ?? meeting.location
}

function agentName(id: string): string {
  return AGENTS.find((a) => a.id === id)?.name ?? id
}

function timeLabel(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
}

export function MeetingsPanel(): React.ReactElement {
  const meetings = useWorkStore((s) => s.meetings)
  const backendStatus = useWorkStore((s) => s.backendStatus)
  const [topic, setTopic] = useState('')
  const [room, setRoom] = useState('tamu')
  const [inviteeIds, setInviteeIds] = useState<string[]>(AGENTS.map((a) => a.id))
  const [duration, setDuration] = useState(15)
  const [creating, setCreating] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionTitle, setActionTitle] = useState<Record<string, string>>({})
  const [actionAssignee, setActionAssignee] = useState<Record<string, string>>({})

  const handleCreate = async (): Promise<void> => {
    if (!topic.trim() || inviteeIds.length === 0 || creating) return
    setCreating(true)
    try {
      await createMeeting({ topic: topic.trim(), inviteeIds, location: room as 'tamu' | 'santai', durationMinutes: duration })
      setTopic('')
    } catch {
      // Pesan galat sudah ditampilkan lewat TasksErrorLine.
    } finally {
      setCreating(false)
    }
  }

  const act = async (id: string, fn: (meetingId: string) => Promise<MeetingRecord>): Promise<void> => {
    setBusyId(id)
    try {
      await fn(id)
    } catch {
      // Pesan galat sudah ditampilkan lewat TasksErrorLine.
    } finally {
      setBusyId(null)
    }
  }

  const focusMeeting = (meeting: MeetingRecord): void => {
    const focus = MEETING_FOCUS[meeting.location] ?? MEETING_FOCUS.tamu
    const store = useAppStore.getState()
    store.setFloor(meeting.location === 'santai' ? 2 : 1)
    store.setFocusTarget(focus)
    store.setRoofHidden(true)
    store.setCameraMode('focus')
    store.closePanel()
  }

  const addAction = async (meeting: MeetingRecord): Promise<void> => {
    const title = (actionTitle[meeting.id] ?? '').trim()
    if (!title) return
    const assigneeId = actionAssignee[meeting.id] ?? meeting.inviteeIds[0] ?? AGENTS[0].id
    setBusyId(`action-${meeting.id}`)
    try {
      await addMeetingActionItem(meeting.id, title, assigneeId)
      setActionTitle((prev) => ({ ...prev, [meeting.id]: '' }))
    } catch {
      // Pesan galat sudah ditampilkan lewat TasksErrorLine.
    } finally {
      setBusyId(null)
    }
  }

  const toggleAction = async (meeting: MeetingRecord, itemId: string, done: boolean): Promise<void> => {
    setBusyId(`item-${itemId}`)
    try {
      await setMeetingActionItem(meeting.id, itemId, { done })
    } catch {
      // Pesan galat sudah ditampilkan lewat TasksErrorLine.
    } finally {
      setBusyId(null)
    }
  }

  const makeTask = async (meeting: MeetingRecord, itemId: string): Promise<void> => {
    setBusyId(`task-${itemId}`)
    try {
      await setMeetingActionItem(meeting.id, itemId, { createTask: true })
    } catch {
      // Pesan galat sudah ditampilkan lewat TasksErrorLine.
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <h2 style={{ margin: 0, fontSize: 17 }}>Rapat</h2>
        <span style={{ fontSize: 12, color: '#667085' }}>{meetings.length} rapat</span>
        <span style={{ marginLeft: 'auto' }}>
          <SimBadge simulated={backendStatus?.mode !== 'live'} />
        </span>
      </div>
      <BackendStatusLine />
      <TasksErrorLine />
      <p style={{ fontSize: 12, color: '#667085', margin: '0 0 10px' }}>
        Agen berkumpul di ruangan yang dipilih dan berdiskusi bergiliran. Bila tanpa model AI, giliran
        bicara memakai simulasi dan diberi label.
      </p>

      <section style={formStyle}>
        <h3 style={{ margin: '0 0 8px', fontSize: 13 }}>Rapat baru</h3>
        <label style={{ display: 'block', fontSize: 12, color: '#475467', marginBottom: 4 }}>
          Topik
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Contoh: Rencana rilis minggu ini"
            style={inputStyle}
          />
        </label>
        <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
          <label style={{ flex: 1, fontSize: 12, color: '#475467' }}>
            Ruangan
            <select value={room} onChange={(e) => setRoom(e.target.value)} style={inputStyle}>
              <option value="tamu">Ruang Tamu</option>
              <option value="santai">Ruang Santai</option>
            </select>
          </label>
          <label style={{ width: 110, fontSize: 12, color: '#475467' }}>
            Durasi (menit)
            <input
              type="number"
              min={5}
              max={120}
              value={duration}
              onChange={(e) => setDuration(Math.max(5, Math.min(120, Number(e.target.value) || 15)))}
              style={inputStyle}
            />
          </label>
        </div>
        <fieldset style={{ border: 'none', padding: 0, margin: '0 0 10px' }}>
          <legend style={{ fontSize: 12, color: '#475467', padding: 0, marginBottom: 4 }}>Undangan</legend>
          {AGENTS.map((a) => (
            <label key={a.id} style={{ display: 'flex', gap: 6, fontSize: 13, alignItems: 'center', marginBottom: 4 }}>
              <input
                type="checkbox"
                checked={inviteeIds.includes(a.id)}
                onChange={(e) =>
                  setInviteeIds((prev) =>
                    e.target.checked ? [...prev, a.id] : prev.filter((id) => id !== a.id),
                  )
                }
              />
              {a.name} ({a.role})
            </label>
          ))}
        </fieldset>
        <button
          type="button"
          onClick={() => void handleCreate()}
          disabled={!topic.trim() || inviteeIds.length === 0 || creating}
          style={primaryButtonStyle}
        >
          {creating ? 'Membuat...' : 'Jadwalkan rapat'}
        </button>
      </section>

      {meetings.length === 0 && (
        <p style={{ fontSize: 13, color: '#667085' }}>Belum ada rapat. Jadwalkan rapat pertama di atas.</p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {meetings.map((meeting) => {
          const busy = busyId === meeting.id
          return (
            <article key={meeting.id} style={cardStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 14, flex: 1 }}>{meeting.topic}</strong>
                <span style={{ fontSize: 12, fontWeight: 700 }}>{STATUS_LABEL[meeting.status]}</span>
              </div>
              <p style={{ fontSize: 12, color: '#667085', margin: '4px 0' }}>
                {meetingRoom(meeting)} · {meeting.inviteeIds.map(agentName).join(', ')}
                {meeting.startedAt ? ` · Mulai ${timeLabel(meeting.startedAt)}` : ''}
                {meeting.endedAt ? ` · Selesai ${timeLabel(meeting.endedAt)}` : ''}
              </p>

              {meeting.turns.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  <h4 style={{ margin: '0 0 6px', fontSize: 12, color: '#475467' }}>Diskusi</h4>
                  <ul style={{ fontSize: 13, margin: 0, paddingLeft: 16 }}>
                    {meeting.turns.map((turn) => (
                      <li key={turn.id} style={{ marginBottom: 4 }}>
                        <strong>{agentName(turn.speakerId)}:</strong> {turn.text}{' '}
                        {turn.simulated && (
                          <span style={{ fontSize: 11, color: '#8a5a00' }}>(simulasi)</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {meeting.minutes && (
                <div style={{ marginTop: 8 }}>
                  <h4 style={{ margin: '0 0 6px', fontSize: 12, color: '#475467' }}>Notulen</h4>
                  <p style={{ fontSize: 13, margin: 0, whiteSpace: 'pre-wrap' }}>{meeting.minutes}</p>
                </div>
              )}

              <div style={{ marginTop: 8 }}>
                <h4 style={{ margin: '0 0 6px', fontSize: 12, color: '#475467' }}>Tindak lanjut</h4>
                {meeting.actionItems.length === 0 && (
                  <p style={{ fontSize: 12, color: '#667085', margin: '0 0 6px' }}>Belum ada tindak lanjut.</p>
                )}
                {meeting.actionItems.map((item) => (
                  <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <input
                      type="checkbox"
                      checked={item.done}
                      disabled={busyId === `item-${item.id}`}
                      onChange={(e) => void toggleAction(meeting, item.id, e.target.checked)}
                    />
                    <span style={{ fontSize: 13, flex: 1, textDecoration: item.done ? 'line-through' : 'none' }}>
                      {item.title} ({agentName(item.assigneeId)})
                    </span>
                    {item.taskId ? (
                      <span style={{ fontSize: 11, color: '#1e6b2e' }}>Sudah jadi tugas</span>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === `task-${item.id}`}
                        onClick={() => void makeTask(meeting, item.id)}
                        style={smallButtonStyle}
                      >
                        Jadikan tugas
                      </button>
                    )}
                  </div>
                ))}
                {meeting.status !== 'done' && meeting.status !== 'cancelled' && (
                  <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                    <input
                      value={actionTitle[meeting.id] ?? ''}
                      onChange={(e) => setActionTitle((prev) => ({ ...prev, [meeting.id]: e.target.value }))}
                      placeholder="Tindak lanjut baru"
                      style={{ ...inputStyle, marginTop: 0, flex: 1 }}
                    />
                    <select
                      value={actionAssignee[meeting.id] ?? meeting.inviteeIds[0] ?? AGENTS[0].id}
                      onChange={(e) => setActionAssignee((prev) => ({ ...prev, [meeting.id]: e.target.value }))}
                      style={{ ...inputStyle, marginTop: 0, width: 110 }}
                    >
                      {AGENTS.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busyId === `action-${meeting.id}` || !(actionTitle[meeting.id] ?? '').trim()}
                      onClick={() => void addAction(meeting)}
                      style={smallButtonStyle}
                    >
                      Tambah
                    </button>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                {meeting.status === 'scheduled' && (
                  <button type="button" disabled={busy} onClick={() => void act(meeting.id, startMeeting)} style={primarySmallButtonStyle}>
                    Mulai rapat
                  </button>
                )}
                {meeting.status === 'active' && (
                  <>
                    <button type="button" disabled={busy} onClick={() => void act(meeting.id, endMeeting)} style={smallButtonStyle}>
                      Akhiri rapat
                    </button>
                    <button type="button" onClick={() => focusMeeting(meeting)} style={smallButtonStyle}>
                      Lihat di 3D
                    </button>
                  </>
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

const formStyle: React.CSSProperties = {
  border: '1px solid #e4e7ec',
  borderRadius: 10,
  padding: 12,
  marginBottom: 14,
  background: '#fcfcfd',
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
