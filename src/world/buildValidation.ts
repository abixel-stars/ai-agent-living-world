/**
 * Validasi penempatan mode bangun (Fase 6, penjaga spek seksi 6): edit
 * tata letak tidak boleh memutus graf waypoint. Pemeriksaan berlapis:
 * tapak di dalam batas interior, tidak menabrak furnitur/dinding statis,
 * tidak menutup celah pintu dan jalur tangga, lalu uji jangkauan: setiap
 * simpul penting tetap dapat dicapai dari simpul lainnya lewat ruas graf
 * yang tidak memotong tapak properti mana pun.
 */
import type { LayoutProp } from '../backend/protocol'
import { catalogEntry, footprint } from './catalog'
import {
  COLLIDERS_BY_FLOOR,
  DOOR_GAPS,
  INTERIOR_BOUNDS,
  KEEP_CLEAR,
  STAIR_OPENING,
  STAIR_RUN,
  WAYPOINTS,
  type Rect,
} from './layout'

const BODY_RADIUS = 0.35

/** Simpul yang harus selalu saling terjangkau di tiap lantai. */
const ESSENTIAL_NODES: Record<1 | 2, string[]> = {
  1: ['entrance', 'tamu', 'kerja', 'dapur', 'stairBase'],
  2: ['landing', 'ownerRoom', 'santai', 'bedroom', 'balkon'],
}

interface FootprintRect extends Rect {
  floor: 1 | 2
}

function propRect(prop: LayoutProp): FootprintRect | null {
  const entry = catalogEntry(prop.kind)
  if (!entry) return null
  const fp = footprint(entry, prop.rotY)
  return {
    minX: prop.x - fp.w / 2,
    maxX: prop.x + fp.w / 2,
    minZ: prop.z - fp.d / 2,
    maxZ: prop.z + fp.d / 2,
    floor: prop.floor,
  }
}

function rectsOverlap(a: Rect, b: Rect, gap: number): boolean {
  return a.minX < b.maxX + gap && a.maxX > b.minX - gap && a.minZ < b.maxZ + gap && a.maxZ > b.minZ - gap
}

function distancePointToRect(x: number, z: number, r: Rect): number {
  const dx = Math.max(r.minX - x, 0, x - r.maxX)
  const dz = Math.max(r.minZ - z, 0, z - r.maxZ)
  return Math.hypot(dx, dz)
}

function segmentHitsRect(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  rect: Rect,
  margin: number,
): boolean {
  const expanded: Rect = {
    minX: rect.minX - margin,
    maxX: rect.maxX + margin,
    minZ: rect.minZ - margin,
    maxZ: rect.maxZ + margin,
  }
  const dx = x2 - x1
  const dz = z2 - z1
  const dist = Math.hypot(dx, dz)
  const steps = Math.max(1, Math.ceil(dist / 0.15))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const x = x1 + dx * t
    const z = z1 + dz * t
    if (x >= expanded.minX && x <= expanded.maxX && z >= expanded.minZ && z <= expanded.maxZ) {
      return true
    }
  }
  return false
}

function waypointFloor(y: number): 1 | 2 {
  return y >= 3.3 ? 2 : 1
}

/** Uji jangkauan: BFS di atas graf waypoint dengan ruas yang diblokir
 *  tapak properti dihilangkan. Mengembalikan simpul penting yang tidak
 *  terjangkau, atau daftar kosong bila semua terhubung. */
