import { useEffect, useState } from 'react'
import { AGENTS, SCHEDULES } from '../data/worldData'
import {
  DESKS,
  OWNER_CHAIR,
  collides,
  deskChair,
  findPath,
  nearestWaypoint,
  resolveLocation,
  waypoint,
} from '../world/layout'
import type { ActivityKind, AgentSnapshot, ScheduleBlock, Vec3Tuple } from '../types'

/** Virtual minutes since 07:00, the schedule clock base. The store holds
 *  minutes since midnight starting at 07:00, so tick() converts it. */
const DAY_START_MINUTES = 7 * 60
const WALK_SPEED = 2.2
const ARRIVE_DIST = 0.3
const CUSTOM_ARRIVE_DIST = 0.25
const BODY_RADIUS = 0.35
const SEPARATION_DIST = 0.7

export interface PresenceOverride {
  nodeId: string
  activity: ActivityKind
  label: string
  pose: 'stand' | 'sitDesk' | 'sitOwner' | 'lounge'
}

export type RuntimeState = {
  id: string
  pos: Vec3Tuple
  heading: number
  activity: ActivityKind
  label: string
  path: string[]
  pathIdx: number
  pose: 'stand' | 'sitDesk' | 'sitOwner' | 'lounge'
  chair: { x: number; z: number; heading: number } | null
  scheduleIdx: number
  /** Seconds of blocked-wait remaining. Counts down in tick(). */
  waitUntil: number
  /** Owner direct-move destination. Overrides the schedule until arrival. */
  customTarget: { x: number; z: number } | null
  /** Phase 3/4 presence override (running task or active meeting).
   *  While set, the visual schedule is suspended for this character. */
  override: PresenceOverride | null
}

interface CharInfo {
  id: string
  deskId: string
  schedule: ScheduleBlock[]
}

function buildInfos(): CharInfo[] {
  const infos: CharInfo[] = AGENTS.map((def) => ({
    id: def.id,
    deskId: def.deskId,
    schedule: SCHEDULES[def.id] ?? [],
  }))
  infos.push({ id: 'owner', deskId: '', schedule: SCHEDULES.owner ?? [] })
  return infos
}

function blockIndex(blocks: ScheduleBlock[], scheduleMinutes: number): number {
  let idx = 0
  for (let i = 0; i < blocks.length; i += 1) {
    if (blocks[i].start <= scheduleMinutes) idx = i
  }
  return idx
}

function turnToward(current: number, target: number, dt: number): number {
  let diff = target - current
  while (diff > Math.PI) diff -= Math.PI * 2
  while (diff < -Math.PI) diff += Math.PI * 2
  const maxTurn = 7 * dt
  const step = Math.max(-maxTurn, Math.min(maxTurn, diff))
  const next = current + step
  return Math.atan2(Math.sin(next), Math.cos(next))
}

export class SimEngine {
  runtime: Map<string, RuntimeState> = new Map()
  onEvent?: (agentId: string, label: string, activity: ActivityKind) => void

  private initialized = false
  private infosCache: CharInfo[] | null = null
  /** Visual-clock minutes spent per "<characterId>:<activity>" key.
   *  Feeds the Phase 6 analytics dashboard. */
  private activityMinutes: Record<string, number> = {}
  private lastWorldMinutes: number | null = null

  /** Visual-clock minutes per character and activity, as recorded by the
   *  engine since boot. The analytics panel merges these with the
   *  backend's persisted totals. */
  getActivityMinutes(): Record<string, number> {
    this.ensureInit()
    return { ...this.activityMinutes }
  }

  private infos(): CharInfo[] {
    if (!this.infosCache) this.infosCache = buildInfos()
    return this.infosCache
  }

  private ensureInit(): void {
    if (this.initialized) return
    this.initialized = true
    const entrance = waypoint('entrance')
    for (const info of this.infos()) {
      const rt: RuntimeState = {
        id: info.id,
        pos: [entrance.x, entrance.y, entrance.z],
        heading: 0,
        activity: 'idle',
        label: '',
        path: [],
        pathIdx: 0,
        pose: 'stand',
        chair: null,
        scheduleIdx: -1,
        waitUntil: 0,
        customTarget: null,
        override: null,
      }
      this.runtime.set(info.id, rt)
      // Silent first assignment: no ticker event for the spawn state.
      this.applyBlock(rt, info, 0, false)
    }
  }

