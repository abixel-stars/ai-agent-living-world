import { useMemo } from 'react'
import * as THREE from 'three'
import { getMaterial, materialFor, unitBox, unitCylinder, unitSphere } from './materials'
import { WORLD_NAME } from '../data/worldData'

type Vec3 = [number, number, number]

interface Transform {
  position: Vec3
  scale: Vec3
  rotationY?: number
  color?: string
}

function buildInstanced(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  transforms: Transform[],
  castShadow: boolean,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, transforms.length)
  const dummy = new THREE.Object3D()
  transforms.forEach((t, i) => {
    dummy.position.set(t.position[0], t.position[1], t.position[2])
    dummy.scale.set(t.scale[0], t.scale[1], t.scale[2])
    dummy.rotation.set(0, t.rotationY ?? 0, 0)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
    if (t.color) mesh.setColorAt(i, new THREE.Color(t.color))
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.castShadow = castShadow
  mesh.receiveShadow = false
  return mesh
}

/** Deterministic pseudo random, so the yard looks the same on every load. */
function seeded(seed: number): () => number {
  let value = seed
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296
    return value / 4294967296
  }
}

const TREE_POSITIONS: Vec3[] = [
  [-14, 0, -9],
  [12, 0, -10],
  [17, 0, 4],
  [-17, 0, 8],
  [8, 0, 12],
  [18, 0, -11],
  [-12, 0, 14],
]

const BUSH_POSITIONS: Vec3[] = [
  [-8.0, 0, -6.6],
  [1.0, 0, -6.6],
  [2.5, 0, -6.6],
  [4.0, 0, -6.6],
  [5.5, 0, -6.6],
  [7.0, 0, -6.6],
  [8.0, 0, -6.6],
  [-10.0, 0, -2.0],
  [10.0, 0, -2.0],
  [10.0, 0, 4.0],
  [-10.0, 0, 6.0],
]

const LAMP_POSITIONS: Vec3[] = [
  [-6.2, 0, -11],
  [-2.8, 0, -11],
  [10, 0, -9],
  [-12, 0, -6],
]

const FLOWER_COLORS = ['#E8823F', '#D97B9E', '#FFFDF8', '#E8C84A', '#8FB4D4']

const lampMaterial = new THREE.MeshStandardMaterial({
  color: '#FFE8B0',
  emissive: '#FFD98A',
  emissiveIntensity: 1.2,
  roughness: 0.4,
})

function Trees(): React.ReactElement {
  const mesh = useMemo(() => {
    const trunks: Transform[] = TREE_POSITIONS.map((p) => ({
      position: [p[0], 0.8, p[2]],
      scale: [0.18, 1.6, 0.18],
    }))
    const trunkMesh = buildInstanced(unitCylinder, getMaterial('trunk'), trunks, true)
    const canopies: Transform[] = []
    TREE_POSITIONS.forEach((p) => {
      canopies.push({ position: [p[0], 2.4, p[2]], scale: [1.35, 1.35, 1.35] })
      canopies.push({ position: [p[0] + 0.45, 3.0, p[2] + 0.2], scale: [0.95, 0.95, 0.95] })
    })
    const canopyMesh = buildInstanced(unitSphere, getMaterial('leaf'), canopies, true)
    const group = new THREE.Group()
    group.add(trunkMesh)
    group.add(canopyMesh)
    return group
  }, [])
  return <primitive object={mesh} />
}

function Bushes(): React.ReactElement {
  const mesh = useMemo(() => {
    const transforms: Transform[] = BUSH_POSITIONS.map((p, i) => ({
      position: [p[0], 0.32, p[2]],
      scale: [0.62 + (i % 3) * 0.08, 0.42, 0.62 + (i % 3) * 0.08],
    }))
    return buildInstanced(unitSphere, getMaterial('leafsoft'), transforms, true)
  }, [])
  return <primitive object={mesh} />
}

function Flowers(): React.ReactElement {
  const mesh = useMemo(() => {
    const rand = seeded(42)
    const transforms: Transform[] = []
    for (let i = 0; i < 16; i += 1) {
      const x = 0.5 + (rand() - 0.5) * 2.4
      const z = -7.0 + (rand() - 0.5) * 0.6
      transforms.push({
        position: [x, 0.42, z],
        scale: [0.13, 0.13, 0.13],
        color: FLOWER_COLORS[i % FLOWER_COLORS.length],
      })
    }
    return buildInstanced(unitSphere, materialFor('#FFFFFF'), transforms, false)
  }, [])
  return <primitive object={mesh} />
}

