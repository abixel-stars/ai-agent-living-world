import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import { useAppStore } from '../state/useAppStore'
import { useWorkStore } from '../backend/workStore'
import { FLOOR_BASE_Y, collides } from '../world/layout'
import { simEngine } from '../simulation/engine'
import { AgentLayer } from '../avatars/AgentLayer'
import { SimulationDriver } from '../simulation/SimulationDriver'
import { Yard } from '../world/Yard'
import { House } from '../world/House'
import { HouseInterior } from '../world/HouseInterior'
import { CustomProps } from '../world/CustomProps'
import { CameraRig } from '../world/CameraRig'
import { Lighting } from '../world/Lighting'
import { moveSelectedTo, placePropAt, snapCoord } from '../world/buildActions'

interface WorldCanvasProps {
  onCreated?: () => void
}

function GroundClickPlane(): React.ReactElement {
  const ownerMoveMode = useAppStore((s) => s.ownerMoveMode)

  const handleClick = (e: ThreeEvent<MouseEvent>): void => {
    // Mode bangun lebih dulu: klik lantai menempatkan atau memindahkan
    // properti, bukan menggerakkan Abi.
    const buildMode = useWorkStore.getState().buildMode
    if (buildMode.active) {
      e.stopPropagation()
      const floor = useAppStore.getState().floor as 1 | 2
      if (buildMode.moveMode && buildMode.selectedPropId) {
        const res = moveSelectedTo(e.point.x, e.point.z)
        if (!res.ok) {
          useAppStore.getState().pushTicker(res.reason ?? 'Properti tidak dapat dipindahkan.', 'info')
        }
      } else if (buildMode.catalogKind) {
        const res = placePropAt(buildMode.catalogKind, e.point.x, e.point.z, floor)
        if (!res.ok) {
          useAppStore.getState().pushTicker(res.reason ?? 'Properti tidak dapat diletakkan.', 'info')
        }
      }
      return
    }
    if (!ownerMoveMode) return
    e.stopPropagation()
    // The clicked floor is the floor currently shown: in the single-floor
    // view the upper floor renders grounded, but logically the click is
    // on that floor's height.
    const floor = useAppStore.getState().floor
    const y = FLOOR_BASE_Y[floor] ?? 0
    // Same body radius the engine uses: a blocked point is ignored by the
    // engine, so tell the user instead of staying silent.
    if (collides(e.point.x, e.point.z, y, 0.35)) {
      useAppStore.getState().pushTicker('Titik itu terhalang, pilih titik lain untuk Abi.', 'info')
      return
    }
    if (simEngine && typeof simEngine.setOwnerDestination === 'function') {
      simEngine.setOwnerDestination(e.point.x, e.point.z, y)
    }
  }

  const handlePointerMove = (e: ThreeEvent<PointerEvent>): void => {
    const buildMode = useWorkStore.getState().buildMode
    if (!buildMode.active || (!buildMode.catalogKind && !buildMode.moveMode)) return
    const floor = useAppStore.getState().floor as 1 | 2
    const ghost = {
      x: snapCoord(e.point.x),
      z: snapCoord(e.point.z),
      floor,
    }
    const current = buildMode.ghost
    if (current && current.x === ghost.x && current.z === ghost.z && current.floor === ghost.floor) {
      return
    }
    useWorkStore.getState().setBuildMode({ ghost })
  }

  const handlePointerOut = (): void => {
    if (useWorkStore.getState().buildMode.ghost) {
      useWorkStore.getState().setBuildMode({ ghost: null })
    }
  }

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0.01, 0]}
      onClick={handleClick}
      onPointerMove={handlePointerMove}
      onPointerOut={handlePointerOut}
    >
      <planeGeometry args={[90, 70]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  )
}

/** Pixel-ratio cap per quality setting. Low devices stay at 1; Auto caps
 *  at 1.75 so high-DPI phones do not render at 3x. */
const DPR_BY_QUALITY: Record<'Low' | 'Medium' | 'High' | 'Auto', [number, number]> = {
  Low: [1, 1],
  Medium: [1, 1.5],
  High: [1, 2],
  Auto: [1, 1.75],
}

export function WorldCanvas({ onCreated }: WorldCanvasProps): React.ReactElement {
  const closePanel = useAppStore((s) => s.closePanel)
  const renderQuality = useAppStore((s) => s.renderQuality)
  return (
    <Canvas
      shadows
      dpr={DPR_BY_QUALITY[renderQuality]}
      camera={{ position: [24, 17, -27], fov: 42, near: 0.5, far: 300 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={onCreated}
      onPointerMissed={() => closePanel()}
    >
      <color attach="background" args={['#EAF2F5']} />
      <fog attach="fog" args={['#EAF2F5', 90, 180]} />
      <Suspense fallback={null}>
        <Lighting />
        <CameraRig />
        <Yard />
        <House />
        <HouseInterior />
        <CustomProps />
        <AgentLayer />
        <SimulationDriver />
        <GroundClickPlane />
      </Suspense>
    </Canvas>
  )
}

export default WorldCanvas
