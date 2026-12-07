import { useMemo } from 'react'
import * as THREE from 'three'
import { getMaterial, materialFor, unitBox, unitCylinder, unitSphere } from './materials'

/** Shared furniture pieces for the house interiors. Same procedural
 *  geometry style and palette throughout. All pieces sit at local
 *  y = 0; the parent floor group carries the floor base height. */

type Vec3 = [number, number, number]

export function ChairUnit({ position, heading }: { position: Vec3; heading: number }): React.ReactElement {
  return (
    <group position={position} rotation={[0, heading, 0]}>
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[0, 0.28, 0]} scale={[0.1, 0.28, 0.1]} />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[0, 0.46, 0]} scale={[0.5, 0.07, 0.48]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[0, 0.78, 0.24]} scale={[0.5, 0.55, 0.07]} castShadow />
      <mesh geometry={unitCylinder} material={getMaterial('darkMetal')} position={[0, 0.06, 0]} scale={[0.26, 0.05, 0.26]} />
    </group>
  )
}

export function PlanterUnit({ position }: { position: Vec3 }): React.ReactElement {
  return (
    <group position={position}>
      <mesh geometry={unitCylinder} material={materialFor('#C4574E')} position={[0, 0.3, 0]} scale={[0.42, 0.6, 0.42]} castShadow />
      <mesh geometry={unitSphere} material={getMaterial('leaf')} position={[0, 0.95, 0]} scale={[0.5, 0.55, 0.5]} castShadow />
      <mesh geometry={unitSphere} material={getMaterial('leafsoft')} position={[0.25, 1.2, 0.1]} scale={[0.32, 0.32, 0.32]} />
    </group>
  )
}

export function PendantUnit({ position }: { position: Vec3 }): React.ReactElement {
  return (
    <group position={position}>
      <mesh geometry={unitCylinder} material={getMaterial('darkMetal')} position={[0, 0.45, 0]} scale={[0.03, 0.9, 0.03]} />
      <mesh geometry={unitSphere} material={materialFor('#FFE8B0')} position={[0, -0.05, 0]} scale={[0.2, 0.2, 0.2]} />
    </group>
  )
}

/** Flush ceiling light for rooms whose clear height is too low for a
 *  pendant cord. */
export function CeilingLightUnit({ position }: { position: Vec3 }): React.ReactElement {
  return (
    <group position={position}>
      <mesh geometry={unitCylinder} material={getMaterial('darkMetal')} position={[0, 0.05, 0]} scale={[0.03, 0.1, 0.03]} />
      <mesh geometry={unitSphere} material={materialFor('#FFE8B0')} position={[0, -0.12, 0]} scale={[0.2, 0.14, 0.2]} />
    </group>
  )
}

export function GlassPartitionUnit({
  position,
  size,
  rotationY,
}: {
  position: Vec3
  size: Vec3
  rotationY: number
}): React.ReactElement {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={unitBox} material={getMaterial('glass')} position={[0, 1.45, 0]} scale={[size[0], 2.7, 0.08]} />
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[0, 0.08, 0]} scale={[size[0], 0.16, 0.12]} />
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[0, 2.82, 0]} scale={[size[0], 0.12, 0.12]} />
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[-size[0] / 2, 1.45, 0]} scale={[0.1, 2.9, 0.12]} />
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[size[0] / 2, 1.45, 0]} scale={[0.1, 2.9, 0.12]} />
    </group>
  )
}

/** Work desk with monitor, keyboard and chair. */
export function DeskUnit({ x, z }: { x: number; z: number }): React.ReactElement {
  return (
    <group>
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[x, 0.76, z]} scale={[1.8, 0.08, 1.0]} castShadow receiveShadow />
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[x - 0.82, 0.38, z]} scale={[0.08, 0.76, 0.9]} />
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[x + 0.82, 0.38, z]} scale={[0.08, 0.76, 0.9]} />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[x, 1.02, z - 0.32]} scale={[0.7, 0.45, 0.05]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('emissiveScreen')} position={[x, 1.02, z - 0.28]} scale={[0.62, 0.37, 0.02]} />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[x, 0.82, z - 0.32]} scale={[0.08, 0.06, 0.2]} />
      <mesh geometry={unitBox} material={getMaterial('white')} position={[x, 0.82, z + 0.1]} scale={[0.5, 0.03, 0.18]} />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[x + 0.6, 0.92, z + 0.25]} scale={[0.06, 0.22, 0.14]} />
      <mesh geometry={unitSphere} material={materialFor('#FFE8B0')} position={[x + 0.6, 1.04, z + 0.25]} scale={[0.08, 0.08, 0.08]} />
      <ChairUnit position={[x, 0, z + 1.35]} heading={Math.PI} />
    </group>
  )
}