function Lamps(): React.ReactElement {
  const mesh = useMemo(() => {
    const poles: Transform[] = LAMP_POSITIONS.map((p) => ({
      position: [p[0], 1.5, p[2]],
      scale: [0.09, 3, 0.09],
    }))
    const poleMesh = buildInstanced(unitCylinder, getMaterial('darkMetal'), poles, true)
    const heads: Transform[] = LAMP_POSITIONS.map((p) => ({
      position: [p[0], 3.1, p[2]],
      scale: [0.24, 0.24, 0.24],
    }))
    const headMesh = buildInstanced(unitSphere, lampMaterial, heads, false)
    const group = new THREE.Group()
    group.add(poleMesh)
    group.add(headMesh)
    return group
  }, [])
  return <primitive object={mesh} />
}

function Car({ position, color }: { position: Vec3; color: string }): React.ReactElement {
  const bodyMat = materialFor(color)
  const wheelPositions: Vec3[] = [
    [-0.8, 0.28, -1.35], [0.8, 0.28, -1.35], [-0.8, 0.28, 1.35], [0.8, 0.28, 1.35],
  ]
  return (
    <group position={position}>
      <mesh geometry={unitBox} material={bodyMat} position={[0, 0.55, 0]} scale={[1.8, 0.55, 4.2]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('glass')} position={[0, 1.05, -0.2]} scale={[1.6, 0.5, 2.2]} />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[0, 0.32, 0]} scale={[1.7, 0.18, 4.0]} />
      {wheelPositions.map((p, i) => (
        <mesh
          key={i}
          geometry={unitCylinder}
          material={getMaterial('darkMetal')}
          position={p}
          rotation={[0, 0, Math.PI / 2]}
          scale={[0.28, 0.22, 0.28]}
        />
      ))}
    </group>
  )
}

function Bench({ position, rotationY }: { position: Vec3; rotationY: number }): React.ReactElement {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[0, 0.45, 0]} scale={[1.8, 0.08, 0.55]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[0, 0.78, -0.26]} scale={[1.8, 0.5, 0.08]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[-0.8, 0.22, 0]} scale={[0.08, 0.44, 0.5]} />
      <mesh geometry={unitBox} material={getMaterial('darkMetal')} position={[0.8, 0.22, 0]} scale={[0.08, 0.44, 0.5]} />
    </group>
  )
}

/** Front fence with the gate gap at x -5.4..-3.6, side and back fences. */
function Fence(): React.ReactElement {
  const posts = useMemo(() => {
    const transforms: Transform[] = []
    for (let x = -22; x <= 22; x += 2.75) {
      if (x > -5.4 && x < -3.6) continue
      transforms.push({ position: [x, 0.55, -13.5], scale: [0.12, 1.1, 0.12] })
    }
    for (let z = -13.5; z <= 19; z += 2.75) {
      transforms.push({ position: [-22, 0.55, z], scale: [0.12, 1.1, 0.12] })
      transforms.push({ position: [22, 0.55, z], scale: [0.12, 1.1, 0.12] })
    }
    for (let x = -22; x <= 22; x += 2.75) {
      transforms.push({ position: [x, 0.55, 19], scale: [0.12, 1.1, 0.12] })
    }
    transforms.push({ position: [-5.4, 0.7, -13.5], scale: [0.18, 1.4, 0.18] })
    transforms.push({ position: [-3.6, 0.7, -13.5], scale: [0.18, 1.4, 0.18] })
    return buildInstanced(unitBox, getMaterial('darkMetal'), transforms, false)
  }, [])
  const metal = getMaterial('darkMetal')
  return (
    <group>
      <primitive object={posts} />
      <mesh geometry={unitBox} material={metal} position={[-13.7, 0.9, -13.5]} scale={[16.6, 0.08, 0.08]} />
      <mesh geometry={unitBox} material={metal} position={[9.2, 0.9, -13.5]} scale={[25.6, 0.08, 0.08]} />
      <mesh geometry={unitBox} material={metal} position={[-13.7, 0.5, -13.5]} scale={[16.6, 0.08, 0.08]} />
      <mesh geometry={unitBox} material={metal} position={[9.2, 0.5, -13.5]} scale={[25.6, 0.08, 0.08]} />
      <mesh geometry={unitBox} material={metal} position={[-22, 0.9, 2.75]} scale={[0.08, 0.08, 32.5]} />
      <mesh geometry={unitBox} material={metal} position={[-22, 0.5, 2.75]} scale={[0.08, 0.08, 32.5]} />
      <mesh geometry={unitBox} material={metal} position={[22, 0.9, 2.75]} scale={[0.08, 0.08, 32.5]} />
      <mesh geometry={unitBox} material={metal} position={[22, 0.5, 2.75]} scale={[0.08, 0.08, 32.5]} />
      <mesh geometry={unitBox} material={metal} position={[0, 0.9, 19]} scale={[44, 0.08, 0.08]} />
      <mesh geometry={unitBox} material={metal} position={[0, 0.5, 19]} scale={[44, 0.08, 0.08]} />
      {/* Gate leaves swung open into the yard. */}
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[-5.9, 0.65, -12.6]} rotation={[0, 0.6, 0]} scale={[1.7, 0.9, 0.06]} />
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[-3.1, 0.65, -12.6]} rotation={[0, -0.6, 0]} scale={[1.7, 0.9, 0.06]} />
    </group>
  )
}

