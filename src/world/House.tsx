import { useMemo } from 'react'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { getMaterial, materialFor, unitBox, unitCylinder } from './materials'
import { FLOOR_BASE_Y } from './layout'
import { useAppStore } from '../state/useAppStore'
import { useWorkStore } from '../backend/workStore'

type Vec3 = [number, number, number]

const WALL_T = 0.3
const WALL_X = 8.7
const WALL_Z = 5.7
const F1_TOP = 3.2
const F2_BASE = FLOOR_BASE_Y[2]
const F2_TOP = 6.76
const ROOF_RISE = 2.6
const ROOF_RUN = 7.0
const ROOF_SLOPE = Math.atan2(ROOF_RISE, ROOF_RUN)
const ROOF_LEN = Math.hypot(ROOF_RISE, ROOF_RUN)
const ROOF_MAT = materialFor('#B4552D')

function WallBox({
  position,
  scale,
}: {
  position: Vec3
  scale: Vec3
}): React.ReactElement {
  return (
    <mesh geometry={unitBox} material={getMaterial('creamWall')} position={position} scale={scale} castShadow receiveShadow />
  )
}

/** One window: wood frame spanning the wall, glass proud of both faces,
 *  muntin bars, and a sill. Reads as a window from inside and outside. */
function WindowUnit({
  position,
  width,
  height,
  rotationY = 0,
}: {
  position: Vec3
  width: number
  height: number
  rotationY?: number
}): React.ReactElement {
  const wood = getMaterial('wood')
  const glass = getMaterial('glass')
  const fw = width + 0.16
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={unitBox} material={wood} position={[0, height / 2 + 0.08, 0]} scale={[fw, 0.16, 0.42]} />
      <mesh geometry={unitBox} material={wood} position={[0, -0.08, 0]} scale={[fw, 0.16, 0.42]} />
      <mesh geometry={unitBox} material={wood} position={[-width / 2 - 0.08, height / 2, 0]} scale={[0.16, height, 0.42]} />
      <mesh geometry={unitBox} material={wood} position={[width / 2 + 0.08, height / 2, 0]} scale={[0.16, height, 0.42]} />
      <mesh geometry={unitBox} material={glass} position={[0, height / 2, -0.19]} scale={[width, height, 0.04]} />
      <mesh geometry={unitBox} material={glass} position={[0, height / 2, 0.19]} scale={[width, height, 0.04]} />
      <mesh geometry={unitBox} material={wood} position={[0, height / 2, 0]} scale={[0.07, height, 0.4]} />
      <mesh geometry={unitBox} material={wood} position={[0, height / 2, 0]} scale={[width, 0.07, 0.4]} />
      <mesh geometry={unitBox} material={wood} position={[0, -0.18, 0.06]} scale={[fw + 0.12, 0.1, 0.5]} />
    </group>
  )
}

function FrontDoor(): React.ReactElement {
  const wood = getMaterial('wooddeep')
  return (
    <group>
      <mesh geometry={unitBox} material={wood} position={[-5.4, 1.1, -WALL_Z]} scale={[0.14, 2.2, 0.4]} />
      <mesh geometry={unitBox} material={wood} position={[-3.6, 1.1, -WALL_Z]} scale={[0.14, 2.2, 0.4]} />
      <mesh geometry={unitBox} material={wood} position={[-4.5, 2.26, -WALL_Z]} scale={[1.94, 0.14, 0.4]} />
      {/* Leaf swung open into the hall, clear of the entrance walk. */}
      <group position={[-5.4, 0, -WALL_Z]} rotation={[0, -1.85, 0]}>
        <mesh geometry={unitBox} material={getMaterial('wood')} position={[0.85, 1.05, 0]} scale={[1.7, 2.1, 0.06]} castShadow />
        <mesh geometry={unitBox} material={getMaterial('tang')} position={[0.85, 1.05, 0.05]} scale={[1.2, 0.5, 0.02]} />
        <mesh geometry={unitCylinder} material={getMaterial('darkMetal')} position={[1.55, 1.05, 0.08]} scale={[0.04, 0.04, 0.1]} rotation={[Math.PI / 2, 0, 0]} />
      </group>
    </group>
  )
}

/** Gable triangle closing the roof at one end. Shape plane (x = world -z,
 *  y = world y), extruded 0.24 along +x after the rotation. */
