import { useEffect, useState } from 'react'
import { AGENTS, OWNER } from '../../data/worldData'
import { getBackend } from '../../backend/orchestrator'
import { computeAnalytics, useWorkStore } from '../../backend/workStore'
import type { AnalyticsResponse } from '../../backend/protocol'
import { BackendStatusLine, SimBadge, TasksErrorLine, formatMinutes, formatRp } from './StatusBits'

function displayName(id: string): string {
  if (id === 'owner') return OWNER.displayName
  return AGENTS.find((a) => a.id === id)?.name ?? id
}

function Bar({ label, value, max, color }: { label: string; value: number; max: number; color: string }): React.ReactElement {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
      <span style={{ width: 92, fontSize: 12, color: '#475467', flexShrink: 0 }}>{label}</span>
      <div style={{ flex: 1, height: 12, background: '#eef0f3', borderRadius: 6, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 6 }} />
      </div>
      <span style={{ width: 52, fontSize: 12, textAlign: 'right', flexShrink: 0 }}>{value}</span>
    </div>
  )
}

export function AnalyticsPanel(): React.ReactElement {
  const tasks = useWorkStore((s) => s.tasks)
  const meetings = useWorkStore((s) => s.meetings)
  const chatThreads = useWorkStore((s) => s.chatThreads)
  const activityMinutes = useWorkStore((s) => s.activityMinutes)
  const backendStatus = useWorkStore((s) => s.backendStatus)

  const [backendAnalytics, setBackendAnalytics] = useState<AnalyticsResponse | null>(null)
  const [refreshSeq, setRefreshSeq] = useState(0)

  const computed = computeAnalytics(tasks, meetings, chatThreads, AGENTS.map((a) => a.id))
  // Angka layanan diutamakan bila tersedia; bila layanan belum menjawab,
  // panel menghitung dari keadaan aplikasi sendiri.
  const totals = backendAnalytics?.totals ?? {
    tasks: computed.tasks,
    completed: computed.completed,
    failed: computed.failed,
    running: computed.running,
    queued: computed.queued,
    meetings: computed.meetings,
    chatMessages: computed.chatMessages,
  }
  const stats = {
    ...computed,
    ...totals,
    perAgent: backendAnalytics?.perAgent ?? computed.perAgent,
    costRp: backendAnalytics?.costRp ?? computed.costRp,
    tokensUsed: backendAnalytics?.tokensUsed ?? computed.tokensUsed,
  }

  useEffect(() => {
    let cancelled = false
    getBackend()
      .getAnalytics({})
      .then((res) => {
        if (!cancelled) setBackendAnalytics(res)
      })
      .catch(() => {
        if (!cancelled) setBackendAnalytics(null)
      })
    return () => {
      cancelled = true
    }
  }, [tasks.length, meetings.length, refreshSeq])

  const maxAgent = Math.max(1, ...stats.perAgent.map((p) => p.completed + p.failed + p.running))
  const backendActivity = Object.entries(backendAnalytics?.activityMinutes ?? {}).sort(
    ([, a], [, b]) => b - a,
  )
  const maxBackendActivity = Math.max(1, ...backendActivity.map(([, v]) => v))

  // Menit visual sesi ini, dikelompokkan per karakter.
  const perCharacter = new Map<string, number>()
  for (const [key, value] of Object.entries(activityMinutes)) {
    const [charId] = key.split(':')
    perCharacter.set(charId, (perCharacter.get(charId) ?? 0) + value)
  }
  const characterEntries = [...perCharacter.entries()].sort(([, a], [, b]) => b - a)
  const maxCharacter = Math.max(1, ...characterEntries.map(([, v]) => v))

  const statusTotal = Math.max(1, stats.tasks)
  const statusSegments: Array<{ label: string; count: number; color: string }> = [
    { label: 'Selesai', count: stats.completed, color: '#1e6b2e' },
    { label: 'Gagal', count: stats.failed, color: '#9b2c2c' },
    { label: 'Berjalan/Jeda', count: stats.running, color: '#175cd3' },
    { label: 'Antre', count: stats.queued, color: '#98a2b3' },
  ]

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <h2 style={{ margin: 0, fontSize: 17 }}>Analitik</h2>
        <span style={{ marginLeft: 'auto' }}>
          <SimBadge simulated={backendStatus?.mode !== 'live'} />
        </span>
      </div>
      <BackendStatusLine />
      <TasksErrorLine />
      <p style={{ fontSize: 12, color: '#667085', margin: '0 0 10px' }}>
        Angka dihitung dari keadaan aplikasi sendiri: tugas, rapat, pesan chat, dan jam visual
        simulasi. Bukan data contoh.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 14 }}>
        {[
          { label: 'Tugas selesai', value: String(stats.completed) },
          { label: 'Tugas gagal', value: String(stats.failed) },
          { label: 'Rapat', value: String(stats.meetings) },
          { label: 'Pesan chat', value: String(stats.chatMessages) },
          { label: 'Biaya model', value: formatRp(stats.costRp) },
          { label: 'Token terpakai', value: stats.tokensUsed.toLocaleString('id-ID') },
        ].map((stat) => (
          <div key={stat.label} style={statCardStyle}>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{stat.value}</div>
            <div style={{ fontSize: 11, color: '#667085' }}>{stat.label}</div>
          </div>
        ))}
      </div>

      <h3 style={headingStyle}>Status tugas</h3>
      <div style={{ display: 'flex', height: 14, borderRadius: 7, overflow: 'hidden', marginBottom: 6 }}>
        {statusSegments.map((seg) => (
          <div
            key={seg.label}
            title={`${seg.label}: ${seg.count}`}
            style={{ width: `${(seg.count / statusTotal) * 100}%`, background: seg.color }}
          />
        ))}
      </div>
      <p style={{ fontSize: 12, color: '#667085', margin: '0 0 14px' }}>
        {statusSegments.map((s) => `${s.label} ${s.count}`).join(' · ')} dari {stats.tasks} tugas.
      </p>

      <h3 style={headingStyle}>Per agen</h3>
      {stats.perAgent.map((row) => (
        <div key={row.agentId} style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>{displayName(row.agentId)}</div>
          <Bar label="Selesai" value={row.completed} max={maxAgent} color="#1e6b2e" />
          <Bar label="Gagal" value={row.failed} max={maxAgent} color="#9b2c2c" />
          <Bar label="Berjalan" value={row.running} max={maxAgent} color="#175cd3" />
        </div>
      ))}

      <h3 style={headingStyle}>Waktu kerja dari catatan layanan</h3>
      {backendActivity.length === 0 ? (
        <p style={{ fontSize: 12, color: '#667085' }}>
          Belum ada catatan waktu. Menit tercatat saat tugas berjalan dan saat aktivitas dilaporkan.
        </p>
      ) : (
        backendActivity.slice(0, 8).map(([key, value]) => {
          const [charId, activity] = key.split(':')
          return (
            <Bar
              key={key}
              label={`${displayName(charId)} ${activity}`}
              value={Math.round(value)}
              max={Math.round(maxBackendActivity)}
              color="#7a3ea0"
            />
          )
        })
      )}
      <p style={{ fontSize: 11, color: '#667085', margin: '2px 0 14px' }}>
        Satuan menit jam virtual.
      </p>

      <h3 style={headingStyle}>Waktu aktivitas visual sesi ini</h3>
      {characterEntries.length === 0 ? (
        <p style={{ fontSize: 12, color: '#667085' }}>Simulasi baru berjalan; menit tercatat tiap 10 detik.</p>
      ) : (
        characterEntries.map(([charId, value]) => (
          <Bar
            key={charId}
            label={displayName(charId)}
            value={Math.round(value)}
            max={Math.round(maxCharacter)}
            color="#2e7d6b"
          />
        ))
      )}
      <p style={{ fontSize: 11, color: '#667085', margin: '2px 0 14px' }}>
        Total {formatMinutes([...perCharacter.values()].reduce((a, b) => a + b, 0))} di semua karakter
        sesi ini.
      </p>

      <button type="button" onClick={() => setRefreshSeq((n) => n + 1)} style={smallButtonStyle}>
        Muat ulang analitik layanan
      </button>
    </div>
  )
}

const headingStyle: React.CSSProperties = {
  margin: '16px 0 8px',
  fontSize: 13,
}

const statCardStyle: React.CSSProperties = {
  border: '1px solid #e4e7ec',
  borderRadius: 10,
  padding: '10px 12px',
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
