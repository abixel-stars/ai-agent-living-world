import { useEffect, useState } from 'react'
import { AGENTS } from '../../data/worldData'
import { sendChatMessage } from '../../backend/orchestrator'
import { useWorkStore } from '../../backend/workStore'
import { useAppStore } from '../../state/useAppStore'
import { BackendStatusLine, SimBadge, TasksErrorLine } from './StatusBits'

export function TeamsPanel(): React.ReactElement {
  const tasks = useWorkStore((s) => s.tasks)
  const chatThreads = useWorkStore((s) => s.chatThreads)
  const chatSending = useWorkStore((s) => s.chatSending)
  const backendStatus = useWorkStore((s) => s.backendStatus)
  const setTaskDraftAssignee = useWorkStore((s) => s.setTaskDraftAssignee)
  const [openChatId, setOpenChatId] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const chatTargetAgentId = useWorkStore((s) => s.chatTargetAgentId)
  const setChatTargetAgentId = useWorkStore((s) => s.setChatTargetAgentId)

  useEffect(() => {
    if (chatTargetAgentId) {
      setOpenChatId(chatTargetAgentId)
      setChatTargetAgentId(null)
    }
  }, [chatTargetAgentId, setChatTargetAgentId])

  const giveTask = (agentId: string): void => {
    setTaskDraftAssignee(agentId)
    const store = useAppStore.getState()
    store.setNav('tasks')
    store.select({ kind: 'phase', nav: 'tasks' })
  }

  const send = async (agentId: string): Promise<void> => {
    const text = (drafts[agentId] ?? '').trim()
    if (!text || chatSending[agentId]) return
    setDrafts((prev) => ({ ...prev, [agentId]: '' }))
    await sendChatMessage(agentId, text)
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <h2 style={{ margin: 0, fontSize: 17 }}>Tim</h2>
        <span style={{ marginLeft: 'auto' }}>
          <SimBadge simulated={backendStatus?.mode !== 'live'} />
        </span>
      </div>
      <BackendStatusLine />
      <TasksErrorLine />
      <p style={{ fontSize: 12, color: '#667085', margin: '0 0 10px' }}>
        Lima penghuni rumah: Abi sebagai Owner, dan empat agen. Chat memakai adaptor yang sama dengan
        tugas: balasan simulasi diberi label, balasan model sungguhan tidak.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {AGENTS.map((agent) => {
          const running = tasks.find(
            (t) => t.assigneeId === agent.id && (t.status === 'running' || t.status === 'paused'),
          )
          const thread = chatThreads[agent.id] ?? []
          const chatOpen = openChatId === agent.id
          return (
            <article key={agent.id} style={cardStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ flex: 1 }}>
                  <strong style={{ fontSize: 14 }}>{agent.name}</strong>
                  <span style={{ fontSize: 12, color: '#667085' }}> · {agent.role}</span>
                  <p style={{ fontSize: 12, color: '#667085', margin: '2px 0 0' }}>
                    Meja {agent.deskId}
                    {running ? ` · Mengerjakan: ${running.title}` : ''}
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                <button type="button" onClick={() => giveTask(agent.id)} style={smallButtonStyle}>
                  Beri Tugas
                </button>
                <button
                  type="button"
                  onClick={() => setOpenChatId(chatOpen ? null : agent.id)}
                  style={smallButtonStyle}
                >
                  {chatOpen ? 'Tutup chat' : 'Chat'}
                </button>
              </div>

              {chatOpen && (
                <div style={{ marginTop: 10, borderTop: '1px solid #eef0f3', paddingTop: 10 }}>
                  {thread.length === 0 && (
                    <p style={{ fontSize: 12, color: '#667085', margin: '0 0 8px' }}>
                      Belum ada pesan. Tulis pesan pertama di bawah.
                    </p>
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8, maxHeight: 260, overflowY: 'auto' }}>
                    {thread.map((msg) => (
                      <div
                        key={msg.id}
                        style={{
                          alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                          maxWidth: '85%',
                          background: msg.role === 'user' ? '#e8f0fe' : '#f2f4f7',
                          borderRadius: 10,
                          padding: '7px 10px',
                          fontSize: 13,
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {msg.text}
                        {msg.role === 'agent' && msg.simulated && (
                          <span style={{ display: 'block', fontSize: 11, color: '#8a5a00', marginTop: 2 }}>
                            Balasan simulasi
                          </span>
                        )}
                      </div>
                    ))}
                    {chatSending[agent.id] && (
                      <div style={{ fontSize: 12, color: '#667085' }}>Mengetik...</div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      value={drafts[agent.id] ?? ''}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [agent.id]: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void send(agent.id)
                      }}
                      placeholder={`Pesan untuk ${agent.name}...`}
                      style={{ ...inputStyle, marginTop: 0, flex: 1 }}
                    />
                    <button
                      type="button"
                      disabled={!(drafts[agent.id] ?? '').trim() || chatSending[agent.id]}
                      onClick={() => void send(agent.id)}
                      style={primarySmallButtonStyle}
                    >
                      Kirim
                    </button>
                  </div>
                </div>
              )}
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