function makeNameplateTexture(): THREE.CanvasTexture {
  const width = 800
  const height = 240
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2d canvas context unavailable')
  ctx.fillStyle = '#7C5732'
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = '#FAF7F1'
  ctx.lineWidth = 5
  ctx.strokeRect(14, 14, width - 28, height - 28)
  ctx.fillStyle = '#E8823F'
  ctx.fillRect(70, height - 52, width - 140, 6)
  ctx.fillStyle = '#FAF7F1'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let fontSize = 84
  const font = (size: number): string =>
    `700 ${size}px "Plus Jakarta Sans", Arial, sans-serif`
  ctx.font = font(fontSize)
  while (ctx.measureText(WORLD_NAME).width > width - 80 && fontSize > 30) {
    fontSize -= 4
    ctx.font = font(fontSize)
  }
  ctx.fillText(WORLD_NAME, width / 2, height / 2 - 10)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** Small house nameplate mounted on the front fence, facing the street. */
function Nameplate(): React.ReactElement {
  const panelMaterials = useMemo(() => {
    const face = new THREE.MeshStandardMaterial({
      map: makeNameplateTexture(),
      roughness: 0.85,
      metalness: 0,
    })
    const wooddeep = getMaterial('wooddeep')
    // BoxGeometry material order: +x, -x, +y, -y, +z, -z. The face that
    // looks toward the street and the default camera is -z (index 5).
    return [wooddeep, wooddeep, wooddeep, wooddeep, wooddeep, face]
  }, [])
  return (
    <mesh
      geometry={unitBox}
      material={panelMaterials}
      position={[-1.4, 1.05, -13.5]}
      scale={[2.4, 0.7, 0.1]}
      castShadow
    />
  )
}

export function Yard(): React.ReactElement {
  return (
    <group>
      <mesh geometry={unitBox} material={getMaterial('grass')} position={[0, -0.1, -1]} scale={[60, 0.2, 46]} receiveShadow />
      {/* Street in front of the fence. */}
      <mesh geometry={unitBox} material={getMaterial('asphalt')} position={[0, 0.02, -15.25]} scale={[60, 0.08, 4.5]} receiveShadow />
      {Array.from({ length: 12 }, (_, i) => (
        <mesh
          key={i}
          geometry={unitBox}
          material={getMaterial('white')}
          position={[-26 + i * 4.8, 0.07, -15.25]}
          scale={[1.6, 0.02, 0.28]}
        />
      ))}
      {/* Walk path from the gate to the porch. */}
      <mesh geometry={unitBox} material={getMaterial('stone')} position={[-4.5, 0.03, -10.85]} scale={[2.2, 0.06, 5.3]} receiveShadow />
      {/* Driveway to the parked car. */}
      <mesh geometry={unitBox} material={getMaterial('stone')} position={[14.5, 0.03, -9.5]} scale={[4, 0.06, 7]} receiveShadow />
      <Car position={[14.5, 0, -6]} color="#8FB4D4" />
      {/* Flower bed beside the porch. */}
      <mesh geometry={unitBox} material={getMaterial('wooddeep')} position={[0.5, 0.18, -7.0]} scale={[3.0, 0.36, 1.2]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('soil')} position={[0.5, 0.38, -7.0]} scale={[2.7, 0.08, 0.9]} />
      <Flowers />
      <Bench position={[-12, 0, -9.5]} rotationY={0} />
      <Trees />
      <Bushes />
      <Lamps />
      <Fence />
      <Nameplate />
    </group>
  )
}

export default Yard
