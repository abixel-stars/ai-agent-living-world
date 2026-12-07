import { LogOut } from 'lucide-react'
import { WORLD_NAME } from '../../data/worldData'
import { useAppStore } from '../../state/useAppStore'
import { useWorkStore } from '../../backend/workStore'

type Quality = 'Low' | 'Medium' | 'High' | 'Auto'

const QUALITIES: Quality[] = ['Low', 'Medium', 'High', 'Auto']

export default function SettingsPanel() {
  const session = useAppStore((s) => s.session)
  const setSession = useAppStore((s) => s.setSession)
  const quality = useAppStore((s) => s.renderQuality)
  const setRenderQuality = useAppStore((s) => s.setRenderQuality)
  const backendKind = useWorkStore((s) => s.backendKind)
  const backendStatus = useWorkStore((s) => s.backendStatus)

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-lg font-bold leading-tight">Settings</h2>
        <p className="mt-1 text-sm text-inksoft">Dunia: {WORLD_NAME}</p>
      </section>

      <section>
        <label htmlFor="render-quality" className="mb-1.5 block text-[13px] font-semibold">
          Kualitas rendering
        </label>
        <select
          id="render-quality"
          value={quality}
          onChange={(e) => setRenderQuality(e.target.value as Quality)}
          className="w-full rounded-full border border-line bg-white px-4 py-2.5 text-sm"
        >
          {QUALITIES.map((q) => (
            <option key={q} value={q}>
              {q}
            </option>
          ))}
        </select>
        <p className="mt-2 text-[13px] leading-relaxed text-inksoft">
          Kualitas rendering membatasi ketajaman gambar (pixel ratio) agar
          dunia tetap lancar di perangkat rendah.
        </p>
      </section>

      <section>
        <h3 className="text-[13px] font-semibold uppercase tracking-wide text-inksoft">Mode</h3>
        {session?.mode === 'demo' ? (
          <p className="mt-1.5 text-sm leading-relaxed">
            Mode demo. Tanpa backend dan tanpa data nyata.
          </p>
        ) : (
          <p className="mt-1.5 text-sm leading-relaxed">
            Mode live. Akun terhubung lewat Supabase Auth.
          </p>
        )}
      </section>

      <section>
        <h3 className="text-[13px] font-semibold uppercase tracking-wide text-inksoft">
          Layanan tugas dan model AI
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed">
          {backendKind === 'remote'
            ? 'Terhubung ke layanan orkestrasi tugas.'
            : 'Mode simulasi lokal. Tugas dan balasan chat dijalankan sebagai simulasi, bukan pekerjaan AI sungguhan.'}
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-inksoft">
          Penyedia model: {backendStatus?.provider ?? 'belum diketahui'}
          {backendStatus?.model ? ` (${backendStatus.model})` : ''} ·{' '}
          {backendStatus?.llmConfigured ? 'terkonfigurasi' : 'belum terkonfigurasi'} · mode{' '}
          {backendStatus?.mode ?? 'simulasi'}.
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-inksoft">
          Aktivasi nyata memakai variabel environment (nama saja, tanpa nilai): VITE_API_BASE_URL,
          VITE_API_KEY, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, LLM_PROVIDER, LLM_API_KEY,
          LLM_MODEL. Kunci tidak pernah ditulis di kode atau dokumen.
        </p>
      </section>

      <section>
        <h3 className="text-[13px] font-semibold uppercase tracking-wide text-inksoft">Akun</h3>
        <div className="mt-1 flex items-baseline justify-between gap-4 border-b border-line/70 py-2.5">
          <span className="text-sm text-inksoft">Nama</span>
          <span className="text-sm font-semibold">{session?.userName}</span>
        </div>
        <div className="flex items-baseline justify-between gap-4 border-b border-line/70 py-2.5">
          <span className="text-sm text-inksoft">Email</span>
          <span className="text-sm font-semibold">{session?.email ?? 'Tanpa email (demo)'}</span>
        </div>
        <button
          type="button"
          onClick={() => setSession(null)}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-full border border-ink/20 bg-white px-4 py-2.5 text-sm font-semibold text-ink"
        >
          <LogOut size={17} />
          Keluar
        </button>
      </section>
    </div>
  )
}
