import { Eye, EyeOff } from 'lucide-react'
import { WORLD_NAME } from '../../data/worldData'
import { useAppStore } from '../../state/useAppStore'
import { ROOMS } from '../../world/layout'

const FLOORS = [1, 2]

export default function BuildingPanel() {
  const floor = useAppStore((s) => s.floor)
  const setFloor = useAppStore((s) => s.setFloor)
  const cameraMode = useAppStore((s) => s.cameraMode)
  const setCameraMode = useAppStore((s) => s.setCameraMode)
  const roofHidden = useAppStore((s) => s.roofHidden)
  const toggleRoof = useAppStore((s) => s.toggleRoof)

  function handleFloor(next: number) {
    setFloor(next)
    // Reframe without touching the camera rig: a single floor is shown
    // grounded, so the focus framing (no floor-height offset) keeps it in
    // view; returning to the whole house restores the orbit framing.
    if (next > 1 && cameraMode === 'orbit') setCameraMode('focus')
    if (next === 1 && cameraMode === 'focus') setCameraMode('orbit')
  }

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-lg font-bold leading-tight">Rumah {WORLD_NAME}</h2>
        <p className="mt-1 text-sm leading-relaxed text-inksoft">
          Rumah biasa 2 lantai, tempat tinggal dan ruang kerja {WORLD_NAME}.
        </p>
      </section>

      <section>
        <h3 className="text-[13px] font-semibold uppercase tracking-wide text-inksoft">
          Pilih lantai
        </h3>
        <div className="mt-2.5 flex gap-2" role="group" aria-label="Pilih lantai">
          {FLOORS.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={floor === n}
              onClick={() => handleFloor(n)}
              className={`h-10 w-10 rounded-full text-sm font-semibold tabular-nums ${
                floor === n ? 'bg-ink text-white' : 'border border-line bg-white text-ink'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm leading-relaxed">
          {floor === 1
            ? 'Rumah utuh: teras, ruang tamu, ruang kerja bersama, dapur, dan interior lantai 2 terlihat dari luar.'
            : 'Lantai 2: ruang kerja Owner, kamar tidur, ruang santai, dan balkon. Lantai ditampilkan di permukaan tanah, tanpa atap di atasnya.'}
        </p>
      </section>

      <section>
        <button
          type="button"
          aria-pressed={roofHidden}
          onClick={toggleRoof}
          className="flex w-full items-center justify-center gap-2 rounded-full border border-ink/20 bg-white px-4 py-2.5 text-sm font-semibold text-ink"
        >
          {roofHidden ? <Eye size={17} /> : <EyeOff size={17} />}
          {roofHidden ? 'Tampilkan atap' : 'Sembunyikan atap'}
        </button>
        <p className="mt-2 text-[13px] leading-relaxed text-inksoft">
          Sembunyikan atap untuk melihat lantai 2 dari atas.
        </p>
      </section>

      <section>
        <h3 className="text-[13px] font-semibold uppercase tracking-wide text-inksoft">
          Ruangan
        </h3>
        <ul className="mt-2 space-y-1">
          {ROOMS.map((room) => (
            <li
              key={`${room.name}-${room.detail}`}
              className="flex items-baseline justify-between gap-4 border-b border-line/70 py-2 last:border-b-0"
            >
              <span className="text-sm">{room.name}</span>
              <span className="shrink-0 text-[13px] text-inksoft">{room.detail}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[13px] leading-relaxed text-inksoft">
          Karakter berpindah antar ruangan dan lantai lewat tangga, mengikuti
          jadwal visual harian.
        </p>
      </section>
    </div>
  )
}