function useGableGeometry(): THREE.ExtrudeGeometry {
  return useMemo(() => {
    const shape = new THREE.Shape()
    shape.moveTo(-ROOF_RUN, F2_TOP)
    shape.lineTo(ROOF_RUN, F2_TOP)
    shape.lineTo(0, F2_TOP + ROOF_RISE)
    shape.closePath()
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: false })
    geo.rotateY(Math.PI / 2)
    return geo
  }, [])
}

function Roof(): React.ReactElement {
  const gable = useGableGeometry()
  return (
    <group>
      <mesh geometry={unitBox} material={ROOF_MAT} position={[0, F2_TOP + ROOF_RISE / 2, ROOF_RUN / 2]} rotation={[ROOF_SLOPE, 0, 0]} scale={[19.4, 0.18, ROOF_LEN]} castShadow />
      <mesh geometry={unitBox} material={ROOF_MAT} position={[0, F2_TOP + ROOF_RISE / 2, -ROOF_RUN / 2]} rotation={[-ROOF_SLOPE, 0, 0]} scale={[19.4, 0.18, ROOF_LEN]} castShadow />
      <mesh geometry={gable} material={getMaterial('creamWall')} position={[WALL_X - 0.09, 0, 0]} castShadow />
      <mesh geometry={gable} material={getMaterial('creamWall')} position={[-WALL_X - 0.15, 0, 0]} castShadow />
      <mesh geometry={unitBox} material={materialFor('#8A3B1E')} position={[0, F2_TOP + ROOF_RISE + 0.04, 0]} scale={[19.6, 0.14, 0.3]} />
      <mesh geometry={unitBox} material={getMaterial('stone')} position={[6.0, 9.0, -2.5]} scale={[0.7, 1.6, 0.7]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('stone')} position={[6.0, 9.86, -2.5]} scale={[0.9, 0.14, 0.9]} />
    </group>
  )
}

/** Porch: step slab, two columns, flat porch roof. */
function Teras(): React.ReactElement {
  return (
    <group>
      <mesh geometry={unitBox} material={getMaterial('stone')} position={[-4.5, -0.03, -7.02]} scale={[4.8, 0.1, 2.36]} receiveShadow />
      {[-6.6, -2.4].map((x) => (
        <mesh key={x} geometry={unitCylinder} material={getMaterial('creamWall')} position={[x, 1.6, -7.9]} scale={[0.15, 3.2, 0.15]} castShadow />
      ))}
      <mesh geometry={unitBox} material={ROOF_MAT} position={[-4.5, 3.28, -7.05]} scale={[5.2, 0.16, 2.7]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[-4.5, 3.18, -7.05]} scale={[5.2, 0.06, 2.7]} />
    </group>
  )
}

/** Straight stair flight: 12 solid steps rising south to north, a sloped
 *  handrail on the east side, and stringer boards on both sides. The top
 *  step lands flush with the upper floor slab. */
function StairFlight(): React.ReactElement {
  const steps: React.ReactElement[] = []
  for (let i = 0; i < 12; i += 1) {
    const topY = ((i + 1) * F2_BASE) / 12
    steps.push(
      <mesh
        key={i}
        geometry={unitBox}
        material={getMaterial('wood')}
        position={[-7.3, topY / 2, 3.3 - i * 0.6]}
        scale={[1.4, topY, 0.6]}
        castShadow
        receiveShadow
      />,
    )
  }
  const railLen = Math.hypot(7.2, F2_BASE)
  const railAngle = Math.atan2(F2_BASE, 7.2)
  return (
    <group>
      {steps}
      {[-8.2, -6.4].map((x) => (
        <mesh
          key={x}
          geometry={unitBox}
          material={getMaterial('wooddeep')}
          position={[x, 1.43, 0]}
          rotation={[-railAngle, 0, 0]}
          scale={[0.3, 0.5, 8.03]}
        />
      ))}
      <mesh
        geometry={unitBox}
        material={getMaterial('darkMetal')}
        position={[-6.55, 2.68, 0]}
        rotation={[-railAngle, 0, 0]}
        scale={[0.08, 0.08, railLen]}
      />
      {[-3.0, -1.0, 1.0, 3.0].map((z) => {
        const y = ((3.6 - z) / 7.2) * F2_BASE
        return (
          <mesh
            key={z}
            geometry={unitBox}
            material={getMaterial('darkMetal')}
            position={[-6.55, y + 0.45, z]}
            scale={[0.07, 0.9, 0.07]}
          />
        )
      })}
    </group>
  )
}