  private setActivity(rt: RuntimeState, activity: ActivityKind, emit: boolean): void {
    if (rt.activity === activity) return
    rt.activity = activity
    if (emit) this.onEvent?.(rt.id, rt.label, activity)
  }

  private chairFor(
    pose: RuntimeState['pose'],
    info: CharInfo,
  ): { x: number; z: number; heading: number } | null {
    if (pose === 'sitDesk') {
      const desk = DESKS.find((d) => d.id === info.deskId)
      return desk ? deskChair(desk) : null
    }
    if (pose === 'sitOwner') {
      return { x: OWNER_CHAIR.x, z: OWNER_CHAIR.z, heading: OWNER_CHAIR.heading }
    }
    if (pose === 'lounge') {
      // Sofa in the upstairs lounge, facing east into the room.
      return { x: -5.6, z: 3.0, heading: Math.PI / 2 }
    }
    return null
  }

  /** Single BFS route over the waypoint graph. Stair nodes carry rising y,
   *  so one path crosses floors with no lift machinery. */
  private computeRoute(rt: RuntimeState, targetNodeId: string): string[] {
    const fromId = nearestWaypoint(rt.pos[0], rt.pos[2], rt.pos[1])
    return findPath(fromId, targetNodeId)
  }

  private applyBlock(
    rt: RuntimeState,
    info: CharInfo,
    scheduleMinutes: number,
    emit: boolean,
  ): void {
    if (info.schedule.length === 0) return
    const idx = blockIndex(info.schedule, scheduleMinutes)
    const block = info.schedule[idx]
    const resolved = resolveLocation(block.location, info.deskId)
    rt.scheduleIdx = idx
    rt.label = block.label
    rt.pose = resolved.pose
    rt.chair = this.chairFor(resolved.pose, info)
    rt.customTarget = null
    rt.path = this.computeRoute(rt, resolved.nodeId)
    rt.pathIdx = 0
    this.setActivity(rt, 'walking', emit)
  }

  private applyArrival(rt: RuntimeState, info: CharInfo, emit: boolean): void {
    rt.path = []
    rt.pathIdx = 0
    if (rt.pose !== 'stand' && rt.chair) {
      rt.pos = [rt.chair.x, rt.pos[1], rt.chair.z]
      rt.heading = rt.chair.heading
    }
    const block = info.schedule[rt.scheduleIdx]
    const arrivalActivity: ActivityKind =
      block && block.activity === 'walking' ? 'idle' : (block?.activity ?? 'idle')
    this.setActivity(rt, arrivalActivity, emit)
  }

  /** Arrival under a Phase 3/4 presence override: seat the character when
   *  the override pose is seated, then hold the override activity. */
  private applyOverrideArrival(rt: RuntimeState, emit: boolean): void {
    rt.path = []
    rt.pathIdx = 0
    if (rt.override && rt.override.pose !== 'stand' && rt.chair) {
      rt.pos = [rt.chair.x, rt.pos[1], rt.chair.z]
      rt.heading = rt.chair.heading
    }
    this.setActivity(rt, rt.override?.activity ?? 'idle', emit)
  }

  /** Step toward a point. Returns false when the step is blocked by a
   *  collider. A character whose current spot already collides (seated on
   *  a sofa, whose seat sits inside the sofa footprint) may always step:
   *  that is how a seated character stands up and walks clear. */
  private tryStep(rt: RuntimeState, nx: number, nz: number): boolean {
    if (collides(nx, nz, rt.pos[1], BODY_RADIUS) && !collides(rt.pos[0], rt.pos[2], rt.pos[1], BODY_RADIUS)) {
      return false
    }
    rt.pos = [nx, rt.pos[1], nz]
    return true
  }