/** Bookshelf against a wall: frame, three shelves, rows of books. */
export function ShelfUnit({
  position,
  width,
  rotationY = 0,
}: {
  position: Vec3
  width: number
  rotationY?: number
}): React.ReactElement {
  const bookColors = ['#C4574E', '#4E7FA6', '#E8823F', '#4E7A51', '#C99A2E', '#8FB4D4']
  const books: React.ReactElement[] = []
  for (let shelf = 0; shelf < 3; shelf += 1) {
    for (let i = 0; i < 6; i += 1) {
      const bx = -width / 2 + 0.25 + i * ((width - 0.5) / 6)
      books.push(
        <mesh
          key={`${shelf}-${i}`}
          geometry={unitBox}
          material={materialFor(bookColors[(shelf * 6 + i) % bookColors.length])}
          position={[bx, 0.42 + shelf * 0.55, 0.1]}
          scale={[0.16, 0.42, 0.24]}
        />,
      )
    }
  }
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[0, 0.95, 0]} scale={[width, 1.9, 0.32]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[0, 0.95, 0.18]} scale={[width - 0.16, 1.74, 0.04]} />
      {books}
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[0, 0.55, 0.2]} scale={[width - 0.16, 0.05, 0.3]} />
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[0, 1.1, 0.2]} scale={[width - 0.16, 0.05, 0.3]} />
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[0, 1.65, 0.2]} scale={[width - 0.16, 0.05, 0.3]} />
    </group>
  )
}

/** Wall-mounted whiteboard with frame and marker tray. */
export function WhiteboardUnit({
  position,
  width,
  rotationY = 0,
}: {
  position: Vec3
  width: number
  rotationY?: number
}): React.ReactElement {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={unitBox} material={getMaterial('white')} position={[0, 1.5, 0]} scale={[width, 1.2, 0.06]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[0, 1.5, -0.04]} scale={[width + 0.12, 1.32, 0.04]} />
      <mesh geometry={unitBox} material={materialFor('#4E7FA6')} position={[-width / 4, 1.5, 0.05]} scale={[width / 2.6, 0.04, 0.02]} rotation={[0, 0, 0.1]} />
      <mesh geometry={unitBox} material={materialFor('#C4574E')} position={[width / 5, 1.35, 0.05]} scale={[width / 3.4, 0.04, 0.02]} rotation={[0, 0, -0.08]} />
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[0, 0.84, 0.08]} scale={[width, 0.06, 0.12]} />
    </group>
  )
}

/** Two-seat sofa with cushions. Faces -z when rotationY is 0. */
export function SofaUnit({
  position,
  rotationY = 0,
  color = '#8FB4D4',
}: {
  position: Vec3
  rotationY?: number
  color?: string
}): React.ReactElement {
  const fabric = materialFor(color)
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={unitBox} material={fabric} position={[0, 0.28, 0]} scale={[2.4, 0.35, 1.0]} castShadow />
      <mesh geometry={unitBox} material={fabric} position={[0, 0.62, 0.44]} scale={[2.4, 0.7, 0.22]} castShadow />
      <mesh geometry={unitBox} material={fabric} position={[-1.12, 0.55, 0]} scale={[0.22, 0.55, 1.0]} />
      <mesh geometry={unitBox} material={fabric} position={[1.12, 0.55, 0]} scale={[0.22, 0.55, 1.0]} />
      <mesh geometry={unitBox} material={getMaterial('white')} position={[-0.58, 0.5, -0.05]} scale={[1.05, 0.14, 0.85]} />
      <mesh geometry={unitBox} material={getMaterial('white')} position={[0.58, 0.5, -0.05]} scale={[1.05, 0.14, 0.85]} />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[-1.05, 0.06, -0.4]} scale={[0.08, 0.12, 0.08]} />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[1.05, 0.06, -0.4]} scale={[0.08, 0.12, 0.08]} />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[-1.05, 0.06, 0.4]} scale={[0.08, 0.12, 0.08]} />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[1.05, 0.06, 0.4]} scale={[0.08, 0.12, 0.08]} />
    </group>
  )
}

