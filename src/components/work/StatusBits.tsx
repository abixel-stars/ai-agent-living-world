import { useWorkStore } from '../../backend/workStore'

/** Lencana jujur: simulasi lokal vs eksekusi lewat layanan. */
export function SimBadge({ simulated }: { simulated: boolean }): React.ReactElement {
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 700,
        padding: '2px 7px',
        borderRadius: 999,
        background: simulated ? '#fdf0d5' : '#e3f2e4',
        color: simulated ? '#8a5a00' : '#1e6b2e',
        border: `1px solid ${simulated ? '#ecd28a' : '#9ed1a5'}`,
        whiteSpace: 'nowrap',
      }}
    >
      {simulated ? 'Simulasi' : 'Live'}
    </span>
  )
}

/** Satu baris status layanan: mode apa yang aktif dan apakah model
 *  benar-benar terhubung. */
export function BackendStatusLine(): React.ReactElement | null {
  const backendKind = useWorkStore((s) => s.backendKind)
  const backendStatus = useWorkStore((s) => s.backendStatus)
  const backendReachable = useWorkStore((s) => s.backendReachable)
  if (backendKind === 'unknown' || !backendStatus) return null
  const providerText = !backendStatus.llmConfigured
    ? 'tanpa model AI'
    : `model ${backendStatus.provider ?? 'default'}${backendStatus.model ? `/${backendStatus.model}` : ''}`
  return (
    <p style={{ fontSize: 12, color: '#667085', margin: '0 0 10px' }}>
      {backendKind === 'remote'
        ? `Terhubung ke layanan tugas (${providerText}).`
        : backendReachable
          ? `Layanan tidak terjangkau, memakai simulasi lokal (${providerText}).`
          : `Mode simulasi lokal (${providerText}). Tugas dijalankan sebagai simulasi, bukan pekerjaan AI sungguhan.`}
    </p>
  )
}

/** Apakah status layanan berarti simulasi (bukan eksekusi model nyata). */
export function isSimulatedStatus(status: { mode: 'live' | 'simulated' } | null | undefined): boolean {
  return !status || status.mode === 'simulated'
}

export function TasksErrorLine(): React.ReactElement | null {
  const tasksError = useWorkStore((s) => s.tasksError)
  if (!tasksError) return null
  return (
    <p
      role="alert"
      style={{
        fontSize: 12,
        color: '#9b2c2c',
        background: '#fdecec',
        border: '1px solid #f5c2c2',
        borderRadius: 8,
        padding: '8px 10px',
        margin: '0 0 10px',
      }}
    >
      {tasksError}
    </p>
  )
}

export function formatRp(value: number): string {
  if (!value) return 'Rp0'
  return `Rp${Math.round(value).toLocaleString('id-ID')}`
}

export function formatMinutes(minutes: number): string {
  const total = Math.round(minutes)
  if (total < 60) return `${total} mnt`
  const hours = Math.floor(total / 60)
  const rest = total % 60
  return rest === 0 ? `${hours} jam` : `${hours} jam ${rest} mnt`
}

export function formatDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '-'
  if (ms < 1000) return `${Math.round(ms)} mdtk`
  return `${(ms / 1000).toFixed(1)} dtk`
}
