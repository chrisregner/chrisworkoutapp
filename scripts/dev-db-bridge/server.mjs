import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { WebSocketServer, WebSocket } from 'ws'
import { devInstanceConfig } from './config.mjs'

const DEFAULT_TIMEOUT_MS = 10_000
const MAX_REQUEST_BODY_BYTES = 64 * 1024

function json(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json' })
  response.end(JSON.stringify(body))
}

function errorBody(code, message) {
  return { error: { code, message } }
}

function isTrustedOrigin(origin, trustedOrigins) {
  return origin === undefined || trustedOrigins.has(origin)
}

export function createDevDbBridgeServer({
  host = devInstanceConfig.bridgeHost,
  port = devInstanceConfig.bridgePort,
  appPort = devInstanceConfig.appPort,
  requestTimeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const trustedOrigins = new Set([`http://localhost:${appPort}`, `http://127.0.0.1:${appPort}`])
  let browser = null
  const pending = new Map()
  const sockets = new Set()
  const wsServer = new WebSocketServer({ noServer: true })
  const httpServer = createServer(async (request, response) => {
    if (request.method !== 'POST' || request.url !== '/sql') {
      json(response, 404, errorBody('NOT_FOUND', 'Not found'))
      return
    }
    if (request.headers['content-type']?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      json(response, 400, errorBody('INVALID_REQUEST', 'Expected content-type application/json.'))
      return
    }
    if (!isTrustedOrigin(request.headers.origin, trustedOrigins)) {
      json(response, 400, errorBody('INVALID_REQUEST', 'Request origin is not trusted.'))
      return
    }
    let body
    try {
      const chunks = []
      let size = 0
      for await (const chunk of request) {
        size += chunk.length
        if (size > MAX_REQUEST_BODY_BYTES) {
          json(response, 400, errorBody('INVALID_REQUEST', 'Request body is too large.'))
          request.destroy()
          return
        }
        chunks.push(chunk)
      }
      body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    } catch {
      json(response, 400, errorBody('INVALID_REQUEST', 'Expected a JSON body containing SQL.'))
      return
    }
    if (!body || typeof body !== 'object' || typeof body.sql !== 'string' || body.sql.trim().length === 0) {
      json(response, 400, errorBody('INVALID_REQUEST', 'Expected a non-empty SQL string.'))
      return
    }
    if (!browser || browser.readyState !== WebSocket.OPEN) {
      json(response, 503, errorBody('NO_BROWSER_CONNECTED', 'No development app tab is connected.'))
      return
    }
    const requestId = randomUUID()
    const timeout = setTimeout(() => {
      if (response.writableEnded) return
      pending.delete(requestId)
      json(response, 504, errorBody('REQUEST_TIMEOUT', 'Live database request timed out.'))
    }, requestTimeoutMs)
    pending.set(requestId, { response, timeout })
    browser.send(JSON.stringify({ type: 'execute', requestId, sql: body.sql }))
  })

  httpServer.on('connection', socket => {
    sockets.add(socket)
    socket.once('close', () => sockets.delete(socket))
  })

  httpServer.on('upgrade', (request, socket, head) => {
    if (request.url !== '/browser' || !isTrustedOrigin(request.headers.origin, trustedOrigins)) {
      socket.destroy()
      return
    }
    wsServer.handleUpgrade(request, socket, head, ws => wsServer.emit('connection', ws, request))
  })

  wsServer.on('connection', socket => {
    if (browser) {
      socket.on('error', () => {})
      socket.close(1013, 'Only one development app tab may connect to the live database bridge.')
      return
    }
    browser = socket
    const settlePending = message => {
      for (const [requestId, current] of pending) {
        pending.delete(requestId)
        clearTimeout(current.timeout)
        json(current.response, 502, errorBody('BROWSER_DISCONNECTED', message))
      }
    }
    socket.on('message', raw => {
      let message
      try {
        message = JSON.parse(raw.toString())
      } catch {
        return
      }
      if (!message || typeof message !== 'object' || typeof message.requestId !== 'string') return
      const current = pending.get(message.requestId)
      if (!current) return
      if (message.type === 'result' && Array.isArray(message.statements)) {
        pending.delete(message.requestId)
        clearTimeout(current.timeout)
        json(current.response, 200, { statements: message.statements })
      } else if (message.type === 'error' && typeof message.message === 'string') {
        pending.delete(message.requestId)
        clearTimeout(current.timeout)
        json(current.response, 422, errorBody('SQL_EXECUTION_FAILED', message.message))
      }
    })
    socket.on('error', () => {
      settlePending('Live database browser tab disconnected.')
    })
    socket.once('close', () => {
      if (browser !== socket) return
      browser = null
      settlePending('Live database browser tab disconnected.')
    })
  })

  return {
    async listen() {
      await new Promise((resolve, reject) => {
        httpServer.once('error', reject)
        httpServer.listen(port, host, () => {
          httpServer.off('error', reject)
          resolve()
        })
      })
    },
    async close() {
      browser?.terminate()
      for (const [requestId, current] of pending) {
        pending.delete(requestId)
        clearTimeout(current.timeout)
        json(current.response, 502, errorBody('BROWSER_DISCONNECTED', 'Live database bridge stopped.'))
      }
      const httpClose = new Promise(resolve => httpServer.close(() => resolve()))
      for (const socket of sockets) socket.destroy()
      await httpClose
      await new Promise((resolve, reject) => {
        wsServer.close(error => error ? reject(error) : resolve())
      })
    },
    get httpUrl() {
      const address = httpServer.address()
      if (!address || typeof address === 'string') throw new Error('Bridge server is not listening')
      return `http://${host}:${address.port}`
    },
    get wsUrl() {
      return this.httpUrl.replace('http://', 'ws://')
    },
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createDevDbBridgeServer()
  await server.listen()
  console.log(`Live PGLite development bridge listening on ${server.httpUrl}`)
  const shutdown = async () => {
    await server.close()
    process.exit(0)
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
}