export function CoffeeTableUnit({ position }: { position: Vec3 }): React.ReactElement {
  return (
    <group position={position}>
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[0, 0.36, 0]} scale={[1.2, 0.06, 0.6]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[-0.5, 0.18, -0.22]} scale={[0.07, 0.36, 0.07]} />
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[0.5, 0.18, -0.22]} scale={[0.07, 0.36, 0.07]} />
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[-0.5, 0.18, 0.22]} scale={[0.07, 0.36, 0.07]} />
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[0.5, 0.18, 0.22]} scale={[0.07, 0.36, 0.07]} />
      <mesh geometry={unitCylinder} material={materialFor('#C4574E')} position={[-0.3, 0.46, 0]} scale={[0.09, 0.08, 0.09]} />
    </group>
  )
}

/** Thin floor rug. */
export function RugUnit({
  position,
  w,
  d,
  color,
}: {
  position: Vec3
  w: number
  d: number
  color: string
}): React.ReactElement {
  return (
    <mesh
      geometry={unitBox}
      material={materialFor(color)}
      position={[position[0], 0.06, position[2]]}
      scale={[w, 0.03, d]}
      receiveShadow
    />
  )
}

/** Double bed: frame, mattress, pillows, blanket. Headboard faces -z
 *  when rotationY is 0 (bed extends toward +z). */
export function BedUnit({
  position,
  rotationY = 0,
}: {
  position: Vec3
  rotationY?: number
}): React.ReactElement {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[0, 0.25, 0]} scale={[2.2, 0.3, 3.0]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[0, 0.7, -1.5]} scale={[2.2, 0.9, 0.12]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('white')} position={[0, 0.48, 0]} scale={[2.0, 0.28, 2.8]} castShadow />
      <mesh geometry={unitBox} material={materialFor('#8FB4D4')} position={[0, 0.6, 0.55]} scale={[2.0, 0.12, 1.5]} />
      <mesh geometry={unitBox} material={getMaterial('white')} position={[-0.5, 0.68, -1.05]} scale={[0.85, 0.16, 0.5]} />
      <mesh geometry={unitBox} material={getMaterial('white')} position={[0.5, 0.68, -1.05]} scale={[0.85, 0.16, 0.5]} />
    </group>
  )
}

/** Wardrobe: tall cabinet with two doors. Faces +z when rotationY is 0. */
export function WardrobeUnit({
  position,
  rotationY = 0,
}: {
  position: Vec3
  rotationY?: number
}): React.ReactElement {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[0, 1.1, 0]} scale={[1.6, 2.2, 0.6]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[-0.4, 1.1, 0.32]} scale={[0.72, 2.0, 0.04]} />
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[0.4, 1.1, 0.32]} scale={[0.72, 2.0, 0.04]} />
      <mesh geometry={unitSphere} material={getMaterial('darkMetal')} position={[-0.08, 1.1, 0.36]} scale={[0.04, 0.04, 0.04]} />
      <mesh geometry={unitSphere} material={getMaterial('darkMetal')} position={[0.08, 1.1, 0.36]} scale={[0.04, 0.04, 0.04]} />
    </group>
  )
}

/** Small bedside table with a lamp. */
export function NightstandUnit({ position }: { position: Vec3 }): React.ReactElement {
  return (
    <group position={position}>
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[0, 0.28, 0]} scale={[0.55, 0.56, 0.5]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[0, 0.42, 0.26]} scale={[0.4, 0.1, 0.03]} />
      <mesh geometry={unitCylinder} material={getMaterial('darkMetal')} position={[0, 0.68, 0]} scale={[0.04, 0.2, 0.04]} />
      <mesh geometry={unitSphere} material={materialFor('#FFE8B0')} position={[0, 0.82, 0]} scale={[0.11, 0.11, 0.11]} />
    </group>
  )
}

