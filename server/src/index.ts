import { timingSafeEqual } from 'node:crypto'
import http from 'node:http'
import { LLM_CONFIGURED, config, serverDir } from './config.js'
import { Engine, pingEvent, subscribeSse } from './engine.js'
import { ApiError } from './errors.js'
import { Store } from './store.js'
import { listFiles } from './tools.js'
import {
  parseActionItemInput,
  parseActionItemPatch,
  parseActivityInput,
  parseApproveInput,
  parseChatInput,
  parseLayoutInput,
  parseMeetingInput,
  parseTaskInput,
} from './validate.js'

/**
 * HTTP API for the Phase 3 orchestration service. Zero runtime
 * dependencies: node:http only. All responses are JSON, including
 * errors and unknown routes. The SSE stream sends ServerEvent objects
 * as `data:` lines; the browser EventSource reads them without an
 * event name, exactly as the client expects.
 */

const MAX_BODY_BYTES = 1024 * 1024

function corsHeaders(): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  }
}

function sendJson(
  res: http.ServerResponse,
  status: number,
  value: unknown,
): void {
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...corsHeaders(),
  })
  res.end(body)
}

function sendError(res: http.ServerResponse, error: unknown): void {
  if (error instanceof ApiError) {
    sendJson(res, error.status, error.toBody())
    return
  }
  console.error('Unhandled server error:', error instanceof Error ? error.message : error)
  sendJson(res, 500, { error: 'Terjadi kesalahan di server.' })
}

function readBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    let tooBig = false
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        tooBig = true
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (tooBig) {
        reject(new ApiError(413, 'Body terlalu besar.'))
        return
      }
      const text = Buffer.concat(chunks).toString('utf8').trim()
      if (text === '') {
        resolve(undefined)
        return
      }
      try {
        resolve(JSON.parse(text) as unknown)
      } catch {
        reject(new ApiError(400, 'Body JSON tidak valid.'))
      }
    })
    req.on('error', () => {
      reject(new ApiError(400, 'Body request tidak bisa dibaca.'))
    })
  })
}

function isAuthorized(req: http.IncomingMessage): boolean {
  if (config.apiKey === undefined) return true
  const header = req.headers.authorization
  if (header === undefined) return false
  const expected = `Bearer ${config.apiKey}`
  if (header.length !== expected.length) return false
  try {
    return timingSafeEqual(Buffer.from(header), Buffer.from(expected))
  } catch {
    return false
  }
}

