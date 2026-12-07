/**
 * Operasi mode bangun (Fase 6) di luar panel: penempatan lewat klik di
 * lantai, pemindahan, rotasi, hapus, dan export/import JSON. Semua
 * perubahan lewat applyLayoutProps sehingga riwayat undo, cermin
 * localStorage, dan penanda kotor (sinkronisasi server) selalu konsisten.
 */
import { applyLayoutProps } from '../backend/orchestrator'
import type { LayoutProp } from '../backend/protocol'
import { useWorkStore } from '../backend/workStore'
import { checkPlacement, validateLayout } from './buildValidation'
import { catalogEntry, type LayoutPropKind } from './catalog'

let propSeq = 0

function newPropId(): string {
  propSeq += 1
  return `prop_${Date.now().toString(36)}_${propSeq}`
}

/** Rapikan posisi ke kisi 0,1 m agar tata letak rapi. */
export function snapCoord(value: number): number {
  return Math.round(value * 10) / 10
}

export interface BuildActionResult {
  ok: boolean
  reason?: string
}

export function placePropAt(
  kind: LayoutPropKind,
  x: number,
  z: number,
  floor: 1 | 2,
): BuildActionResult {
  const entry = catalogEntry(kind)
  if (!entry) return { ok: false, reason: 'Jenis properti tidak dikenal.' }
  const prop: LayoutProp = {
    id: newPropId(),
    kind,
    x: snapCoord(x),
    z: snapCoord(z),
    rotY: 0,
    floor,
  }
  const { layoutProps } = useWorkStore.getState()
  const check = checkPlacement(prop, layoutProps)
  if (!check.ok) return check
  const next = [...layoutProps, prop]
  const whole = validateLayout(next)
  if (!whole.ok) return whole
  applyLayoutProps(next, 'local')
  useWorkStore.getState().setBuildMode({ selectedPropId: prop.id, catalogKind: null, ghost: null })
  return { ok: true }
}

export function moveSelectedTo(x: number, z: number): BuildActionResult {
  const store = useWorkStore.getState()
  const id = store.buildMode.selectedPropId
  if (!id) return { ok: false, reason: 'Tidak ada properti terpilih.' }
  const prop = store.layoutProps.find((p) => p.id === id)
  if (!prop) return { ok: false, reason: 'Properti terpilih tidak ditemukan.' }
  const moved: LayoutProp = { ...prop, x: snapCoord(x), z: snapCoord(z) }
  const others = store.layoutProps.filter((p) => p.id !== id)
  const check = checkPlacement(moved, others)
  if (!check.ok) return check
  const next = [...others, moved]
  const whole = validateLayout(next)
  if (!whole.ok) return whole
  applyLayoutProps(next, 'local')
  store.setBuildMode({ moveMode: false, ghost: null })
  return { ok: true }
}

export function rotateSelected(): BuildActionResult {
  const store = useWorkStore.getState()
  const id = store.buildMode.selectedPropId
  if (!id) return { ok: false, reason: 'Tidak ada properti terpilih.' }
  const prop = store.layoutProps.find((p) => p.id === id)
  if (!prop) return { ok: false, reason: 'Properti terpilih tidak ditemukan.' }
  const rotated: LayoutProp = { ...prop, rotY: (prop.rotY + Math.PI / 2) % (Math.PI * 2) }
  const others = store.layoutProps.filter((p) => p.id !== id)
  const check = checkPlacement(rotated, others)
  if (!check.ok) return check
  const next = [...others, rotated]
  const whole = validateLayout(next)
  if (!whole.ok) return whole
  applyLayoutProps(next, 'local')
  return { ok: true }
}

export function deleteSelected(): void {
  const store = useWorkStore.getState()
  const id = store.buildMode.selectedPropId
  if (!id) return
  applyLayoutProps(
    store.layoutProps.filter((p) => p.id !== id),
    'local',
  )
  store.setBuildMode({ selectedPropId: null, moveMode: false, ghost: null })
}

export function exportLayoutJson(): string {
  const props = useWorkStore.getState().layoutProps
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), props }, null, 2)
}

export interface ImportResult {
  accepted: number
  rejected: number
  reason?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** Import mengganti seluruh tata letak. Setiap properti diperiksa satu
 *  per satu; bila ada yang tidak lolos atau uji jangkauan gagal, tidak
 *  ada yang diterapkan. */
export function importLayoutJson(text: string): ImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text) as unknown
  } catch {
    return { accepted: 0, rejected: 0, reason: 'File bukan JSON yang valid.' }
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.props)) {
    return { accepted: 0, rejected: 0, reason: 'Format file tidak dikenal: properti "props" tidak ditemukan.' }
  }
  const candidates: LayoutProp[] = []
  let rejected = 0
  for (const raw of parsed.props as unknown[]) {
    if (!isRecord(raw)) {
      rejected += 1
      continue
    }
    const kind = raw.kind
    const x = raw.x
    const z = raw.z
    const rotY = raw.rotY
    const floor = raw.floor
    if (
      typeof kind !== 'string' ||
      !catalogEntry(kind as LayoutPropKind) ||
      typeof x !== 'number' ||
      !Number.isFinite(x) ||
      typeof z !== 'number' ||
      !Number.isFinite(z) ||
      typeof rotY !== 'number' ||
      !Number.isFinite(rotY) ||
      (floor !== 1 && floor !== 2)
    ) {
      rejected += 1
      continue
    }
    const prop: LayoutProp = {
      id: typeof raw.id === 'string' && raw.id ? raw.id : newPropId(),
      kind: kind as LayoutPropKind,
      x: snapCoord(x),
      z: snapCoord(z),
      rotY,
      floor,
    }
    if (!checkPlacement(prop, candidates).ok) {
      rejected += 1
      continue
    }
    candidates.push(prop)
  }
  if (candidates.length === 0) {
    return { accepted: 0, rejected, reason: 'Tidak ada properti valid dalam file.' }
  }
  const whole = validateLayout(candidates)
  if (!whole.ok) {
    return { accepted: 0, rejected: candidates.length + rejected, reason: whole.reason }
  }
  applyLayoutProps(candidates, 'local')
  useWorkStore.getState().setBuildMode({ selectedPropId: null, moveMode: false, ghost: null })
  return { accepted: candidates.length, rejected }
}