/** Kitchen counter run along a wall: cabinets, countertop, sink, stove. */
export function KitchenCounterUnit({
  position,
  width,
  rotationY = 0,
}: {
  position: Vec3
  width: number
  rotationY?: number
}): React.ReactElement {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[0, 0.45, 0]} scale={[width, 0.9, 0.6]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('white')} position={[0, 0.93, 0]} scale={[width + 0.08, 0.06, 0.68]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[-width / 4, 0.95, 0]} scale={[0.7, 0.03, 0.45]} />
      <mesh geometry={unitBox} material={materialFor('#8FB4D4')} position={[width / 4, 0.95, 0]} scale={[0.6, 0.03, 0.45]} />
      <mesh geometry={unitBox} material={materialFor('#C4574E')} position={[width / 2 - 0.4, 1.1, -0.1]} scale={[0.18, 0.3, 0.18]} />
      <mesh geometry={unitBox} material={materialFor('#4E7A51')} position={[width / 2 - 0.75, 1.08, -0.1]} scale={[0.14, 0.24, 0.14]} />
    </group>
  )
}

/** Tall fridge box. */
export function FridgeUnit({ position }: { position: Vec3 }): React.ReactElement {
  return (
    <group position={position}>
      <mesh geometry={unitBox} material={materialFor('#D8D0C2')} position={[0, 0.95, 0]} scale={[0.9, 1.9, 0.8]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[0, 1.35, 0.42]} scale={[0.06, 0.5, 0.04]} />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[0, 0.65, 0.42]} scale={[0.06, 0.5, 0.04]} />
    </group>
  )
}

/** Dining table with four chairs. */
export function DiningTableUnit({ position }: { position: Vec3 }): React.ReactElement {
  return (
    <group position={position}>
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[0, 0.74, 0]} scale={[2.6, 0.08, 1.4]} castShadow receiveShadow />
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[-1.15, 0.37, -0.55]} scale={[0.1, 0.74, 0.1]} />
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[1.15, 0.37, -0.55]} scale={[0.1, 0.74, 0.1]} />
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[-1.15, 0.37, 0.55]} scale={[0.1, 0.74, 0.1]} />
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[1.15, 0.37, 0.55]} scale={[0.1, 0.74, 0.1]} />
      <mesh geometry={unitBox} material={materialFor('#FFFDF8')} position={[0, 0.8, 0]} scale={[0.5, 0.03, 0.32]} />
      <ChairUnit position={[-0.65, 0, -1.05]} heading={0} />
      <ChairUnit position={[0.65, 0, -1.05]} heading={0} />
      <ChairUnit position={[-0.65, 0, 1.05]} heading={Math.PI} />
      <ChairUnit position={[0.65, 0, 1.05]} heading={Math.PI} />
    </group>
  )
}

/** Low TV console with a wall screen. Faces +z when rotationY is 0. */
export function TVConsoleUnit({
  position,
  rotationY = 0,
}: {
  position: Vec3
  rotationY?: number
}): React.ReactElement {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[0, 0.28, 0]} scale={[2.2, 0.56, 0.4]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[0, 1.15, 0]} scale={[1.7, 1.0, 0.06]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('emissiveScreen')} position={[0, 1.15, 0.04]} scale={[1.56, 0.86, 0.02]} />
      <mesh geometry={unitBox} material={materialFor('#E8823F')} position={[-0.4, 0.95, 0.06]} scale={[0.5, 0.05, 0.01]} />
    </group>
  )
}

interface PartDef {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  offset: Vec3
  scale: Vec3
  castShadow?: boolean
}

interface Placement {
  x: number
  z: number
  heading: number
}

/** One InstancedMesh per part definition, placed at every placement.
 *  Built once in useMemo: no per-frame allocation, shared unit geometries
 *  and cached materials. Frustum culling is off because one mesh spans
 *  every placement on the floor. */
