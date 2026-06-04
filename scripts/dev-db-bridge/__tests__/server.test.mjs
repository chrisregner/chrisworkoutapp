import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { execFile } from 'node:child_process'
import { connect } from 'node:net'
import { promisify } from 'node:util'
import { afterEach, describe, it } from 'node:test'
import WebSocket from 'ws'
import { createDevDbBridgeServer } from '../server.mjs'

const execFileAsync = promisify(execFile)

const servers = []

afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => server.close()))
})

async function startServer(options = {}) {
  const server = createDevDbBridgeServer({ host: '127.0.0.1', port: 0, ...options })
  await server.listen()
  servers.push(server)
  return server
}

async function connectBrowser(server, options) {
  const socket = new WebSocket(`${server.wsUrl}/browser`, options)
  await new Promise((resolve, reject) => {
    socket.once('open', resolve)
    socket.once('error', reject)
  })
  return socket
}

async function connectUnresponsiveBrowser(server) {
  const { hostname, port } = new URL(server.httpUrl)
  const socket = connect({ host: hostname, port: Number(port) })
  await new Promise((resolve, reject) => {
    socket.once('connect', resolve)
    socket.once('error', reject)
  })
  socket.write([
    'GET /browser HTTP/1.1',
    `Host: ${hostname}:${port}`,
    'Connection: Upgrade',
    'Upgrade: websocket',
    'Sec-WebSocket-Version: 13',
    `Sec-WebSocket-Key: ${randomBytes(16).toString('base64')}`,
    '',
    '',
  ].join('\r\n'))
  const response = await new Promise((resolve, reject) => {
    socket.once('data', raw => resolve(raw.toString()))
    socket.once('error', reject)
  })
  assert.match(response, /^HTTP\/1\.1 101 Switching Protocols/)
  return socket
}

async function connectIncompleteSqlRequest(server) {
  const { hostname, port } = new URL(server.httpUrl)
  const socket = connect({ host: hostname, port: Number(port) })
  await new Promise((resolve, reject) => {
    socket.once('connect', resolve)
    socket.once('error', reject)
  })
  socket.write([
    'POST /sql HTTP/1.1',
    `Host: ${hostname}:${port}`,
    'Content-Type: application/json',
    'Content-Length: 100',
    '',
    '{"sql":"SELECT',
  ].join('\r\n'))
  await new Promise(resolve => setTimeout(resolve, 10))
  return socket
}

function postSql(server, sql, headers = { 'content-type': 'application/json' }) {
  return fetch(`${server.httpUrl}/sql`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ sql }),
  })
}

describe('server.mjs', () => {
  it('can be imported when process.argv[1] is absent', async () => {
    const serverUrl = new URL('../server.mjs', import.meta.url).href
    await execFileAsync(process.execPath, [
      '--input-type=module',
      '--eval',
      `await import(${JSON.stringify(serverUrl)})`,
    ])
  })
})

