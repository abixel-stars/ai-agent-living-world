import { getMaterial, materialFor, unitBox } from './materials'
import { DESKS, FLOOR_BASE_Y, OWNER_DESK, PARTITIONS_BY_FLOOR } from './layout'
import {
  BedUnit,
  CeilingLightUnit,
  ChairUnit,
  CoffeeTableUnit,
  DeskSet,
  DeskUnit,
  DiningTableUnit,
  FridgeUnit,
  KitchenCounterUnit,
  NightstandUnit,
  PendantUnit,
  PlanterUnit,
  RugUnit,
  ShelfUnit,
  SofaUnit,
  TVConsoleUnit,
  WardrobeUnit,
  WhiteboardUnit,
} from './furniture'
import { useAppStore } from '../state/useAppStore'

type Vec3 = [number, number, number]

/** Solid interior partition wall from a layout segment, 3.2 m tall. */
function PartitionMesh({
  segment,
}: {
  segment: { x1: number; z1: number; x2: number; z2: number }
}): React.ReactElement {
  const dx = segment.x2 - segment.x1
  const dz = segment.z2 - segment.z1
  const length = Math.hypot(dx, dz)
  const horizontal = Math.abs(dz) < 0.01
  return (
    <mesh
      geometry={unitBox}
      material={getMaterial('creamWall')}
      position={[(segment.x1 + segment.x2) / 2, 1.6, (segment.z1 + segment.z2) / 2]}
      scale={horizontal ? [length, 3.2, 0.15] : [0.15, 3.2, length]}
      castShadow
      receiveShadow
    />
  )
}

/** Open door frame standing in a partition gap. No leaf: the opening
 *  stays clear for the characters walking through it. */
function DoorFrame({
  position,
  rotationY = 0,
}: {
  position: Vec3
  rotationY?: number
}): React.ReactElement {
  const wood = getMaterial('wood')
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={unitBox} material={wood} position={[-0.48, 1.05, 0]} scale={[0.1, 2.1, 0.2]} />
      <mesh geometry={unitBox} material={wood} position={[0.48, 1.05, 0]} scale={[0.1, 2.1, 0.2]} />
      <mesh geometry={unitBox} material={wood} position={[0, 2.16, 0]} scale={[1.06, 0.12, 0.2]} />
    </group>
  )
}

/** Solid bathroom block with a door panel facing the circulation. */
function BathroomBlock({
  cx,
  cz,
  w,
  d,
  doorX,
  doorZ,
  doorRotY,
}: {
  cx: number
  cz: number
  w: number
  d: number
  doorX: number
  doorZ: number
  doorRotY: number
}): React.ReactElement {
  return (
    <group>
      <mesh geometry={unitBox} material={getMaterial('creamWall')} position={[cx, 1.5, cz]} scale={[w, 3.0, d]} castShadow />
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[cx, 0.1, cz]} scale={[w + 0.1, 0.2, d + 0.1]} />
      <group position={[doorX, 0, doorZ]} rotation={[0, doorRotY, 0]}>
        <mesh geometry={unitBox} material={getMaterial('wood')} position={[0, 1.05, 0.04]} scale={[0.9, 2.1, 0.06]} />
        <mesh geometry={unitBox} material={materialFor('#8FB4D4')} position={[0, 2.5, 0.04]} scale={[0.7, 0.3, 0.04]} />
      </group>
    </group>
  )
}

/** Guard rail around the stair opening on the upper floor. */
function StairGuard(): React.ReactElement {
  const metal = getMaterial('darkMetal')
  return (
    <group>
      {[-2.4, -0.8, 0.8, 2.4, 3.4].map((z) => (
        <mesh key={z} geometry={unitBox} material={metal} position={[-6.6, 0.45, z]} scale={[0.07, 0.9, 0.07]} />
      ))}
      <mesh geometry={unitBox} material={metal} position={[-6.6, 0.9, 0.4]} scale={[0.07, 0.07, 6.4]} />
      <mesh geometry={unitBox} material={metal} position={[-6.6, 0.45, 0.4]} scale={[0.06, 0.06, 6.4]} />
      {[-7.8, -7.3, -6.8].map((x) => (
        <mesh key={x} geometry={unitBox} material={metal} position={[x, 0.45, 3.6]} scale={[0.07, 0.9, 0.07]} />
      ))}
      <mesh geometry={unitBox} material={metal} position={[-7.3, 0.9, 3.6]} scale={[1.4, 0.07, 0.07]} />
      <mesh geometry={unitBox} material={metal} position={[-7.3, 0.45, 3.6]} scale={[1.4, 0.06, 0.06]} />
    </group>
  )
}

