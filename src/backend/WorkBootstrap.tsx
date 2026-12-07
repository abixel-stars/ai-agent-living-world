import { useEffect } from 'react'
import { ensureStarted, stopWork } from './orchestrator'

/** Starts the Phase 3/4/6 work layer once the authenticated shell mounts:
 *  probes the orchestration service, loads tasks, meetings, and layout,
 *  and subscribes to live events. Renders nothing. */
export function WorkBootstrap(): null {
  useEffect(() => {
    void ensureStarted()
    return () => {
      stopWork()
    }
  }, [])
  return null
}

export default WorkBootstrap