describe('createDevDbBridgeServer', () => {
  it('closes promptly when an attached browser does not answer the close handshake', async () => {
    const server = await startServer()
    const browser = await connectUnresponsiveBrowser(server)
    servers.splice(servers.indexOf(server), 1)
    const closePromise = server.close()
    const result = await Promise.race([
      closePromise.then(() => 'closed'),
      new Promise(resolve => setTimeout(() => resolve('timeout'), 300)),
    ])
    browser.destroy()
    await closePromise

    assert.equal(result, 'closed')
  })

  it('closes promptly when an HTTP client leaves a request body incomplete', async () => {
    const server = await startServer()
    const client = await connectIncompleteSqlRequest(server)
    servers.splice(servers.indexOf(server), 1)
    const closePromise = server.close()
    const result = await Promise.race([
      closePromise.then(() => 'closed'),
      new Promise(resolve => setTimeout(() => resolve('timeout'), 300)),
    ])
    client.destroy()
    await closePromise

    assert.equal(result, 'closed')
  })

  it('forwards CLI SQL to the browser and returns structured statements', async () => {
    const server = await startServer()
    const browser = await connectBrowser(server)
    browser.once('message', raw => {
      const request = JSON.parse(raw.toString())
      assert.equal(request.sql, 'SELECT 1 AS n')
      browser.send(JSON.stringify({
        type: 'result',
        requestId: request.requestId,
        statements: [{ rows: [{ n: 1 }], fields: [{ name: 'n', dataTypeID: 23 }], affectedRows: 0 }],
      }))
    })

    const response = await fetch(`${server.httpUrl}/sql`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sql: 'SELECT 1 AS n' }),
    })

    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), {
      statements: [{ rows: [{ n: 1 }], fields: [{ name: 'n', dataTypeID: 23 }], affectedRows: 0 }],
    })
    browser.close()
  })

  it('ignores malformed browser frames while SQL is pending', async () => {
    const server = await startServer()
    const browser = await connectBrowser(server)
    browser.once('message', raw => {
      const request = JSON.parse(raw.toString())
      browser.send('null')
      browser.send(JSON.stringify({
        type: 'result',
        requestId: request.requestId,
        statements: [{ rows: [{ n: 1 }], fields: [{ name: 'n', dataTypeID: 23 }], affectedRows: 0 }],
      }))
    })

    const response = await fetch(`${server.httpUrl}/sql`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sql: 'SELECT 1 AS n' }),
    })

    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), {
      statements: [{ rows: [{ n: 1 }], fields: [{ name: 'n', dataTypeID: 23 }], affectedRows: 0 }],
    })
    browser.close()
  })

  it('rejects CLI SQL when no browser tab is connected', async () => {
    const server = await startServer()
    const response = await fetch(`${server.httpUrl}/sql`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sql: 'SELECT 1' }),
    })

    assert.equal(response.status, 503)
    assert.equal((await response.json()).error.code, 'NO_BROWSER_CONNECTED')
  })

  it('requires JSON content type for CLI SQL', async () => {
    const server = await startServer()
    const response = await fetch(`${server.httpUrl}/sql`, {
      method: 'POST',
      body: JSON.stringify({ sql: 'SELECT 1' }),
    })

    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), {
      error: { code: 'INVALID_REQUEST', message: 'Expected content-type application/json.' },
    })
  })

  it('rejects CLI SQL from untrusted browser origins', async () => {
    const server = await startServer()
    const response = await postSql(server, 'SELECT 1', {
      'content-type': 'application/json',
      origin: 'https://attacker.example',
    })

    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), {
      error: { code: 'INVALID_REQUEST', message: 'Request origin is not trusted.' },
    })
  })

  it('allows JSON charset suffixes and trusted local browser origins', async () => {
    const server = await startServer({ appPort: 5173 })
    const browser = await connectBrowser(server)
    browser.once('message', raw => {
      const request = JSON.parse(raw.toString())
      browser.send(JSON.stringify({ type: 'result', requestId: request.requestId, statements: [] }))
    })

    const response = await postSql(server, 'SELECT 1', {
      'content-type': 'application/json; charset=utf-8',
      origin: 'http://localhost:5173',
    })

    assert.equal(response.status, 200)
    browser.close()
  })

  it('derives trusted local browser origins from the configured app port', async () => {
    const server = await startServer({ appPort: 5183 })
    const browser = await connectBrowser(server, { origin: 'http://127.0.0.1:5183' })
    browser.once('message', raw => {
      const request = JSON.parse(raw.toString())
      browser.send(JSON.stringify({ type: 'result', requestId: request.requestId, statements: [] }))
    })

    const response = await postSql(server, 'SELECT 1', {
      'content-type': 'application/json',
      origin: 'http://localhost:5183',
    })

    assert.equal(response.status, 200)
    browser.close()
  })

  it('rejects malformed CLI request bodies', async () => {
    const server = await startServer()
    const response = await fetch(`${server.httpUrl}/sql`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: 'null',
    })

    assert.equal(response.status, 400)
    assert.equal((await response.json()).error.code, 'INVALID_REQUEST')
  })

  it('rejects oversized CLI request bodies without forwarding them', async () => {
    const server = await startServer()
    const browser = await connectBrowser(server)
    let forwarded = false
    browser.once('message', () => {
      forwarded = true
    })
    const response = await postSql(server, 'x'.repeat(70_000))

    assert.equal(response.status, 400)
    assert.equal((await response.json()).error.code, 'INVALID_REQUEST')
    await new Promise(resolve => setTimeout(resolve, 10))
    assert.equal(forwarded, false)
    browser.close()
  })

  it('rejects untrusted browser socket origins without attaching them', async () => {
    const server = await startServer({ appPort: 5173 })
    const untrusted = new WebSocket(`${server.wsUrl}/browser`, {
      origin: 'https://attacker.example',
    })
    await new Promise(resolve => {
      untrusted.once('error', resolve)
      untrusted.once('close', resolve)
    })
    const browser = await connectBrowser(server, { origin: 'http://127.0.0.1:5173' })
    browser.once('message', raw => {
      const request = JSON.parse(raw.toString())
      browser.send(JSON.stringify({ type: 'result', requestId: request.requestId, statements: [] }))
    })

    const response = await postSql(server, 'SELECT 1')

    assert.equal(response.status, 200)
    browser.close()
  })

  it('rejects a second browser tab with a clear close reason', async () => {
    const server = await startServer()
    const first = await connectBrowser(server)
    const second = new WebSocket(`${server.wsUrl}/browser`)
    const [code, reason] = await new Promise(resolve => {
      second.once('close', (closeCode, closeReason) => resolve([closeCode, closeReason.toString()]))
    })

    assert.equal(code, 1013)
    assert.equal(reason, 'Only one development app tab may connect to the live database bridge.')
    first.close()
  })

  it('contains protocol errors from a rejected second browser tab', async () => {
    const server = await startServer()
    const first = await connectBrowser(server)
    const second = new WebSocket(`${server.wsUrl}/browser`)
    const [code, reason] = await new Promise(resolve => {
      second.once('open', () => {
        second._socket.write(Buffer.from([0x83, 0x00]))
      })
      second.once('close', (closeCode, closeReason) => resolve([closeCode, closeReason.toString()]))
    })

    assert.equal(code, 1013)
    assert.equal(reason, 'Only one development app tab may connect to the live database bridge.')
    first.close()
  })

  it('rejects a second browser tab while the first socket is closing', async () => {
    const server = await startServer()
    const first = await connectBrowser(server)
    first.close()
    const second = new WebSocket(`${server.wsUrl}/browser`)
    const [code, reason] = await new Promise(resolve => {
      second.once('close', (closeCode, closeReason) => resolve([closeCode, closeReason.toString()]))
    })

    assert.equal(code, 1013)
    assert.equal(reason, 'Only one development app tab may connect to the live database bridge.')
  })

  it('rejects pending SQL when the browser disconnects', async () => {
    const server = await startServer()
    const browser = await connectBrowser(server)
    browser.once('message', () => browser.close())
    const response = await fetch(`${server.httpUrl}/sql`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sql: 'SELECT pg_sleep(10)' }),
    })

    assert.equal(response.status, 502)
    assert.equal((await response.json()).error.code, 'BROWSER_DISCONNECTED')
  })

  it('rejects pending SQL when the browser socket has a protocol error', async () => {
    const server = await startServer()
    const browser = await connectBrowser(server)
    browser.once('message', () => {
      browser._socket.write(Buffer.from([0x83, 0x00]))
    })
    const response = await postSql(server, 'SELECT pg_sleep(10)')

    assert.equal(response.status, 502)
    assert.equal((await response.json()).error.code, 'BROWSER_DISCONNECTED')
  })

  it('times out abandoned SQL requests', async () => {
    const server = await startServer({ requestTimeoutMs: 20 })
    const browser = await connectBrowser(server)
    const response = await fetch(`${server.httpUrl}/sql`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sql: 'SELECT pg_sleep(10)' }),
    })

    assert.equal(response.status, 504)
    assert.equal((await response.json()).error.code, 'REQUEST_TIMEOUT')
    browser.close()
  })

  it('returns browser SQL errors to the CLI caller', async () => {
    const server = await startServer()
    const browser = await connectBrowser(server)
    browser.once('message', raw => {
      const request = JSON.parse(raw.toString())
      browser.send(JSON.stringify({
        type: 'error',
        requestId: request.requestId,
        message: 'relation "missing_table" does not exist',
      }))
    })
    const response = await fetch(`${server.httpUrl}/sql`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sql: 'SELECT * FROM missing_table' }),
    })

    assert.equal(response.status, 422)
    assert.deepEqual(await response.json(), {
      error: { code: 'SQL_EXECUTION_FAILED', message: 'relation "missing_table" does not exist' },
    })
    browser.close()
  })
})
