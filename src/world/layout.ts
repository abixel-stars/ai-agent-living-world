/** Denah rumah, bentuk tabrakan, dan graf waypoint. Satu sumber kebenaran
 *  yang dipakai renderer 3D dan mesin simulasi, jadi yang terlihat sama
 *  dengan yang dilalui karakter. Satuan meter. Lantai 1 di y=0, lantai 2
 *  di y=FLOOR_BASE_Y[2]. Rumah menghadap -z (ke jalan di depan). */

export interface Rect {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export interface Circle {
  cx: number
  cz: number
  r: number
}

export const HOUSE = {
  minX: -9,
  maxX: 9,
  minZ: -6,
  maxZ: 6,
  /** Tinggi plafon tiap lantai. */
  groundHeight: 3.2,
  floorHeight: 3.2,
  floors: 2,
}

/** Batas dalam dinding (muka dalam dinding luar). */
export const INTERIOR_BOUNDS: Rect = { minX: -8.55, maxX: 8.55, minZ: -5.55, maxZ: 5.55 }
export const SITE_BOUNDS: Rect = { minX: -22, maxX: 22, minZ: -19, maxZ: 19 }

/** Lubang tangga di pelat lantai 2: jalur anak tangga. */
export const STAIR_OPENING: Rect = { minX: -8.0, maxX: -6.6, minZ: -2.8, maxZ: 3.6 }
/** Balkon lantai 2, di luar dinding selatan. */
export const BALCONY_BOUNDS: Rect = { minX: -6.2, maxX: 1.0, minZ: 5.4, maxZ: 7.0 }

/** Tinggi permukaan jalan tiap lantai. Pelat lantai 2 tebal 0,36. */
export const FLOOR_BASE_Y: Record<number, number> = {
  1: 0,
  2: 3.56,
}

/** Nomor lantai untuk sebuah ketinggian. Ambang di tengah antara permukaan. */
export function floorOfY(y: number): number {
  if (y < 1.78) return 1
  return 2
}

/** Posisi meja kerja: 4 meja agent di ruang kerja bersama lantai 1, plus
 *  meja Owner di ruang kerja lantai 2 (OWNER_DESK, konstanta terpisah). */
export interface DeskSpot {
  id: string
  x: number
  z: number
  rotY: number
  floor: number
  y: number
  /** Waypoint yang dituju sebelum duduk. */
  link?: string
}

export const DESKS: DeskSpot[] = [
  { id: 'desk-1', x: 0.0, z: -4.3, rotY: 0, floor: 1, y: 0, link: 'kerja' },
  { id: 'desk-2', x: 2.4, z: -4.3, rotY: 0, floor: 1, y: 0, link: 'kerja' },
  { id: 'desk-3', x: 4.8, z: -4.3, rotY: 0, floor: 1, y: 0, link: 'kerja' },
  { id: 'desk-4', x: 7.2, z: -4.3, rotY: 0, floor: 1, y: 0, link: 'kerja' },
]

/** Kursi di sisi selatan meja, menghadap meja (menghadap -z). */
export function deskChair(desk: DeskSpot): { x: number; z: number; heading: number } {
  return { x: desk.x, z: desk.z + 1.35, heading: Math.PI }
}

export const OWNER_DESK = { x: 5.5, z: -4.3, w: 2.4, d: 1.2 }
export const OWNER_CHAIR = { x: 5.5, z: -2.95, heading: Math.PI }
export const DINING_TABLE = { x: 3.5, z: 3.2, w: 2.6, d: 1.4 }

function rect(cx: number, cz: number, w: number, d: number): Rect {
  return { minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 }
}

/** Segmen dinding dalam (tebal 0,15). Collider diturunkan dari segmen yang
 *  sama dengan yang dirender, jadi dinding yang terlihat selalu menghalangi. */
export interface WallSegment {
  x1: number
  z1: number
  x2: number
  z2: number
}

const wallRect = (s: WallSegment): Rect => ({
  minX: Math.min(s.x1, s.x2) - 0.075,
  maxX: Math.max(s.x1, s.x2) + 0.075,
  minZ: Math.min(s.z1, s.z2) - 0.075,
  maxZ: Math.max(s.z1, s.z2) + 0.075,
})

/** Dinding dalam lantai 1. Dinding A memisahkan ruang tamu dan ruang kerja
 *  (celah pintu z -0,4..0,8). Dinding B memisahkan zona utara dan dapur
 *  (celah pintu x 3,2..4,4). Blok kamar mandi menutup sisi barat dinding B. */
const PARTITION_FLOOR_1: WallSegment[] = [
  { x1: -1.2, z1: -5.4, x2: -1.2, z2: -0.4 },
  { x1: -1.2, z1: 0.8, x2: -1.2, z2: 1.2 },
  { x1: -4.4, z1: 1.2, x2: 3.2, z2: 1.2 },
  { x1: 4.4, z1: 1.2, x2: 8.4, z2: 1.2 },
]

/** Dinding dalam lantai 2. Dinding barat ruang kerja Owner (celah pintu
 *  z -2,4..-1,2). Dinding pemisah zona selatan (celah pintu x -4,4..-3,2
 *  ke ruang santai dan x 3,2..4,4 ke kamar tidur). */
const PARTITION_FLOOR_2: WallSegment[] = [
  { x1: -1, z1: -5.4, x2: -1, z2: -2.4 },
  { x1: -1, z1: -1.2, x2: -1, z2: 0.6 },
  { x1: -6.2, z1: 0.6, x2: -4.4, z2: 0.6 },
  { x1: -3.2, z1: 0.6, x2: 3.2, z2: 0.6 },
  { x1: 4.4, z1: 0.6, x2: 8.4, z2: 0.6 },
]

/** Segmen dinding dalam per lantai, untuk render. */
export const PARTITIONS_BY_FLOOR: Record<number, WallSegment[]> = {
  1: PARTITION_FLOOR_1,
  2: PARTITION_FLOOR_2,
}

/** Sisi anak tangga: pembatas tipis di kedua sisi jalur tangga lantai 1.
 *  Ujung selatan (z 0,6..3,6) dibiarkan terbuka sebagai mulut tangga. */
const STAIR_SIDES: Rect[] = [
  { minX: -8.4, maxX: -8.0, minZ: -3.6, maxZ: 0.6 },
  { minX: -6.6, maxX: -6.2, minZ: -3.6, maxZ: 0.6 },
]

/** Bentuk solid lantai 1: furnitur, dinding, blok kamar mandi. */
const GROUND_COLLIDERS: Rect[] = [
  ...DESKS.map((d) => rect(d.x, d.z, 2.0, 1.1)),
  rect(DINING_TABLE.x, DINING_TABLE.z, DINING_TABLE.w, DINING_TABLE.d),
  // Dapur: deretan meja dapur di dinding selatan dan kulkas.
  rect(3.5, 5.15, 7.0, 0.5),
  rect(7.9, 5.0, 0.9, 0.9),
  // Ruang tamu: sofa, meja kopi, konsol TV.
  rect(-2.8, -3.1, 2.4, 1.0),
  rect(-2.8, -4.15, 1.2, 0.6),
  rect(-2.8, -5.1, 2.2, 0.4),
  // Tanaman sudut.
  rect(-7.9, -4.9, 0.7, 0.7),
  rect(8.05, -0.3, 0.7, 0.7),
  // Blok kamar mandi lantai 1 (pintu dekoratif, tidak bisa dimasuki).
  { minX: -6.2, maxX: -4.4, minZ: 3.8, maxZ: 5.4 },
  ...PARTITION_FLOOR_1.map(wallRect),
  ...STAIR_SIDES,
]

/** Bentuk solid lantai 2: furnitur, dinding, blok kamar mandi, pagar balkon. */
const UPPER_COLLIDERS: Rect[] = [
  rect(OWNER_DESK.x, OWNER_DESK.z, 2.6, 1.3),
  // Kamar tidur: ranjang, lemari, nakas.
  rect(6.8, 3.2, 2.2, 3.0),
  rect(2.5, 1.1, 1.6, 0.6),
  rect(5.6, 1.1, 0.6, 0.6),
  // Ruang santai: sofa, meja kopi, konsol TV.
  rect(-5.6, 3.0, 1.0, 2.4),
  rect(-4.6, 3.0, 0.6, 1.2),
  rect(-1.5, 5.1, 2.2, 0.4),
  // Rak ruang kerja Owner dan tanaman.
  rect(2.0, -5.1, 1.6, 0.4),
  rect(-0.5, -4.9, 0.7, 0.7),
  // Blok kamar mandi lantai 2 (pintu dekoratif, tidak bisa dimasuki).
  { minX: -6.2, maxX: -4.0, minZ: 3.4, maxZ: 5.4 },
  // Pagar balkon: hanya tepi luar yang menghalangi.
  { minX: -6.2, maxX: 1.0, minZ: 6.95, maxZ: 7.05 },
  { minX: -6.25, maxX: -6.15, minZ: 5.4, maxZ: 7.0 },
  { minX: 0.95, maxX: 1.05, minZ: 5.4, maxZ: 7.0 },
  ...PARTITION_FLOOR_2.map(wallRect),
]

/** Semua bentuk solid per lantai. Lubang tangga ditangani khusus di
 *  collides(): di bawah permukaan lantai 2, lubang itu jalur tangga. */
export const COLLIDERS_BY_FLOOR: Record<number, Rect[]> = {
  1: GROUND_COLLIDERS,
  2: UPPER_COLLIDERS,
}

/** Lingkaran penghalang di halaman: pohon dan tiang teras. */
export const SITE_CIRCLES: Circle[] = [
  { cx: -14, cz: -9, r: 0.6 },
  { cx: 12, cz: -10, r: 0.6 },
  { cx: 17, cz: 4, r: 0.6 },
  { cx: -17, cz: 8, r: 0.6 },
  { cx: 8, cz: 12, r: 0.6 },
  { cx: -6.6, cz: -7.9, r: 0.15 },
  { cx: -2.4, cz: -7.9, r: 0.15 },
]

/** Penghalang halaman: pagar (dengan celah gerbang), mobil, bangku. */
export const SITE_COLLIDERS: Rect[] = [
  rect(-13.7, -13.5, 16.6, 0.3),
  rect(9.2, -13.5, 25.6, 0.3),
  rect(14.5, -6, 2.0, 4.6),
  rect(-12, -9.5, 1.8, 0.6),
]

export interface Waypoint {
  id: string
  x: number
  z: number
  y: number
  links: string[]
}

/** Graf waypoint rumah. Tangga adalah rantai node dari lantai 1 ke lantai 2
 *  dengan tinggi y yang naik bertahap; mesin simulasi menginterpolasi y
 *  di sepanjang tiap ruas, jadi karakter berjalan menaiki tangga, bukan
 *  berpindah. Setiap tautan bersifat dua arah. */
export const WAYPOINTS: Waypoint[] = [
  // Halaman depan: gerbang, jalan setapak, teras, pintu masuk.
  { id: 'gate', x: -4.5, z: -15, y: 0, links: ['pathMid'] },
  { id: 'pathMid', x: -4.5, z: -11.5, y: 0, links: ['gate', 'teras'] },
  { id: 'teras', x: -4.5, z: -7.3, y: 0, links: ['pathMid', 'entrance'] },
  { id: 'entrance', x: -4.5, z: -5.0, y: 0, links: ['teras', 'tamu'] },
  // Lantai 1: ruang tamu, ruang kerja, dapur, tangga.
  { id: 'tamu', x: -5.5, z: -1.5, y: 0, links: ['entrance', 'kerjaDoor', 'koridor', 'meet-tamu-nw', 'meet-tamu-c'] },
  // Lingkaran rapat ruang tamu: busur terbuka di utara meja kopi, di luar
  // jangkauan sofa dan konsol TV; simpul keempat adalah celah pintu
  // ruang kerja (jalur lewat celah pintu, bukan menembus dinding).
  { id: 'meet-tamu-nw', x: -4.6, z: -2.2, y: 0, links: ['tamu', 'meet-tamu-b'] },
  { id: 'meet-tamu-b', x: -3.2, z: -1.2, y: 0, links: ['meet-tamu-nw', 'meet-tamu-c'] },
  { id: 'meet-tamu-c', x: -1.9, z: -0.6, y: 0, links: ['meet-tamu-b', 'tamu'] },
  { id: 'kerjaDoor', x: -1.2, z: 0.2, y: 0, links: ['tamu', 'kerja'] },
  { id: 'kerja', x: 3.5, z: -2.0, y: 0, links: ['kerjaDoor', 'dapurDoor', 'desk-1-approach', 'desk-2-approach', 'desk-3-approach', 'desk-4-approach'] },
  { id: 'desk-1-approach', x: 0.0, z: -2.2, y: 0, links: ['kerja'] },
  { id: 'desk-2-approach', x: 2.4, z: -2.2, y: 0, links: ['kerja'] },
  { id: 'desk-3-approach', x: 4.8, z: -2.2, y: 0, links: ['kerja'] },
  { id: 'desk-4-approach', x: 7.2, z: -2.2, y: 0, links: ['kerja'] },
  { id: 'dapurDoor', x: 3.8, z: 1.2, y: 0, links: ['kerja', 'dapur'] },
  { id: 'dapur', x: 3.8, z: 2.0, y: 0, links: ['dapurDoor', 'koridor'] },
  { id: 'koridor', x: -5.9, z: 2.2, y: 0, links: ['dapur', 'tamu', 'stairSouth'] },
  // Tangga: kaki di selatan (z 3,9), puncak di utara (z -3,3).
  { id: 'stairSouth', x: -7.3, z: 5.0, y: 0, links: ['koridor', 'stairBase'] },
  { id: 'stairBase', x: -7.3, z: 3.9, y: 0, links: ['stairSouth', 'stair1'] },
  { id: 'stair1', x: -7.3, z: 2.1, y: 0.74, links: ['stairBase', 'stair2'] },
  { id: 'stair2', x: -7.3, z: 0.3, y: 1.63, links: ['stair1', 'stair3'] },
  { id: 'stair3', x: -7.3, z: -1.5, y: 2.52, links: ['stair2', 'stair4'] },
  { id: 'stair4', x: -7.3, z: -2.7, y: 3.12, links: ['stair3', 'stairTop'] },
  { id: 'stairTop', x: -7.3, z: -3.3, y: 3.56, links: ['stair4', 'landing'] },
  // Lantai 2: bordes, koridor, ruang kerja Owner, ruang santai, kamar, balkon.
  { id: 'landing', x: -7.3, z: -4.5, y: 3.56, links: ['stairTop', 'corrNW'] },
  { id: 'corrNW', x: -5.0, z: -4.5, y: 3.56, links: ['landing', 'corrN'] },
  { id: 'corrN', x: -5.0, z: -1.8, y: 3.56, links: ['corrNW', 'ownerDoor', 'corrC'] },
  { id: 'ownerDoor', x: -1.0, z: -1.8, y: 3.56, links: ['corrN', 'ownerRoom'] },
  { id: 'ownerRoom', x: 3.5, z: -2.5, y: 3.56, links: ['ownerDoor', 'ownerDesk-approach', 'bedDoor'] },
  { id: 'ownerDesk-approach', x: 5.5, z: -2.2, y: 3.56, links: ['ownerRoom'] },
  { id: 'corrC', x: -3.8, z: -1.0, y: 3.56, links: ['corrN', 'santaiDoor'] },
  { id: 'santaiDoor', x: -3.8, z: 0.6, y: 3.56, links: ['corrC', 'santai', 'meet-santai-n'] },
  { id: 'santai', x: -3.4, z: 3.0, y: 3.56, links: ['santaiDoor', 'bedroom', 'balkonDoor', 'meet-santai-e', 'meet-santai-se'] },
  // Lingkaran rapat ruang santai: di sekitar meja kopi, di luar jangkauan
  // sofa, blok kamar mandi, dan konsol TV. Simpul utara segaris dengan
  // celah pintu agar jalurnya tidak menyerempet ujung dinding.
  { id: 'meet-santai-n', x: -3.8, z: 1.9, y: 3.56, links: ['santaiDoor'] },
  { id: 'meet-santai-e', x: -1.9, z: 3.0, y: 3.56, links: ['santai'] },
  { id: 'meet-santai-se', x: -3.4, z: 4.6, y: 3.56, links: ['santai', 'balkonDoor'] },
  { id: 'bedDoor', x: 3.8, z: 0.6, y: 3.56, links: ['ownerRoom', 'bedCorr'] },
  { id: 'bedCorr', x: 3.8, z: 1.6, y: 3.56, links: ['bedDoor', 'bedroom'] },
  { id: 'bedroom', x: 5.0, z: 3.0, y: 3.56, links: ['bedCorr', 'santai'] },
  { id: 'balkonDoor', x: -3.3, z: 5.4, y: 3.56, links: ['santai', 'balkon', 'meet-santai-se'] },
  { id: 'balkon', x: -3.3, z: 6.2, y: 3.56, links: ['balkonDoor'] },
]

const WAYPOINT_MAP = new Map(WAYPOINTS.map((w) => [w.id, w]))

export function waypoint(id: string): Waypoint {
  const w = WAYPOINT_MAP.get(id)
  if (!w) throw new Error(`Unknown waypoint ${id}`)
  return w
}

/** Breadth-first path over the waypoint graph. Returns node ids including start and goal. */
export function findPath(fromId: string, toId: string): string[] {
  if (fromId === toId) return [fromId]
  const prev = new Map<string, string>()
  const queue: string[] = [fromId]
  const seen = new Set([fromId])
  while (queue.length > 0) {
    const cur = queue.shift() as string
    for (const next of waypoint(cur).links) {
      if (seen.has(next)) continue
      seen.add(next)
      prev.set(next, cur)
      if (next === toId) {
        const path = [toId]
        let node = toId
        while (node !== fromId) {
          node = prev.get(node) as string
          path.unshift(node)
        }
        return path
      }
      queue.push(next)
    }
  }
  return [fromId, toId]
}

export function nearestWaypoint(x: number, z: number, y: number): string {
  let best = WAYPOINTS[0]
  let bestDist = Number.POSITIVE_INFINITY
  for (const w of WAYPOINTS) {
    if (Math.abs(w.y - y) > 0.5) continue
    const d = (w.x - x) ** 2 + (w.z - z) ** 2
    if (d < bestDist) {
      bestDist = d
      best = w
    }
  }
  return best.id
}

function circleHits(circles: Circle[], x: number, z: number, radius: number): boolean {
  return circles.some((c) => {
    const dx = x - c.cx
    const dz = z - c.cz
    return dx * dx + dz * dz < (c.r + radius) * (c.r + radius)
  })
}

function rectHits(rects: Rect[], x: number, z: number, radius: number): boolean {
  return rects.some(
    (r) => x > r.minX - radius && x < r.maxX + radius && z > r.minZ - radius && z < r.maxZ + radius,
  )
}

/** Celah pintu depan di dinding utara lantai 1. */
const FRONT_DOOR_GAP = { minX: -5.4, maxX: -3.6 }

/** True when a character circle at (x, z, y) would overlap a solid shape. */
export function collides(x: number, z: number, y: number, radius: number): boolean {
  const floor = floorOfY(y)
  if (floor === 2) {
    // Lubang tangga: di bawah permukaan lantai 2, jalurnya bisa dilalui
    // (karakter sedang menaiki tangga). Di permukaan, lubang itu solid.
    if (
      x > STAIR_OPENING.minX &&
      x < STAIR_OPENING.maxX &&
      z > STAIR_OPENING.minZ &&
      z < STAIR_OPENING.maxZ
    ) {
      return y >= 3.3
    }
    // Balkon: hanya pagar tepinya yang menghalangi.
    if (
      x > BALCONY_BOUNDS.minX &&
      x < BALCONY_BOUNDS.maxX &&
      z > BALCONY_BOUNDS.minZ &&
      z < BALCONY_BOUNDS.maxZ
    ) {
      return rectHits(COLLIDERS_BY_FLOOR[2], x, z, radius)
    }
    const inside =
      x > INTERIOR_BOUNDS.minX &&
      x < INTERIOR_BOUNDS.maxX &&
      z > INTERIOR_BOUNDS.minZ &&
      z < INTERIOR_BOUNDS.maxZ
    if (inside) return rectHits(COLLIDERS_BY_FLOOR[2], x, z, radius)
    return true
  }
  // Lantai 1.
  const inside =
    x > INTERIOR_BOUNDS.minX &&
    x < INTERIOR_BOUNDS.maxX &&
    z > INTERIOR_BOUNDS.minZ &&
    z < INTERIOR_BOUNDS.maxZ
  if (inside) return rectHits(COLLIDERS_BY_FLOOR[1], x, z, radius)
  if (x < SITE_BOUNDS.minX || x > SITE_BOUNDS.maxX || z < SITE_BOUNDS.minZ || z > SITE_BOUNDS.maxZ) {
    return true
  }
  // Dinding luar: solid kecuali celah pintu depan di dinding utara.
  const inNorthBand = z > INTERIOR_BOUNDS.minZ - 0.45 && z < INTERIOR_BOUNDS.minZ + 0.15
  const inSouthBand = z > INTERIOR_BOUNDS.maxZ - 0.15 && z < INTERIOR_BOUNDS.maxZ + 0.45
  const inWestBand = x > INTERIOR_BOUNDS.minX - 0.45 && x < INTERIOR_BOUNDS.minX + 0.15
  const inEastBand = x > INTERIOR_BOUNDS.maxX - 0.15 && x < INTERIOR_BOUNDS.maxX + 0.45
  if (inNorthBand || inSouthBand || inWestBand || inEastBand) {
    const inDoorGap =
      inNorthBand && x > FRONT_DOOR_GAP.minX - 0.1 && x < FRONT_DOOR_GAP.maxX + 0.1
    if (!inDoorGap) return true
  }
  if (rectHits(SITE_COLLIDERS, x, z, radius) || circleHits(SITE_CIRCLES, x, z, radius)) return true
  return false
}

/** Daftar ruangan untuk panel Rumah. */
export interface RoomInfo {
  name: string
  detail: string
}

export const ROOMS: RoomInfo[] = [
  { name: 'Teras', detail: 'Lantai 1' },
  { name: 'Ruang tamu', detail: 'Lantai 1' },
  { name: 'Ruang kerja bersama', detail: 'Lantai 1' },
  { name: 'Dapur dan ruang makan', detail: 'Lantai 1' },
  { name: 'Kamar mandi', detail: 'Lantai 1' },
  { name: 'Tangga', detail: 'Lantai 1 ke 2' },
  { name: 'Ruang kerja Owner', detail: 'Lantai 2' },
  { name: 'Kamar tidur', detail: 'Lantai 2' },
  { name: 'Ruang santai', detail: 'Lantai 2' },
  { name: 'Balkon', detail: 'Lantai 2' },
  { name: 'Kamar mandi', detail: 'Lantai 2' },
]

/** Resolve a schedule location string to a waypoint id and a pose target. */
export function resolveLocation(
  location: string,
  deskId: string,
): { nodeId: string; pose: 'stand' | 'sitDesk' | 'sitOwner' | 'lounge' } {
  switch (location) {
    case 'desk':
      return { nodeId: `${deskId}-approach`, pose: 'sitDesk' }
    case 'ownerDesk':
      return { nodeId: 'ownerDesk-approach', pose: 'sitOwner' }
    case 'santai':
      return { nodeId: 'santai', pose: 'lounge' }
    case 'tamu':
      return { nodeId: 'tamu', pose: 'stand' }
    case 'dapur':
      return { nodeId: 'dapur', pose: 'stand' }
    case 'bedroom':
      return { nodeId: 'bedroom', pose: 'stand' }
    case 'balkon':
      return { nodeId: 'balkon', pose: 'stand' }
    case 'teras':
      return { nodeId: 'teras', pose: 'stand' }
    case 'entrance':
      return { nodeId: 'entrance', pose: 'stand' }
    case 'gate':
      return { nodeId: 'gate', pose: 'stand' }
    default:
      return { nodeId: 'tamu', pose: 'stand' }
  }
}

/** Node tempat agen berdiri saat rapat, per ruangan. Urutan dipakai
 *  bergiliran sesuai urutan undangan rapat. */
export const MEETING_NODES_BY_ROOM: Record<string, string[]> = {
  tamu: ['meet-tamu-nw', 'meet-tamu-b', 'meet-tamu-c', 'kerjaDoor'],
  santai: ['santai', 'meet-santai-n', 'meet-santai-e', 'meet-santai-se'],
}

/** Semua node rapat (dipakai orchestrator sebagai cadangan). */
export const MEETING_NODES: string[] = [
  ...MEETING_NODES_BY_ROOM.tamu,
  ...MEETING_NODES_BY_ROOM.santai,
]

/** Titik fokus kamera saat rapat berlangsung, per ruangan. */
export const MEETING_FOCUS: Record<string, [number, number, number]> = {
  tamu: [-3.0, 1.0, -1.9],
  santai: [-3.5, 4.6, 3.2],
}

/** Celah jalan yang tidak boleh diblokir edit tata letak: pintu depan,
 *  kaki dan ujung tangga, serta celah pintu antar-ruangan. */
export const DOOR_GAPS: Array<{
  id: string
  x: number
  z: number
  floor: 1 | 2
  label: string
}> = [
  { id: 'front-door', x: -4.5, z: -5.55, floor: 1, label: 'pintu depan' },
  { id: 'stair-foot', x: -7.3, z: 3.9, floor: 1, label: 'kaki tangga' },
  { id: 'stair-head', x: -7.3, z: -3.3, floor: 2, label: 'ujung tangga' },
  { id: 'kerja-door', x: -1.2, z: 0.2, floor: 1, label: 'pintu ruang kerja' },
  { id: 'dapur-door', x: 3.8, z: 1.2, floor: 1, label: 'pintu dapur' },
  { id: 'owner-door', x: -1.0, z: -1.8, floor: 2, label: 'pintu ruang kerja Owner' },
  { id: 'santai-door', x: -3.8, z: 0.6, floor: 2, label: 'pintu ruang santai' },
  { id: 'bed-door', x: 3.8, z: 0.6, floor: 2, label: 'pintu kamar tidur' },
  { id: 'balkon-door', x: -3.3, z: 5.4, floor: 2, label: 'pintu balkon' },
]

/** Jarak bebas minimum dari pusat celah ke tepi tapak furnitur. */
export const KEEP_CLEAR = 0.9

/** Zona jalur tangga lantai 1: furnitur tidak boleh diletakkan di sini
 *  karena karakter berjalan menaiki anak tangga. */
export const STAIR_RUN: Rect = { minX: -8.0, maxX: -6.6, minZ: -3.6, maxZ: 5.0 }
