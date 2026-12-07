/**
 * Katalog furnitur/properti untuk mode bangun (Fase 6). Setiap jenis punya
 * tapak (lebar x dalam, meter), tinggi, dan bentuk render. Tapak dipakai
 * validasi penempatan; tinggi dipakai render agar properti berdiri di
 * lantai, tidak melayang.
 */

export type LayoutPropKind =
  | 'chair'
  | 'table'
  | 'sofa'
  | 'plant'
  | 'lamp'
  | 'shelf'
  | 'rug'
  | 'screen'

export interface CatalogEntry {
  kind: LayoutPropKind
  label: string
  /** Lebar tapak (sumbu x sebelum rotasi), meter. */
  w: number
  /** Dalam tapak (sumbu z sebelum rotasi), meter. */
  d: number
  /** Tinggi, meter. */
  h: number
  color: string
  shape: 'box' | 'cylinder' | 'table' | 'plant' | 'lamp' | 'shelf'
}

export const PROP_CATALOG: CatalogEntry[] = [
  { kind: 'chair', label: 'Kursi', w: 0.55, d: 0.55, h: 0.9, color: '#8a6b4f', shape: 'box' },
  { kind: 'table', label: 'Meja', w: 1.2, d: 0.7, h: 0.75, color: '#a9805a', shape: 'table' },
  { kind: 'sofa', label: 'Sofa', w: 1.8, d: 0.9, h: 0.85, color: '#7a8ba0', shape: 'box' },
  { kind: 'plant', label: 'Tanaman', w: 0.5, d: 0.5, h: 1.1, color: '#4f7a4a', shape: 'plant' },
  { kind: 'lamp', label: 'Lampu lantai', w: 0.4, d: 0.4, h: 1.7, color: '#e8c96a', shape: 'lamp' },
  { kind: 'shelf', label: 'Rak', w: 1.0, d: 0.35, h: 1.8, color: '#6e5138', shape: 'shelf' },
  { kind: 'rug', label: 'Karpet', w: 2.0, d: 1.4, h: 0.03, color: '#b0563e', shape: 'box' },
  { kind: 'screen', label: 'Layar', w: 1.1, d: 0.08, h: 0.7, color: '#2b2f36', shape: 'box' },
]

export function catalogEntry(kind: string): CatalogEntry | undefined {
  return PROP_CATALOG.find((e) => e.kind === kind)
}

/** Tapak axis-aligned setelah rotasi kelipatan 90 derajat. Rotasi bebas
 *  dibulatkan ke kelipatan 90 derajat saat penempatan, jadi tapak selalu
 *  sejajar sumbu. */
export function footprint(entry: CatalogEntry, rotY: number): { w: number; d: number } {
  const quarterTurns = Math.round(rotY / (Math.PI / 2)) % 2
  const swapped = Math.abs(quarterTurns) === 1
  return swapped ? { w: entry.d, d: entry.w } : { w: entry.w, d: entry.d }
}