  private walkPath(rt: RuntimeState, info: CharInfo, dtEff: number): void {
    if (rt.waitUntil > 0) {
      rt.waitUntil -= dtEff
      return
    }
    const node = waypoint(rt.path[rt.pathIdx])
    const dx = node.x - rt.pos[0]
    const dz = node.z - rt.pos[2]
    const dist = Math.hypot(dx, dz)
    if (dist < ARRIVE_DIST) {
      rt.pos = [node.x, node.y, node.z]
      rt.pathIdx += 1
      if (rt.pathIdx >= rt.path.length) {
        if (rt.customTarget !== null) {
          // Waypoint leg done; the direct walk to the custom point follows.
          this.setActivity(rt, 'walking', true)
        } else if (rt.override) {
          this.applyOverrideArrival(rt, true)
        } else {
          this.applyArrival(rt, info, true)
        }
      }
      return
    }
    const dirX = dx / dist
    const dirZ = dz / dist
    rt.heading = turnToward(rt.heading, Math.atan2(dirX, dirZ), dtEff)
    const step = Math.min(WALK_SPEED * dtEff, dist)
    const nx = rt.pos[0] + dirX * step
    const nz = rt.pos[2] + dirZ * step
    if (!this.tryStep(rt, nx, nz)) {
      rt.waitUntil = 0.5
      return
    }
    // Stair walking: height interpolates along the segment toward the
    // node's height, so characters climb the steps instead of snapping.
    const frac = step / dist
    rt.pos = [rt.pos[0], rt.pos[1] + (node.y - rt.pos[1]) * frac, rt.pos[2]]
  }

  private walkCustom(
    rt: RuntimeState,
    info: CharInfo,
    dtEff: number,
    scheduleMinutes: number,
  ): void {
    const target = rt.customTarget
    if (!target) return
    if (rt.waitUntil > 0) {
      rt.waitUntil -= dtEff
      return
    }
    const dx = target.x - rt.pos[0]
    const dz = target.z - rt.pos[2]
    const dist = Math.hypot(dx, dz)
    if (dist < CUSTOM_ARRIVE_DIST) {
      rt.customTarget = null
      rt.scheduleIdx = -1
      this.applyBlock(rt, info, scheduleMinutes, true)
      return
    }
    const dirX = dx / dist
    const dirZ = dz / dist
    rt.heading = turnToward(rt.heading, Math.atan2(dirX, dirZ), dtEff)
    const step = Math.min(WALK_SPEED * dtEff, dist)
    const nx = rt.pos[0] + dirX * step
    const nz = rt.pos[2] + dirZ * step
    if (!this.tryStep(rt, nx, nz)) {
      rt.waitUntil = 0.5
      return
    }
  }

  private stepCharacter(
    rt: RuntimeState,
    info: CharInfo,
    dtEff: number,
    scheduleMinutes: number,
  ): void {
    // A Phase 3/4 presence override suspends the visual schedule: the
    // character walks to the override node and holds the override
    // activity until the override is cleared.
    if (rt.override) {
      if (rt.pathIdx < rt.path.length) {
        this.walkPath(rt, info, dtEff)
        return
      }
      if (rt.activity === 'walking') {
        this.applyOverrideArrival(rt, true)
      } else if (rt.activity !== rt.override.activity) {
        this.setActivity(rt, rt.override.activity, true)
      }
      return
    }
    // The schedule is suspended while the owner is walking to a custom point.
    if (rt.id !== 'owner' || rt.customTarget === null) {
      const idx = blockIndex(info.schedule, scheduleMinutes)
      if (idx !== rt.scheduleIdx) this.applyBlock(rt, info, scheduleMinutes, true)
    }
    if (rt.pathIdx < rt.path.length) {
      this.walkPath(rt, info, dtEff)
      return
    }
    if (rt.customTarget !== null) {
      this.walkCustom(rt, info, dtEff, scheduleMinutes)
      return
    }
    if (rt.activity === 'walking') {
      this.applyArrival(rt, info, true)
    }
  }

  private isSeated(rt: RuntimeState): boolean {
    return (
      rt.pose !== 'stand' &&
      rt.pathIdx >= rt.path.length &&
      rt.customTarget === null &&
      rt.activity !== 'walking'
    )
  }

