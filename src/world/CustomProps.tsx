/**
 * Render properti mode bangun (Fase 6) di dalam rumah: berdiri di lantai
 * (y dasar mengikuti lantai yang ditampilkan), sadar tabrakan lewat
 * validasi penempatan, dan pratinjau hantu saat menempatkan.
 */
import { useMemo } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import { FLOOR_BASE_Y } from './layout'
import { catalogEntry, footprint, type CatalogEntry, type LayoutPropKind } from './catalog'
import { checkPlacement } from './buildValidation'
import { useAppStore } from '../state/useAppStore'
import { useWorkStore, type GhostPosition } from '../backend/workStore'
import type { LayoutProp } from '../backend/protocol'

function PropShape({ entry, ghost }: { entry: CatalogEntry; ghost: boolean }): React.ReactElement {
  const opacity = ghost ? 0.55 : 1
  const { w, d, h } = entry
  const mat = (color: string, extra?: { emissive?: string; emissiveIntensity?: number }) => (
    <meshStandardMaterial
      color={color}
      transparent={ghost}
      opacity={opacity}
      emissive={extra?.emissive ?? '#000000'}
      emissiveIntensity={extra?.emissiveIntensity ?? 0}
    />
  )
  if (entry.shape === 'cylinder') {
    return (
      <mesh position={[0, h / 2, 0]} castShadow={!ghost}>
        <cylinderGeometry args={[w / 2, w / 2, h, 24]} />
        {mat(entry.color)}
      </mesh>
    )
  }
  if (entry.shape === 'table') {
    const legH = h - 0.06
    return (
      <group>
        <mesh position={[0, h - 0.03, 0]} castShadow={!ghost}>
          <boxGeometry args={[w, 0.06, d]} />
          {mat(entry.color)}
        </mesh>
        {[
          [-1, -1],
          [-1, 1],
          [1, -1],
          [1, 1],
        ].map(([sx, sz]) => (
          <mesh
            key={`${sx}${sz}`}
            position={[(sx * (w / 2 - 0.08)), legH / 2, sz * (d / 2 - 0.08)]}
            castShadow={!ghost}
          >
            <boxGeometry args={[0.07, legH, 0.07]} />
            {mat('#5a4632')}
          </mesh>
        ))}
      </group>
    )
  }
  if (entry.shape === 'plant') {
    return (
      <group>
        <mesh position={[0, 0.18, 0]} castShadow={!ghost}>
          <cylinderGeometry args={[0.19, 0.14, 0.36, 20]} />
          {mat('#9a6b4f')}
        </mesh>
        <mesh position={[0, h - 0.28, 0]} castShadow={!ghost}>
          <sphereGeometry args={[0.32, 20, 16]} />
          {mat(entry.color)}
        </mesh>
        <mesh position={[0.16, h - 0.1, 0.08]} castShadow={!ghost}>
          <sphereGeometry args={[0.2, 16, 12]} />
          {mat('#5d8a52')}
        </mesh>
      </group>
    )
  }
  if (entry.shape === 'lamp') {
    return (
      <group>
        <mesh position={[0, 0.02, 0]} castShadow={!ghost}>
          <cylinderGeometry args={[0.17, 0.19, 0.04, 20]} />
          {mat('#3a3f46')}
        </mesh>
        <mesh position={[0, h / 2, 0]} castShadow={!ghost}>
          <cylinderGeometry args={[0.03, 0.03, h - 0.34, 12]} />
          {mat('#3a3f46')}
        </mesh>
        <mesh position={[0, h - 0.17, 0]} castShadow={!ghost}>
          <cylinderGeometry args={[0.16, 0.24, 0.34, 20]} />
          {mat('#f5e6b0', { emissive: '#ffe9a8', emissiveIntensity: ghost ? 0 : 0.55 })}
        </mesh>
      </group>
    )
  }
  if (entry.shape === 'shelf') {
    return (
      <group>
        <mesh position={[0, h / 2, -d / 2 + 0.03]} castShadow={!ghost}>
          <boxGeometry args={[w, h, 0.06]} />
          {mat(entry.color)}
        </mesh>
        {[0.35, 0.9, 1.45].map((y) => (
          <mesh key={y} position={[0, Math.min(y, h - 0.1), 0]} castShadow={!ghost}>
            <boxGeometry args={[w - 0.08, 0.04, d - 0.06]} />
            {mat('#8a6b4f')}
          </mesh>
        ))}
      </group>
    )
  }
  // box (kursi, sofa, karpet, layar): satu balok, karpet tanpa bayangan.
  return (
    <mesh position={[0, h / 2, 0]} castShadow={!ghost && entry.kind !== 'rug'}>
      <boxGeometry args={[w, h, d]} />
      {mat(entry.color)}
    </mesh>
  )
}