function handleSse(req: http.IncomingMessage, res: http.ServerResponse): void {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    ...corsHeaders(),
  })
  res.write('retry: 5000\n\n')
  const send = (event: unknown): void => {
    if (!res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`)
  }
  send(pingEvent())
  const unsubscribe = subscribeSse((event) => send(event))
  const pingTimer = setInterval(() => send(pingEvent()), 15000)
  const cleanup = (): void => {
    clearInterval(pingTimer)
    unsubscribe()
  }
  req.on('close', cleanup)
  res.on('close', cleanup)
}

async function route(
  engine: Engine,
  store: Store,
  req: http.IncomingMessage,
  res: http.ServerResponse,
): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const segments = url.pathname.split('/').filter((part) => part !== '')
  const method = req.method ?? 'GET'

  if (method === 'OPTIONS') {
    res.writeHead(204, corsHeaders())
    res.end()
    return
  }

  if (!isAuthorized(req)) {
    throw new ApiError(401, 'Kunci API tidak valid atau tidak dikirim.')
  }

  if (segments[0] !== 'api') {
    throw new ApiError(404, 'Rute tidak ditemukan.')
  }

  // GET /api/status
  if (segments.length === 2 && segments[1] === 'status' && method === 'GET') {
    sendJson(res, 200, engine.status())
    return
  }

  // GET /api/events (SSE)
  if (segments.length === 2 && segments[1] === 'events' && method === 'GET') {
    handleSse(req, res)
    return
  }

  // GET /api/tasks, POST /api/tasks
  if (segments.length === 2 && segments[1] === 'tasks') {
    if (method === 'GET') {
      sendJson(res, 200, engine.listTasks())
      return
    }
    if (method === 'POST') {
      const input = parseTaskInput(await readBody(req))
      sendJson(res, 201, engine.createTask(input))
      return
    }
  }

  // POST /api/chat
  if (segments.length === 2 && segments[1] === 'chat' && method === 'POST') {
    const input = parseChatInput(await readBody(req))
    const response = await engine.sendChat(input.agentId, input.message, input.history)
    sendJson(res, 200, response)
    return
  }

  // GET /api/meetings, POST /api/meetings
  if (segments.length === 2 && segments[1] === 'meetings') {
    if (method === 'GET') {
      sendJson(res, 200, engine.listMeetings())
      return
    }
    if (method === 'POST') {
      const input = parseMeetingInput(await readBody(req))
      sendJson(res, 201, engine.createMeeting(input))
      return
    }
  }

  // GET /api/layout, PUT /api/layout
  if (segments.length === 2 && segments[1] === 'layout') {
    if (method === 'GET') {
      sendJson(res, 200, engine.getLayout())
      return
    }
    if (method === 'PUT') {
      const props = parseLayoutInput(await readBody(req))
      sendJson(res, 200, engine.saveLayout(props))
      return
    }
  }

  // GET /api/analytics
  if (segments.length === 2 && segments[1] === 'analytics' && method === 'GET') {
    sendJson(res, 200, engine.analytics())
    return
  }

  // POST /api/analytics/activity
  if (
    segments.length === 3 &&
    segments[1] === 'analytics' &&
    segments[2] === 'activity' &&
    method === 'POST'
  ) {
    const minutes = parseActivityInput(await readBody(req))
    for (const [key, value] of Object.entries(minutes)) {
      // Merge by max, the same rule the client applies locally: the
      // stored value is the highest cumulative total reported so far.
      store.state.activityMinutes[key] = Math.max(store.state.activityMinutes[key] ?? 0, value)
    }
    await store.save()
    sendJson(res, 200, engine.analytics())
    return
  }

  // Task item routes: /api/tasks/:id[/run|pause|resume|cancel|retry|approve|artifact]
  if (segments.length >= 3 && segments[1] === 'tasks') {
    const id = decodeURIComponent(segments[2])
    if (segments.length === 3 && method === 'GET') {
      sendJson(res, 200, engine.getTask(id))
      return
    }
    if (segments.length === 4 && segments[3] === 'artifact' && method === 'GET') {
      sendJson(res, 200, engine.getArtifact(id))
      return
    }
    if (segments.length === 4 && method === 'POST') {
      const action = segments[3]
      if (action === 'run') {
        sendJson(res, 200, engine.runTask(id))
        return
      }
      if (action === 'pause') {
        sendJson(res, 200, engine.pauseTask(id))
        return
      }
      if (action === 'resume') {
        sendJson(res, 200, engine.resumeTask(id))
        return
      }
      if (action === 'cancel') {
        sendJson(res, 200, engine.cancelTask(id))
        return
      }
      if (action === 'retry') {
        sendJson(res, 200, engine.retryTask(id))
        return
      }
      if (action === 'approve') {
        const input = parseApproveInput(await readBody(req))
        sendJson(res, 200, engine.approveTask(id, input.approvedBy))
        return
      }
    }
  }

  // Meeting item routes
  if (segments.length >= 3 && segments[1] === 'meetings') {
    const id = decodeURIComponent(segments[2])
    if (segments.length === 3 && method === 'GET') {
      sendJson(res, 200, engine.getMeeting(id))
      return
    }
    if (segments.length === 4 && method === 'POST') {
      if (segments[3] === 'start') {
        sendJson(res, 200, engine.startMeeting(id))
        return
      }
      if (segments[3] === 'end') {
        sendJson(res, 200, await engine.endMeeting(id))
        return
      }
      if (segments[3] === 'action-items') {
        const input = parseActionItemInput(await readBody(req))
        sendJson(res, 201, engine.addActionItem(id, input.title, input.assigneeId))
        return
      }
    }
    if (
      segments.length === 5 &&
      segments[3] === 'action-items' &&
      method === 'PATCH'
    ) {
      const itemId = decodeURIComponent(segments[4])
      const patch = parseActionItemPatch(await readBody(req))
      sendJson(res, 200, engine.setActionItem(id, itemId, patch))
      return
    }
  }

  throw new ApiError(404, 'Rute tidak ditemukan.')
}

function main(): void {
  const store = new Store(config.dataFile)
  store.load()
  const engine = new Engine(store)
  engine.start()
  void store.save()

  const server = http.createServer((req, res) => {
    route(engine, store, req, res).catch((error: unknown) => {
      if (!res.writableEnded) sendError(res, error)
    })
  })

  try {
    const entries = listFiles()
    console.log(`Workspace berisi ${entries.length} entri, dibatasi ke direktori server.`)
  } catch (error) {
    console.warn(
      `Workspace tidak bisa dibaca: ${error instanceof Error ? error.message : 'error tidak dikenal'}`,
    )
  }
  server.listen(config.port, config.host, () => {
    console.log(`AAC server berjalan di http://${config.host}:${config.port}`)
    console.log(`Mode: ${LLM_CONFIGURED ? 'live' : 'simulated'} (tanpa kunci LLM, tidak ada panggilan jaringan model)`)
    if (LLM_CONFIGURED) {
      console.log(`Provider: ${config.llmProvider}, model: ${config.llmModel}`)
    }
    console.log(`File data: ${config.dataFile}`)
    console.log(`Direktori server: ${serverDir()}`)
    console.log(
      config.apiKey !== undefined
        ? 'Auth: API_KEY aktif, setiap rute /api butuh header Authorization Bearer.'
        : 'Auth: API_KEY tidak diset, tidak ada auth. Batasi akses jaringan untuk deployment nyata.',
    )
  })

  const shutdown = (): void => {
    engine.stop()
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), 2000)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

main()