  private separate(): void {
    const list = [...this.runtime.values()]
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i]
        const b = list[j]
        if (Math.abs(a.pos[1] - b.pos[1]) > 0.5) continue
        if (this.isSeated(a) || this.isSeated(b)) continue
        const dx = b.pos[0] - a.pos[0]
        const dz = b.pos[2] - a.pos[2]
        const dist = Math.hypot(dx, dz)
        if (dist >= SEPARATION_DIST) continue
        const ux = dist < 1e-6 ? 1 : dx / dist
        const uz = dist < 1e-6 ? 0 : dz / dist
        const push = (SEPARATION_DIST - dist) / 2
        const ax = a.pos[0] - ux * push
        const az = a.pos[2] - uz * push
        if (!collides(ax, az, a.pos[1], BODY_RADIUS)) a.pos = [ax, a.pos[1], az]
        const bx = b.pos[0] + ux * push
        const bz = b.pos[2] + uz * push
        if (!collides(bx, bz, b.pos[1], BODY_RADIUS)) b.pos = [bx, b.pos[1], bz]
      }
    }
  }

  tick(dtSeconds: number, worldMinutes: number, playing: boolean, speed: number): void {
    this.ensureInit()
    if (this.lastWorldMinutes === null) this.lastWorldMinutes = worldMinutes
    const delta = Math.max(0, worldMinutes - this.lastWorldMinutes)
    this.lastWorldMinutes = worldMinutes
    if (playing && delta > 0) {
      for (const rt of this.runtime.values()) {
        const key = `${rt.id}:${rt.activity}`
        this.activityMinutes[key] = (this.activityMinutes[key] ?? 0) + delta
      }
    }
    if (!playing) return
    // Substep so large wall-clock deltas (slow frames, background tabs) move
    // characters the full distance without tunneling through colliders.
    const dtTotal = Math.min(Math.max(dtSeconds, 0), 1) * Math.max(speed, 0.25)
    const steps = Math.max(1, Math.ceil(dtTotal / 0.05))
    const h = dtTotal / steps
    const scheduleMinutes = worldMinutes - DAY_START_MINUTES
    for (let s = 0; s < steps; s++) {
      for (const info of this.infos()) {
        const rt = this.runtime.get(info.id)
        if (rt) this.stepCharacter(rt, info, h, scheduleMinutes)
      }
    }
    this.separate()
  }

  setOwnerDestination(x: number, z: number, y: number): void {
    this.ensureInit()
    const rt = this.runtime.get('owner')
    if (!rt) return
    if (collides(x, z, y, BODY_RADIUS)) return
    const fromId = nearestWaypoint(rt.pos[0], rt.pos[2], rt.pos[1])
    const toId = nearestWaypoint(x, z, y)
    rt.customTarget = { x, z }
    rt.path = findPath(fromId, toId)
    rt.pathIdx = 0
    rt.pose = 'stand'
    rt.chair = null
    this.setActivity(rt, 'walking', true)
  }

  /** Phase 3/4 presence override (spec section 8): send a character to a
   *  waypoint and hold an activity there until clearOverride is called. */
  setOverride(id: string, override: PresenceOverride): void {
    this.ensureInit()
    const rt = this.runtime.get(id)
    const info = this.infos().find((i) => i.id === id)
    if (!rt || !info) return
    rt.override = override
    rt.label = override.label
    rt.pose = override.pose
    rt.chair = this.chairFor(override.pose, info)
    rt.customTarget = null
    rt.path = this.computeRoute(rt, override.nodeId)
    rt.pathIdx = 0
    this.setActivity(rt, 'walking', true)
  }

  /** Release a presence override; the character resumes its schedule on
   *  the next tick. */
  clearOverride(id: string): void {
    const rt = this.runtime.get(id)
    if (!rt || !rt.override) return
    rt.override = null
    rt.scheduleIdx = -1
    rt.pose = 'stand'
    rt.chair = null
    rt.path = []
    rt.pathIdx = 0
  }

  getSnapshots(): AgentSnapshot[] {
    this.ensureInit()
    const out: AgentSnapshot[] = []
    for (const info of this.infos()) {
      const rt = this.runtime.get(info.id)
      if (!rt) continue
      out.push({
        id: rt.id,
        activity: rt.activity,
        position: [rt.pos[0], rt.pos[1], rt.pos[2]],
        heading: rt.heading,
        label: rt.label,
        moving:
          rt.activity === 'walking' &&
          (rt.pathIdx < rt.path.length || rt.customTarget !== null),
      })
    }
    return out
  }

  getRuntime(id: string): RuntimeState | undefined {
    this.ensureInit()
    return this.runtime.get(id)
  }
}

export const simEngine = new SimEngine()

export function useSimSnapshot(): AgentSnapshot[] {
  const [snapshots, setSnapshots] = useState<AgentSnapshot[]>(() => simEngine.getSnapshots())
  useEffect(() => {
    const timer = setInterval(() => {
      setSnapshots(simEngine.getSnapshots())
    }, 200)
    return () => {
      clearInterval(timer)
    }
  }, [])
  return snapshots
}