interface PropMeshProps {
  prop: LayoutProp
  yBase: number
  selected: boolean
  selectable: boolean
  ghost: boolean
  valid: boolean
}

function PropMesh({ prop, yBase, selected, selectable, ghost, valid }: PropMeshProps): React.ReactElement | null {
  const entry = catalogEntry(prop.kind)
  if (!entry) return null
  const fp = footprint(entry, prop.rotY)
  const ringRadius = Math.hypot(fp.w, fp.d) / 2 + 0.08
  const ringColor = ghost ? (valid ? '#3e9b4f' : '#c0392b') : '#e07856'

  const handleClick = (e: ThreeEvent<MouseEvent>): void => {
    if (!selectable || ghost) return
    e.stopPropagation()
    useWorkStore.getState().setBuildMode({ selectedPropId: prop.id, moveMode: false })
  }

  return (
    <group position={[prop.x, yBase, prop.z]} rotation={[0, prop.rotY, 0]} onClick={handleClick}>
      <PropShape entry={entry} ghost={ghost} />
      {(selected || ghost) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <ringGeometry args={[ringRadius, ringRadius + 0.07, 40]} />
          <meshBasicMaterial color={ringColor} transparent opacity={0.9} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
}

function GhostPreview({ ghost, kind }: { ghost: GhostPosition; kind: LayoutPropKind }): React.ReactElement | null {
  const layoutProps = useWorkStore((s) => s.layoutProps)
  const valid = useMemo(() => {
    const temp: LayoutProp = {
      id: '__ghost__',
      kind,
      x: ghost.x,
      z: ghost.z,
      rotY: 0,
      floor: ghost.floor,
    }
    return checkPlacement(temp, layoutProps).ok
  }, [ghost.x, ghost.z, ghost.floor, kind, layoutProps])
  return (
    <PropMesh
      prop={{ id: '__ghost__', kind, x: ghost.x, z: ghost.z, rotY: 0, floor: ghost.floor }}
      yBase={0}
      selected={false}
      selectable={false}
      ghost
      valid={valid}
    />
  )
}

export function CustomProps(): React.ReactElement {
  const floor = useAppStore((s) => s.floor)
  const layoutProps = useWorkStore((s) => s.layoutProps)
  const buildMode = useWorkStore((s) => s.buildMode)
  // Tampilan lantai 2 saja hanya menampilkan properti lantai 2 (grounded).
  // Tampilan lantai 1 menampilkan kedua lantai, lantai 2 di ketinggiannya.
  const visible = layoutProps.filter((p) => floor === 1 || p.floor === 2)
  return (
    <group>
      {visible.map((prop) => (
        <PropMesh
          key={prop.id}
          prop={prop}
          yBase={prop.floor === 2 && floor === 1 ? FLOOR_BASE_Y[2] : 0}
          selected={buildMode.active && buildMode.selectedPropId === prop.id}
          selectable={buildMode.active}
          ghost={false}
          valid
        />
      ))}
      {buildMode.active && buildMode.ghost && buildMode.catalogKind && (
        <GhostPreview ghost={buildMode.ghost} kind={buildMode.catalogKind} />
      )}
    </group>
  )
}

export default CustomProps