function Floor1Interior(): React.ReactElement {
  return (
    <group>
      {/* Floor finish: wood base, stone tile in the kitchen zone. */}
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[0, 0.015, 0]} scale={[17.1, 0.03, 11.1]} receiveShadow />
      <mesh geometry={unitBox} material={getMaterial('stone')} position={[3.15, 0.02, 3.4]} scale={[10.5, 0.04, 4.3]} receiveShadow />
      <mesh geometry={unitBox} material={materialFor('#E4D5BE')} position={[-2.8, 0.03, -4.1]} scale={[3.6, 0.03, 2.8]} receiveShadow />

      {PARTITIONS_BY_FLOOR[1].map((s, i) => (
        <PartitionMesh key={i} segment={s} />
      ))}
      <DoorFrame position={[-1.2, 0, 0.2]} rotationY={Math.PI / 2} />
      <DoorFrame position={[3.8, 0, 1.2]} />

      {/* Ruang tamu. */}
      <SofaUnit position={[-2.8, 0, -3.1]} />
      <CoffeeTableUnit position={[-2.8, 0, -4.15]} />
      <TVConsoleUnit position={[-2.8, 0, -5.1]} />
      <RugUnit position={[-2.8, 0, -4.1]} w={3.4} d={2.6} color="#E4D5BE" />
      <PlanterUnit position={[-7.9, 0, -4.9]} />
      <PlanterUnit position={[8.05, 0, -0.3]} />

      {/* Ruang kerja bersama. */}
      <DeskSet desks={DESKS.map((d) => ({ x: d.x, z: d.z }))} />
      <RugUnit position={[3.6, 0, -3.6]} w={8.6} d={2.4} color="#E4D5BE" />
      <WhiteboardUnit position={[3.0, 0, -5.45]} width={3.0} />
      <ShelfUnit position={[6.8, 0, -5.4]} width={2.0} />
      <CeilingLightUnit position={[0, 3.15, -3]} />
      <CeilingLightUnit position={[4, 3.15, -3]} />
      <CeilingLightUnit position={[7, 3.15, 0]} />

      {/* Dapur dan ruang makan. */}
      <DiningTableUnit position={[3.5, 0, 3.2]} />
      <KitchenCounterUnit position={[3.5, 0, 5.15]} width={7.0} />
      <FridgeUnit position={[7.9, 0, 5.0]} />
      <PendantUnit position={[3.5, 2.3, 3.2]} />
      <CeilingLightUnit position={[-5, 3.15, 3]} />

      {/* Kamar mandi lantai 1: solid block, decorative door. */}
      <BathroomBlock cx={-5.3} cz={4.6} w={1.8} d={1.6} doorX={-4.38} doorZ={4.6} doorRotY={Math.PI / 2} />
      <PlanterUnit position={[-8.3, 0, 5.0]} />
    </group>
  )
}

function Floor2Interior({ grounded }: { grounded: boolean }): React.ReactElement {
  const baseY = grounded ? 0 : FLOOR_BASE_Y[2]
  return (
    <group position={[0, baseY, 0]}>
      {/* Floor finish: wood base, rugs in the lounge and bedroom. */}
      <mesh geometry={unitBox} material={getMaterial('wood')} position={[0, 0.015, 0]} scale={[17.1, 0.03, 11.1]} receiveShadow />
      <mesh geometry={unitBox} material={materialFor('#E4D5BE')} position={[-4.6, 0.03, 3.0]} scale={[3.4, 0.03, 3.6]} receiveShadow />
      <mesh geometry={unitBox} material={materialFor('#E4D5BE')} position={[6.2, 0.03, 3.2]} scale={[3.6, 0.03, 3.8]} receiveShadow />
      <mesh geometry={unitBox} material={materialFor('#D8D0C2')} position={[-5.0, 0.03, -3.0]} scale={[1.6, 0.03, 4.2]} receiveShadow />

      {PARTITIONS_BY_FLOOR[2].map((s, i) => (
        <PartitionMesh key={i} segment={s} />
      ))}
      <DoorFrame position={[-1.0, 0, -1.8]} rotationY={Math.PI / 2} />
      <DoorFrame position={[-3.8, 0, 0.6]} />
      <DoorFrame position={[3.8, 0, 0.6]} />

      <StairGuard />

      {/* Ruang kerja Owner. */}
      <DeskUnit x={OWNER_DESK.x} z={OWNER_DESK.z} />
      <ShelfUnit position={[2.0, 0, -5.4]} width={1.6} />
      <WhiteboardUnit position={[0.2, 0, -5.45]} width={2.2} />
      <PlanterUnit position={[-0.5, 0, -4.9]} />
      <RugUnit position={[4.5, 0, -3.4]} w={4.6} d={2.4} color="#E4D5BE" />
      <CeilingLightUnit position={[2, 3.15, -3]} />
      <CeilingLightUnit position={[6, 3.15, -3]} />

      {/* Kamar tidur. */}
      <BedUnit position={[6.8, 0, 3.2]} />
      <WardrobeUnit position={[2.5, 0, 1.1]} />
      <NightstandUnit position={[5.6, 0, 1.1]} />
      <CeilingLightUnit position={[5, 3.15, 3]} />

      {/* Ruang santai. */}
      <SofaUnit position={[-5.6, 0, 3.0]} rotationY={-Math.PI / 2} />
      <group position={[-4.6, 0, 3.0]} rotation={[0, Math.PI / 2, 0]}>
        <CoffeeTableUnit position={[0, 0, 0]} />
      </group>
      <TVConsoleUnit position={[-1.5, 0, 5.1]} rotationY={Math.PI} />
      <ShelfUnit position={[-8.4, 0, 3.0]} width={2.0} rotationY={Math.PI / 2} />
      <CeilingLightUnit position={[-4, 3.15, 3]} />
      <CeilingLightUnit position={[-5, 3.15, -1.8]} />

      {/* Kamar mandi lantai 2: solid block, decorative door. */}
      <BathroomBlock cx={-5.1} cz={4.4} w={2.2} d={2.0} doorX={-3.98} doorZ={4.4} doorRotY={Math.PI / 2} />

      {/* Balkon: planter, chair, and a small table, clear of the walk spot. */}
      <PlanterUnit position={[-5.9, 0, 6.6]} />
      <ChairUnit position={[-2.6, 0, 6.4]} heading={-Math.PI / 2} />
      <CoffeeTableUnit position={[-4.6, 0, 6.5]} />
    </group>
  )
}

export function HouseInterior(): React.ReactElement | null {
  const floor = useAppStore((s) => s.floor)
  if (floor === 1) {
    return (
      <group>
        <Floor1Interior />
        <Floor2Interior grounded={false} />
      </group>
    )
  }
  return <Floor2Interior grounded />
}

export default HouseInterior