/** Upper-floor slab with the stair opening cut out, plus the balkon slab. */
function UpperSlab(): React.ReactElement {
  const mat = getMaterial('creamWall')
  return (
    <group>
      <mesh geometry={unitBox} material={mat} position={[-8.425, 3.38, 0]} scale={[0.85, 0.36, 11.7]} castShadow />
      <mesh geometry={unitBox} material={mat} position={[1.125, 3.38, 0]} scale={[15.45, 0.36, 11.7]} castShadow />
      <mesh geometry={unitBox} material={mat} position={[-7.3, 3.38, -4.725]} scale={[1.4, 0.36, 2.25]} castShadow />
      <mesh geometry={unitBox} material={mat} position={[-7.3, 3.38, -2.9]} scale={[1.4, 0.36, 0.2]} />
      {/* Balkon slab, south of the front wall. */}
      <mesh geometry={unitBox} material={mat} position={[-2.6, 3.38, 6.2]} scale={[7.2, 0.36, 1.6]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('stone')} position={[-2.6, 3.56, 6.2]} scale={[7.2, 0.04, 1.6]} receiveShadow />
      {/* Balkon railing: posts and two rails on three open sides. */}
      {[-6.2, -4.4, -2.6, -0.8, 1.0].map((x) => (
        <mesh key={`s${x}`} geometry={unitBox} material={getMaterial('darkMetal')} position={[x, 4.01, 7.0]} scale={[0.07, 0.9, 0.07]} />
      ))}
      {[-6.2, 1.0].map((x) =>
        [5.9, 6.45].map((z) => (
          <mesh key={`${x}${z}`} geometry={unitBox} material={getMaterial('darkMetal')} position={[x, 4.01, z]} scale={[0.07, 0.9, 0.07]} />
        )),
      )}
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[-2.6, 4.46, 7.0]} scale={[7.2, 0.07, 0.07]} />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[-2.6, 4.01, 7.0]} scale={[7.2, 0.06, 0.06]} />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[-6.2, 4.46, 6.2]} scale={[0.07, 0.07, 1.6]} />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[1.0, 4.46, 6.2]} scale={[0.07, 0.07, 1.6]} />
    </group>
  )
}

function Floor1Walls(): React.ReactElement {
  return (
    <group>
      <WallBox position={[-7.125, F1_TOP / 2, -WALL_Z]} scale={[3.45, F1_TOP, WALL_T]} />
      <WallBox position={[2.625, F1_TOP / 2, -WALL_Z]} scale={[12.45, F1_TOP, WALL_T]} />
      <WallBox position={[-4.5, 2.7, -WALL_Z]} scale={[1.8, 1.0, WALL_T]} />
      <WallBox position={[0, F1_TOP / 2, WALL_Z]} scale={[17.7, F1_TOP, WALL_T]} />
      <WallBox position={[-WALL_X, F1_TOP / 2, 0]} scale={[WALL_T, F1_TOP, 11.7]} />
      <WallBox position={[WALL_X, F1_TOP / 2, 0]} scale={[WALL_T, F1_TOP, 11.7]} />
      <FrontDoor />
      <WindowUnit position={[-7.0, 1.0, -WALL_Z]} width={1.2} height={1.2} />
      <WindowUnit position={[-1.5, 0.9, -WALL_Z]} width={1.4} height={1.3} />
      <WindowUnit position={[3.0, 0.9, -WALL_Z]} width={1.4} height={1.3} />
      <WindowUnit position={[6.0, 0.9, -WALL_Z]} width={1.4} height={1.3} />
      <WindowUnit position={[1.0, 0.9, WALL_Z]} width={1.4} height={1.3} rotationY={Math.PI} />
      <WindowUnit position={[5.5, 1.1, WALL_Z]} width={1.6} height={1.2} rotationY={Math.PI} />
      <WindowUnit position={[-7.5, 1.6, WALL_Z]} width={1.2} height={0.8} rotationY={Math.PI} />
      <WindowUnit position={[-WALL_X, 1.0, -4.0]} width={1.2} height={1.2} rotationY={Math.PI / 2} />
      <WindowUnit position={[-WALL_X, 0.9, 0.0]} width={1.4} height={1.3} rotationY={Math.PI / 2} />
      <WindowUnit position={[WALL_X, 0.9, -2.0]} width={1.4} height={1.3} rotationY={-Math.PI / 2} />
      <WindowUnit position={[WALL_X, 0.9, 3.0]} width={1.4} height={1.3} rotationY={-Math.PI / 2} />
    </group>
  )
}