function unreachableEssentials(props: LayoutProp[]): string[] {
  const footprints = props
    .map(propRect)
    .filter((r): r is FootprintRect => r !== null)
  const blocked = (a: (typeof WAYPOINTS)[number], b: (typeof WAYPOINTS)[number]): boolean => {
    const floor = waypointFloor(a.y)
    if (waypointFloor(b.y) !== floor) return false
    return footprints.some(
      (fp) => fp.floor === floor && segmentHitsRect(a.x, a.z, b.x, b.z, fp, BODY_RADIUS),
    )
  }
  const byId = new Map(WAYPOINTS.map((w) => [w.id, w]))
  const adjacency = new Map<string, string[]>()
  for (const w of WAYPOINTS) {
    const neighbors: string[] = []
    for (const linkId of w.links) {
      const other = byId.get(linkId)
      if (!other) continue
      if (!blocked(w, other)) neighbors.push(linkId)
    }
    adjacency.set(w.id, neighbors)
  }
  const unreachable: string[] = []
  for (const floor of [1, 2] as const) {
    const essentials = ESSENTIAL_NODES[floor]
    const start = essentials[0]
    const seen = new Set<string>([start])
    const queue = [start]
    while (queue.length > 0) {
      const current = queue.shift() as string
      for (const next of adjacency.get(current) ?? []) {
        if (!seen.has(next)) {
          seen.add(next)
          queue.push(next)
        }
      }
    }
    for (const id of essentials) {
      if (!seen.has(id)) unreachable.push(id)
    }
  }
  return unreachable
}

export interface PlacementCheck {
  ok: boolean
  reason?: string
}

/** Periksa satu properti terhadap dunia statis dan properti lain.
 *  `others` adalah properti yang sudah ada, tanpa properti yang sedang
 *  diperiksa (untuk pemindahan, properti lama dikeluarkan dulu). */
export function checkPlacement(prop: LayoutProp, others: LayoutProp[]): PlacementCheck {
  const entry = catalogEntry(prop.kind)
  if (!entry) return { ok: false, reason: 'Jenis properti tidak dikenal.' }
  const rect = propRect(prop)
  if (!rect) return { ok: false, reason: 'Jenis properti tidak dikenal.' }

  if (
    rect.minX < INTERIOR_BOUNDS.minX ||
    rect.maxX > INTERIOR_BOUNDS.maxX ||
    rect.minZ < INTERIOR_BOUNDS.minZ ||
    rect.maxZ > INTERIOR_BOUNDS.maxZ
  ) {
    return { ok: false, reason: 'Properti harus berada di dalam rumah.' }
  }

  const statics = COLLIDERS_BY_FLOOR[prop.floor] ?? []
  for (const solid of statics) {
    if (rectsOverlap(rect, solid, 0.05)) {
      return { ok: false, reason: 'Posisi menabrak furnitur atau dinding yang sudah ada.' }
    }
  }

  // Lubang tangga lantai 2 dan jalur tangga lantai 1 harus tetap kosong.
  if (prop.floor === 2 && rectsOverlap(rect, STAIR_OPENING, 0.05)) {
    return { ok: false, reason: 'Posisi menutup lubang tangga.' }
  }
  if (prop.floor === 1 && rectsOverlap(rect, STAIR_RUN, 0.05)) {
    return { ok: false, reason: 'Posisi menutup jalur tangga.' }
  }

  for (const gap of DOOR_GAPS) {
    if (gap.floor !== prop.floor) continue
    if (distancePointToRect(gap.x, gap.z, rect) < KEEP_CLEAR) {
      return { ok: false, reason: `Posisi terlalu dekat dengan ${gap.label}.` }
    }
  }

  for (const other of others) {
    if (other.id === prop.id) continue
    const otherRect = propRect(other)
    if (!otherRect || otherRect.floor !== prop.floor) continue
    // Karpet boleh berada di bawah furnitur lain; furnitur lain tidak
    // boleh menumpuk karpet dari atas? Karpet tetap dihitung sebagai
    // tapak biasa: tidak boleh ada dua properti menumpuk.
    if (rectsOverlap(rect, otherRect, 0.05)) {
      return { ok: false, reason: 'Posisi menabrak properti lain.' }
    }
  }

  return { ok: true }
}

/** Validasi seluruh tata letak: penempatan tiap properti ditambah uji
 *  jangkauan graf. Dipakai setelah import dan setelah tiap edit. */
export function validateLayout(props: LayoutProp[]): PlacementCheck {
  for (const prop of props) {
    const others = props.filter((p) => p.id !== prop.id)
    const check = checkPlacement(prop, others)
    if (!check.ok) return check
  }
  const unreachable = unreachableEssentials(props)
  if (unreachable.length > 0) {
    return {
      ok: false,
      reason: `Jalur ke ${unreachable.join(', ')} tertutup. Pindahkan properti yang menghalangi.`,
    }
  }
  return { ok: true }
}