function instancedParts(parts: PartDef[], placements: Placement[]): THREE.InstancedMesh[] {
  const t1 = new THREE.Matrix4()
  const rot = new THREE.Matrix4()
  const t2 = new THREE.Matrix4()
  const scl = new THREE.Matrix4()
  const mat = new THREE.Matrix4()
  return parts.map((part) => {
    const mesh = new THREE.InstancedMesh(part.geometry, part.material, placements.length)
    placements.forEach((pl, i) => {
      t1.makeTranslation(pl.x, 0, pl.z)
      rot.makeRotationY(pl.heading)
      t2.makeTranslation(part.offset[0], part.offset[1], part.offset[2])
      scl.makeScale(part.scale[0], part.scale[1], part.scale[2])
      mat.copy(t1).multiply(rot).multiply(t2).multiply(scl)
      mesh.setMatrixAt(i, mat)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.castShadow = part.castShadow ?? false
    mesh.frustumCulled = false
    return mesh
  })
}

const CHAIR_PARTS: PartDef[] = [
  { geometry: unitBox, material: getMaterial('darkMetal'), offset: [0, 0.28, 0], scale: [0.1, 0.28, 0.1] },
  { geometry: unitBox, material: getMaterial('darkMetal'), offset: [0, 0.46, 0], scale: [0.5, 0.07, 0.48], castShadow: true },
  { geometry: unitBox, material: getMaterial('darkMetal'), offset: [0, 0.78, 0.24], scale: [0.5, 0.55, 0.07], castShadow: true },
  { geometry: unitCylinder, material: getMaterial('darkMetal'), offset: [0, 0.06, 0], scale: [0.26, 0.05, 0.26] },
]

/** Every chair in one spot list as instanced meshes. Same look as ChairUnit. */
export function ChairSet({ spots }: { spots: Placement[] }): React.ReactElement | null {
  const meshes = useMemo(() => instancedParts(CHAIR_PARTS, spots), [spots])
  if (spots.length === 0) return null
  return (
    <group>
      {meshes.map((mesh, i) => (
        <primitive key={i} object={mesh} />
      ))}
    </group>
  )
}

const DESK_PARTS: PartDef[] = [
  { geometry: unitBox, material: getMaterial('wood'), offset: [0, 0.76, 0], scale: [1.8, 0.08, 1.0], castShadow: true },
  { geometry: unitBox, material: getMaterial('wooddeep'), offset: [-0.82, 0.38, 0], scale: [0.08, 0.76, 0.9] },
  { geometry: unitBox, material: getMaterial('wooddeep'), offset: [0.82, 0.38, 0], scale: [0.08, 0.76, 0.9] },
  { geometry: unitBox, material: getMaterial('darkMetal'), offset: [0, 1.02, -0.32], scale: [0.7, 0.45, 0.05], castShadow: true },
  { geometry: unitBox, material: getMaterial('emissiveScreen'), offset: [0, 1.02, -0.28], scale: [0.62, 0.37, 0.02] },
  { geometry: unitBox, material: getMaterial('darkMetal'), offset: [0, 0.82, -0.32], scale: [0.08, 0.06, 0.2] },
  { geometry: unitBox, material: getMaterial('white'), offset: [0, 0.82, 0.1], scale: [0.5, 0.03, 0.18] },
  { geometry: unitBox, material: getMaterial('darkMetal'), offset: [0.6, 0.92, 0.25], scale: [0.06, 0.22, 0.14] },
  { geometry: unitSphere, material: materialFor('#FFE8B0'), offset: [0.6, 1.04, 0.25], scale: [0.08, 0.08, 0.08] },
]

/** Agent work desks with monitors, keyboards and chairs, instanced.
 *  Same look as DeskUnit. Chairs sit on the south side, facing the desk. */
export function DeskSet({ desks }: { desks: Array<{ x: number; z: number }> }): React.ReactElement | null {
  const meshes = useMemo(
    () => instancedParts(DESK_PARTS, desks.map((d) => ({ x: d.x, z: d.z, heading: 0 }))),
    [desks],
  )
  const chairSpots = useMemo(
    () => desks.map((d) => ({ x: d.x, z: d.z + 1.35, heading: Math.PI })),
    [desks],
  )
  if (desks.length === 0) return null
  return (
    <group>
      {meshes.map((mesh, i) => (
        <primitive key={i} object={mesh} />
      ))}
      <ChairSet spots={chairSpots} />
    </group>
  )
}