function Floor2Walls(): React.ReactElement {
  const y = F2_BASE + F1_TOP / 2
  return (
    <group>
      <WallBox position={[-7.525, y, -WALL_Z]} scale={[2.65, F1_TOP, WALL_T]} />
      <WallBox position={[4.925, y, -WALL_Z]} scale={[7.85, F1_TOP, WALL_T]} />
      <WallBox position={[-2.6, F2_BASE + 3.02, -WALL_Z]} scale={[7.2, 0.36, WALL_T]} />
      <WallBox position={[0, y, WALL_Z]} scale={[17.7, F1_TOP, WALL_T]} />
      <WallBox position={[-WALL_X, y, 0]} scale={[WALL_T, F1_TOP, 11.7]} />
      <WallBox position={[WALL_X, y, 0]} scale={[WALL_T, F1_TOP, 11.7]} />
      <WindowUnit position={[3.0, F2_BASE + 0.9, -WALL_Z]} width={1.4} height={1.3} />
      <WindowUnit position={[6.5, F2_BASE + 0.9, -WALL_Z]} width={1.4} height={1.3} />
      <WindowUnit position={[-7.5, F2_BASE + 0.9, -WALL_Z]} width={1.2} height={1.2} />
      <WindowUnit position={[-4.0, F2_BASE + 0.9, WALL_Z]} width={1.4} height={1.3} rotationY={Math.PI} />
      <WindowUnit position={[2.0, F2_BASE + 0.9, WALL_Z]} width={1.4} height={1.3} rotationY={Math.PI} />
      <WindowUnit position={[6.0, F2_BASE + 0.9, WALL_Z]} width={1.4} height={1.3} rotationY={Math.PI} />
      <WindowUnit position={[-WALL_X, F2_BASE + 0.9, 0.0]} width={1.4} height={1.3} rotationY={Math.PI / 2} />
      <WindowUnit position={[-WALL_X, F2_BASE + 0.9, -4.0]} width={1.2} height={1.2} rotationY={Math.PI / 2} />
      <WindowUnit position={[WALL_X, F2_BASE + 0.9, -3.0]} width={1.4} height={1.3} rotationY={-Math.PI / 2} />
      <WindowUnit position={[WALL_X, F2_BASE + 0.9, 3.0]} width={1.4} height={1.3} rotationY={-Math.PI / 2} />
    </group>
  )
}

/** Whole house at true heights: foundation, both wall stories, stair
 *  flight, porch, and the pitched roof (unless hidden for the dollhouse
 *  view). */
function WholeHouse(): React.ReactElement {
  const roofHidden = useAppStore((s) => s.roofHidden)
  return (
    <group>
      <mesh geometry={unitBox} material={getMaterial('stone')} position={[0, -0.1, 0]} scale={[18.4, 0.2, 12.4]} receiveShadow />
      <Floor1Walls />
      <UpperSlab />
      <Floor2Walls />
      <Teras />
      <StairFlight />
      {!roofHidden && <Roof />}
    </group>
  )
}

/** Single-floor view: only the upper story, translated to ground level,
 *  with no roof above it. The stair opening reads through the slab edge. */
function UpperShellGrounded(): React.ReactElement {
  return (
    <group position={[0, -F2_BASE, 0]}>
      <UpperSlab />
      <Floor2Walls />
    </group>
  )
}

export function House(): React.ReactElement {
  const floor = useAppStore((s) => s.floor)
  const ownerMoveMode = useAppStore((s) => s.ownerMoveMode)
  const buildModeActive = useWorkStore((s) => s.buildMode.active)
  const select = useAppStore((s) => s.select)

  const handleClick = (e: ThreeEvent<MouseEvent>): void => {
    // In owner-move and build modes the click belongs to the ground
    // plane, so the shell must not swallow it by selecting the building.
    if (ownerMoveMode || buildModeActive) return
    e.stopPropagation()
    select({ kind: 'building', id: 'house' })
  }

  return (
    <group onClick={handleClick}>
      {floor === 1 ? <WholeHouse /> : <UpperShellGrounded />}
    </group>
  )
}

export default House
