import { useRef, useState } from 'react'
import { PROP_CATALOG } from '../../world/catalog'
import {
  deleteSelected,
  exportLayoutJson,
  importLayoutJson,
  rotateSelected,
} from '../../world/buildActions'
import { redoLayoutChange, saveLayoutToRemote, undoLayoutChange } from '../../backend/orchestrator'
import { useWorkStore } from '../../backend/workStore'
import { useAppStore } from '../../state/useAppStore'
import { TasksErrorLine } from './StatusBits'

export function BuildPanel(): React.ReactElement {
  const buildMode = useWorkStore((s) => s.buildMode)
  const layoutProps = useWorkStore((s) => s.layoutProps)
  const layoutSource = useWorkStore((s) => s.layoutSource)
  const layoutDirty = useWorkStore((s) => s.layoutDirty)
  const backendKind = useWorkStore((s) => s.backendKind)
  const canUndo = useWorkStore((s) => s.historyPast.length > 0)
  const canRedo = useWorkStore((s) => s.historyFuture.length > 0)
  const floor = useAppStore((s) => s.floor)
  const setBuildMode = useWorkStore((s) => s.setBuildMode)

  const [saving, setSaving] = useState(false)
  const [importNote, setImportNote] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const selected = layoutProps.find((p) => p.id === buildMode.selectedPropId) ?? null
  const selectedLabel = selected
    ? (PROP_CATALOG.find((c) => c.kind === selected.kind)?.label ?? selected.kind)
    : null

  const toggleBuildMode = (): void => {
    if (buildMode.active) {
      setBuildMode({ active: false, catalogKind: null, ghost: null, moveMode: false, selectedPropId: null })
    } else {
      setBuildMode({ active: true })
      useAppStore.getState().setOwnerMoveMode(false)
    }
  }

  const handleSave = async (): Promise<void> => {
    setSaving(true)
    try {
      await saveLayoutToRemote()
    } catch {
      // Pesan galat sudah ditampilkan lewat TasksErrorLine.
    } finally {
      setSaving(false)
    }
  }

  const handleExport = (): void => {
    const blob = new Blob([exportLayoutJson()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'tata-letak-rumah.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleImportFile = async (file: File): Promise<void> => {
    const text = await file.text()
    const res = importLayoutJson(text)
    if (res.reason) {
      setImportNote(`Import gagal: ${res.reason} (${res.rejected} ditolak.)`)
    } else {
      setImportNote(`Import selesai: ${res.accepted} diterima, ${res.rejected} ditolak.`)
    }
  }

  const rotate = (): void => {
    const res = rotateSelected()
    if (!res.ok) {
      useAppStore.getState().pushTicker(res.reason ?? 'Tidak dapat diputar.', 'info')
    }
  }

  return (
    <div>
      <h2 style={{ margin: '0 0 4px', fontSize: 17 }}>Mode Bangun</h2>
      <p style={{ fontSize: 12, color: '#667085', margin: '0 0 10px' }}>
        Pindahkan, tambah, dan hapus furnitur di dalam rumah. Perubahan tersimpan lokal di perangkat
        ini
        {layoutSource === 'remote' ? ' dan dapat dikirim ke layanan.' : '.'}
        {layoutDirty ? ' Ada perubahan lokal yang belum dikirim ke layanan.' : ''}
      </p>
      <TasksErrorLine />

      <button type="button" onClick={toggleBuildMode} style={buildMode.active ? activeButtonStyle : primaryButtonStyle}>
        {buildMode.active ? 'Keluar dari mode bangun' : 'Masuk mode bangun'}
      </button>

      {buildMode.active && (
        <>
          <p style={{ fontSize: 12, color: '#667085', margin: '10px 0' }}>
            Lantai yang diedit mengikuti lantai yang sedang ditampilkan (saat ini lantai {floor}).
            Klik lantai untuk menempatkan properti terpilih, atau klik properti untuk memilihnya.
            Penempatan yang menutup pintu, tangga, atau jalur jalan ditolak.
          </p>
          <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
            <button type="button" onClick={() => useAppStore.getState().setFloor(1)} style={floor === 1 ? activeSmallButtonStyle : smallButtonStyle}>
              Lantai 1
            </button>
            <button type="button" onClick={() => useAppStore.getState().setFloor(2)} style={floor === 2 ? activeSmallButtonStyle : smallButtonStyle}>
              Lantai 2
            </button>
            <button type="button" onClick={() => undoLayoutChange()} disabled={!canUndo} style={smallButtonStyle}>
              Urungkan
            </button>
            <button type="button" onClick={() => redoLayoutChange()} disabled={!canRedo} style={smallButtonStyle}>
              Ulangi
            </button>
          </div>

          <h3 style={{ margin: '0 0 8px', fontSize: 13 }}>Tambah properti</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
            {PROP_CATALOG.map((entry) => (
              <button
                key={entry.kind}
                type="button"
                onClick={() =>
                  setBuildMode({ catalogKind: entry.kind, selectedPropId: null, moveMode: false })
                }
                style={buildMode.catalogKind === entry.kind ? activeSmallButtonStyle : smallButtonStyle}
              >
                {entry.label}
              </button>
            ))}
          </div>
          {buildMode.catalogKind && (
            <p style={{ fontSize: 12, color: '#175cd3', margin: '0 0 12px' }}>
              Klik lantai untuk menempatkan{' '}
              {PROP_CATALOG.find((c) => c.kind === buildMode.catalogKind)?.label}. Tekan Esc atau pilih
              properti lain untuk batal.
            </p>
          )}

          {selected && (
            <section style={formStyle}>
              <h3 style={{ margin: '0 0 8px', fontSize: 13 }}>Terpilih: {selectedLabel}</h3>
              <p style={{ fontSize: 12, color: '#667085', margin: '0 0 8px' }}>
                Lantai {selected.floor} · Posisi ({selected.x.toFixed(1)}, {selected.z.toFixed(1)})
              </p>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" onClick={rotate} style={smallButtonStyle}>
                  Putar 90 derajat
                </button>
                <button
                  type="button"
                  onClick={() => setBuildMode({ moveMode: !buildMode.moveMode, catalogKind: null })}
                  style={buildMode.moveMode ? activeSmallButtonStyle : smallButtonStyle}
                >
                  {buildMode.moveMode ? 'Klik lantai untuk pindah...' : 'Pindahkan'}
                </button>
                <button type="button" onClick={deleteSelected} style={dangerButtonStyle}>
                  Hapus
                </button>
              </div>
            </section>
          )}

          <p style={{ fontSize: 12, color: '#667085', margin: '12px 0' }}>
            {layoutProps.length} properti kustom di rumah.
          </p>
        </>
      )}

      <h3 style={{ margin: '14px 0 8px', fontSize: 13 }}>Simpan dan bagikan</h3>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {backendKind === 'remote' && (
          <button type="button" onClick={() => void handleSave()} disabled={!layoutDirty || saving} style={smallButtonStyle}>
            {saving ? 'Mengirim...' : layoutDirty ? 'Kirim ke layanan' : 'Sudah tersimpan di layanan'}
          </button>
        )}
        <button type="button" onClick={handleExport} style={smallButtonStyle}>
          Export JSON
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} style={smallButtonStyle}>
          Import JSON
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void handleImportFile(file)
            e.target.value = ''
          }}
        />
      </div>
      {importNote && <p style={{ fontSize: 12, color: '#475467', margin: '8px 0 0' }}>{importNote}</p>}
    </div>
  )
}

const formStyle: React.CSSProperties = {
  border: '1px solid #e4e7ec',
  borderRadius: 10,
  padding: 12,
  marginBottom: 12,
  background: '#fcfcfd',
}

const smallButtonStyle: React.CSSProperties = {
  fontSize: 12,
  padding: '6px 10px',
  borderRadius: 8,
  border: '1px solid #d0d5dd',
  background: '#fff',
  cursor: 'pointer',
}

const activeSmallButtonStyle: React.CSSProperties = {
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

const activeButtonStyle: React.CSSProperties = {
  ...primaryButtonStyle,
  background: '#9b2c2c',
}

const dangerButtonStyle: React.CSSProperties = {
  ...smallButtonStyle,
  color: '#9b2c2c',
  borderColor: '#f5c2c2',
}
