# Live PGLite Development Bridge Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add localhost-only development tooling that lets `pnpm db:sql "..."` and `pnpm db:exec ./file.sql` execute unrestricted SQL against the browser tab's live `idb://chrisworkoutapp` PGLite instance.

**Architecture:** A standalone Node server binds `127.0.0.1:5174`, accepts one browser WebSocket client, and exposes a local HTTP endpoint for CLI SQL requests. A development-gated browser client attaches after `getDb()` resolves and executes requests through `db.$client.exec`; the CLI remains an operator tool outside domain constructors, repositories, application services, and TanStack Query. `DbProvider` shows a warning only while the direct-SQL bridge is connected.

**Tech Stack:** Node.js ESM, `node:http`, `ws`, browser `WebSocket`, PGLite `exec`, React, Mantine, Vitest, Node's built-in test runner

---

## Scope Check

This is one coherent development-tooling increment. It deliberately does not add repository validation, cache invalidation, snapshot recovery, JSON CLI output, Postgres wire-protocol support, or remote access.

The bridge is designed for the repository's direct `pnpm dev` workflow. Because the server must bind only `127.0.0.1`, a containerized Vite process cannot expose the bridge to a host browser without weakening that containment rule. Keep Docker bridge support out of this increment; document that live SQL tooling must be run with host-local `pnpm dev`.

## File Structure

### Create

- `scripts/dev-db-bridge/server.mjs` - Loopback HTTP/WebSocket bridge server, request correlation, timeout handling, and single-browser enforcement.
- `scripts/dev-db-bridge/cli.mjs` - `db:sql` / `db:exec` argument handling, file loading, HTTP request, terminal table formatting, and actionable errors.
- `scripts/dev-db-bridge/__tests__/server.test.mjs` - Real loopback HTTP/WebSocket integration tests for forwarding and server error paths.
- `scripts/dev-db-bridge/__tests__/cli.test.mjs` - CLI tests through injected IO functions; no mocking library.
- `src/ui/devDbBridge/connectDevDbBridge.ts` - Development-gated browser WebSocket client that executes SQL against the supplied PGLite client.
- `src/ui/devDbBridge/DevDbBridgeWarning.tsx` - Development-only connected-state warning text.
- `src/ui/devDbBridge/__tests__/connectDevDbBridge.test.ts` - Browser-client protocol tests with a small in-memory socket test double.
- `src/ui/devDbBridge/__tests__/DevDbBridgeWarning.test.tsx` - User-visible warning regression test.

### Modify

- `package.json` - Add `ws`, `concurrently`, bridge scripts, and bridge test script; start server beside Vite in `pnpm dev`.
- `pnpm-lock.yaml` - Regenerate with `pnpm install`.
- `src/ui/providers/DbProvider.tsx` - Attach the bridge only for the live runtime DB and render the warning while connected.

## Protocol Contract

Keep the protocol intentionally small and structured so a later CLI `--json` flag does not require a transport change.

Browser request:

```json
{
  "type": "execute",
  "requestId": "generated-id",
  "sql": "SELECT * FROM equipment_defs"
}
```

Browser success:

```json
{
  "type": "result",
  "requestId": "generated-id",
  "statements": [
    {
      "rows": [{ "name": "Barbell" }],
      "fields": [{ "name": "name", "dataTypeID": 25 }],
      "affectedRows": 0
    }
  ]
}
```

Browser SQL failure:

```json
{
  "type": "error",
  "requestId": "generated-id",
  "message": "relation \"missing_table\" does not exist"
}
```

CLI request:

```json
{
  "sql": "SELECT * FROM equipment_defs"
}
```

CLI response uses the browser success shape without `type` and `requestId`:

```json
{
  "statements": [
    {
      "rows": [{ "name": "Barbell" }],
      "fields": [{ "name": "name", "dataTypeID": 25 }],
      "affectedRows": 0
    }
  ]
}
```

Use these HTTP statuses and stable error codes:

| Status | Code | Meaning |
| --- | --- | --- |
| `400` | `INVALID_REQUEST` | CLI request body is malformed |
| `422` | `SQL_EXECUTION_FAILED` | Browser returned a PostgreSQL/PGLite error |
| `502` | `BROWSER_DISCONNECTED` | Browser closed while a query was pending |
| `503` | `NO_BROWSER_CONNECTED` | Server is running but no app tab is attached |
| `504` | `REQUEST_TIMEOUT` | Browser never completed the forwarded request |

## Task 1: Install Bridge Tooling And Add Scripts

**Files:**
- Modify: `package.json`
- Modify: `pnpm-lock.yaml`

- [ ] **Step 1: Install the Node tooling dependencies**

Run:

```bash
pnpm add -D concurrently ws
```

Expected: `package.json` gains `concurrently` and `ws` under `devDependencies`, and `pnpm-lock.yaml` is updated.

- [ ] **Step 2: Add repository scripts**

Update `package.json` scripts to include:

```json
{
  "scripts": {
    "dev": "concurrently --kill-others --success first --names bridge,vite \"node scripts/dev-db-bridge/server.mjs\" \"vite --host 0.0.0.0\"",
    "build": "tsc -b && vite build",
    "preview": "vite preview --host 0.0.0.0",
    "typecheck": "tsc -b --noEmit",
    "test": "vitest run && pnpm test:dev-db-bridge",
    "test:watch": "vitest",
    "test:dev-db-bridge": "node --test scripts/dev-db-bridge/__tests__/*.test.mjs",
    "db:generate": "drizzle-kit generate",
    "db:sql": "node scripts/dev-db-bridge/cli.mjs sql",
    "db:exec": "node scripts/dev-db-bridge/cli.mjs exec"
  }
}
```

- [ ] **Step 3: Verify package metadata**

Run:

```bash
pnpm install --frozen-lockfile
```

Expected: PASS with no lockfile changes after the install.

- [ ] **Step 4: Commit**

```bash
git add package.json pnpm-lock.yaml
git commit -m "chore: add dev database bridge tooling"
```

## Task 2: Implement The Loopback Bridge Server With TDD

**Files:**
- Create: `scripts/dev-db-bridge/server.mjs`
- Create: `scripts/dev-db-bridge/__tests__/server.test.mjs`

- [ ] **Step 1: Write failing server integration tests**

Create `scripts/dev-db-bridge/__tests__/server.test.mjs`. Use real ephemeral loopback ports, real HTTP requests, and real `ws` clients. Cover these exact behaviors:

```js
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import WebSocket from 'ws'
import { createDevDbBridgeServer } from '../server.mjs'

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

async function connectBrowser(server) {
  const socket = new WebSocket(`${server.wsUrl}/browser`)
  await new Promise((resolve, reject) => {
    socket.once('open', resolve)
    socket.once('error', reject)
  })
  return socket
}

describe('createDevDbBridgeServer', () => {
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
```

Fill each compact test body using the same real-server pattern shown in the first test. For the second-browser test, await its `close` event and assert code `1013` and reason `Only one development app tab may connect to the live database bridge.`.

- [ ] **Step 2: Run server tests to verify they fail**

Run:

```bash
node --test scripts/dev-db-bridge/__tests__/server.test.mjs
```

Expected: FAIL because `../server.mjs` does not exist.

- [ ] **Step 3: Implement the bridge server**

Create `scripts/dev-db-bridge/server.mjs` with:

```js
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { WebSocketServer, WebSocket } from 'ws'

const DEFAULT_HOST = '127.0.0.1'
const DEFAULT_PORT = 5174
const DEFAULT_TIMEOUT_MS = 10_000

function json(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json' })
  response.end(JSON.stringify(body))
}

function errorBody(code, message) {
  return { error: { code, message } }
}

export function createDevDbBridgeServer({
  host = DEFAULT_HOST,
  port = DEFAULT_PORT,
  requestTimeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  let browser = null
  const pending = new Map()
  const wsServer = new WebSocketServer({ noServer: true })
  const httpServer = createServer(async (request, response) => {
    if (request.method !== 'POST' || request.url !== '/sql') {
      json(response, 404, errorBody('NOT_FOUND', 'Not found'))
      return
    }
    let body
    try {
      const chunks = []
      for await (const chunk of request) chunks.push(chunk)
      body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    } catch {
      json(response, 400, errorBody('INVALID_REQUEST', 'Expected a JSON body containing SQL.'))
      return
    }
    if (typeof body.sql !== 'string' || body.sql.trim().length === 0) {
      json(response, 400, errorBody('INVALID_REQUEST', 'Expected a non-empty SQL string.'))
      return
    }
    if (!browser || browser.readyState !== WebSocket.OPEN) {
      json(response, 503, errorBody('NO_BROWSER_CONNECTED', 'No development app tab is connected.'))
      return
    }
    const requestId = randomUUID()
    const timeout = setTimeout(() => {
      pending.delete(requestId)
      json(response, 504, errorBody('REQUEST_TIMEOUT', 'Live database request timed out.'))
    }, requestTimeoutMs)
    pending.set(requestId, { response, timeout })
    browser.send(JSON.stringify({ type: 'execute', requestId, sql: body.sql }))
  })

  httpServer.on('upgrade', (request, socket, head) => {
    if (request.url !== '/browser') {
      socket.destroy()
      return
    }
    wsServer.handleUpgrade(request, socket, head, ws => wsServer.emit('connection', ws, request))
  })

  wsServer.on('connection', socket => {
    if (browser?.readyState === WebSocket.OPEN) {
      socket.close(1013, 'Only one development app tab may connect to the live database bridge.')
      return
    }
    browser = socket
    socket.on('message', raw => {
      let message
      try {
        message = JSON.parse(raw.toString())
      } catch {
        return
      }
      if (typeof message.requestId !== 'string') return
      const current = pending.get(message.requestId)
      if (!current) return
      pending.delete(message.requestId)
      clearTimeout(current.timeout)
      if (message.type === 'result' && Array.isArray(message.statements)) {
        json(current.response, 200, { statements: message.statements })
      } else if (message.type === 'error' && typeof message.message === 'string') {
        json(current.response, 422, errorBody('SQL_EXECUTION_FAILED', message.message))
      }
    })
    socket.once('close', () => {
      if (browser !== socket) return
      browser = null
      for (const [requestId, current] of pending) {
        pending.delete(requestId)
        clearTimeout(current.timeout)
        json(current.response, 502, errorBody('BROWSER_DISCONNECTED', 'Live database browser tab disconnected.'))
      }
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
      browser?.close()
      for (const [requestId, current] of pending) {
        pending.delete(requestId)
        clearTimeout(current.timeout)
        json(current.response, 502, errorBody('BROWSER_DISCONNECTED', 'Live database bridge stopped.'))
      }
      await new Promise(resolve => httpServer.close(() => resolve()))
      wsServer.close()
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

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const server = createDevDbBridgeServer()
  await server.listen()
  console.log('Live PGLite development bridge listening on http://127.0.0.1:5174')
  const shutdown = async () => {
    await server.close()
    process.exit(0)
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
}
```

Store each pending request as `{ response, timeout }`; always `clearTimeout(timeout)` when settling it. Require `typeof body.sql === 'string' && body.sql.trim().length > 0`. Ignore browser messages with unknown `requestId` so a stale result cannot settle another request.

- [ ] **Step 4: Run server tests**

Run:

```bash
node --test scripts/dev-db-bridge/__tests__/server.test.mjs
```

Expected: PASS for forwarding, absent browser, second tab rejection, disconnect, timeout, and SQL failure.

- [ ] **Step 5: Commit**

```bash
git add scripts/dev-db-bridge/server.mjs scripts/dev-db-bridge/__tests__/server.test.mjs
git commit -m "feat: add live database bridge server"
```

## Task 3: Implement The Repository CLI With TDD

**Files:**
- Create: `scripts/dev-db-bridge/cli.mjs`
- Create: `scripts/dev-db-bridge/__tests__/cli.test.mjs`

- [ ] **Step 1: Write failing CLI tests**

Create `scripts/dev-db-bridge/__tests__/cli.test.mjs`. Test the exported `runCli` function with injected `fetchImpl`, `readFileImpl`, `stdout`, and `stderr` functions. This is a small test double at an IO boundary, not a mocking library.

```js
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { runCli } from '../cli.mjs'

function capture() {
  let text = ''
  return { write: chunk => { text += chunk }, read: () => text }
}

describe('runCli', () => {
  it('sends inline SQL and prints tabular rows', async () => {
    const stdout = capture()
    let requestBody
    const code = await runCli({
      args: ['sql', 'SELECT 1 AS n'],
      fetchImpl: async (_url, init) => {
        requestBody = JSON.parse(init.body)
        return Response.json({ statements: [{ rows: [{ n: 1 }], fields: [{ name: 'n', dataTypeID: 23 }], affectedRows: 0 }] })
      },
      stdout,
      stderr: capture(),
    })
    assert.deepEqual(requestBody, { sql: 'SELECT 1 AS n' })
    assert.match(stdout.read(), /n/)
    assert.match(stdout.read(), /1/)
    assert.equal(code, 0)
  })

  it('loads SQL from a file for exec mode', async () => {
    let requestBody
    const code = await runCli({
      args: ['exec', './fix.sql'],
      readFileImpl: async path => {
        assert.equal(path, './fix.sql')
        return 'UPDATE equipment_defs SET name = name'
      },
      fetchImpl: async (_url, init) => {
        requestBody = JSON.parse(init.body)
        return Response.json({ statements: [{ rows: [], fields: [], affectedRows: 2 }] })
      },
      stdout: capture(),
      stderr: capture(),
    })
    assert.deepEqual(requestBody, { sql: 'UPDATE equipment_defs SET name = name' })
    assert.equal(code, 0)
  })

  it('prints an actionable unavailable-server error and exits non-zero', async () => {
    const stderr = capture()
    const code = await runCli({
      args: ['sql', 'SELECT 1'],
      fetchImpl: async () => { throw new TypeError('fetch failed') },
      stdout: capture(),
      stderr,
    })
    assert.match(stderr.read(), /Live database bridge is unavailable/)
    assert.equal(code, 1)
  })

  it('prints the server SQL error and exits non-zero', async () => {
    const stderr = capture()
    const code = await runCli({
      args: ['sql', 'SELECT * FROM missing_table'],
      fetchImpl: async () => new Response(JSON.stringify({
        error: { code: 'SQL_EXECUTION_FAILED', message: 'relation "missing_table" does not exist' },
      }), { status: 422, headers: { 'content-type': 'application/json' } }),
      stdout: capture(),
      stderr,
    })
    assert.match(stderr.read(), /SQL execution failed: relation "missing_table" does not exist/)
    assert.equal(code, 1)
  })

  it('prints an actionable missing-file error and exits non-zero', async () => {
    const stderr = capture()
    const code = await runCli({
      args: ['exec', './missing.sql'],
      readFileImpl: async () => { throw new Error('ENOENT') },
      stdout: capture(),
      stderr,
    })
    assert.match(stderr.read(), /Could not read SQL file "\.\/missing\.sql": ENOENT/)
    assert.equal(code, 1)
  })

  it('prints affected-row summaries for writes', async () => {
    const stdout = capture()
    const code = await runCli({
      args: ['sql', 'UPDATE equipment_defs SET name = name'],
      fetchImpl: async () => Response.json({ statements: [{ rows: [], fields: [], affectedRows: 1 }] }),
      stdout,
      stderr: capture(),
    })
    assert.match(stdout.read(), /1 row affected/)
    assert.equal(code, 0)
  })
})
```

Use `new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })` for non-`200` responses.

- [ ] **Step 2: Run CLI tests to verify they fail**

Run:

```bash
node --test scripts/dev-db-bridge/__tests__/cli.test.mjs
```

Expected: FAIL because `../cli.mjs` does not exist.

- [ ] **Step 3: Implement CLI parsing, HTTP transport, and output**

Create `scripts/dev-db-bridge/cli.mjs`:

```js
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const BRIDGE_SQL_URL = 'http://127.0.0.1:5174/sql'

export async function runCli({
  args,
  fetchImpl = fetch,
  readFileImpl = readFile,
  stdout = process.stdout,
  stderr = process.stderr,
}) {
  const [mode, ...rest] = args
  let sql
  if (mode === 'sql' && rest.length > 0) {
    sql = rest.join(' ')
  } else if (mode === 'exec' && rest.length === 1) {
    try {
      sql = await readFileImpl(rest[0], 'utf8')
    } catch (error) {
      stderr.write(`Could not read SQL file "${rest[0]}": ${error instanceof Error ? error.message : String(error)}\n`)
      return 1
    }
  } else {
    stderr.write('Usage:\n  pnpm db:sql "SELECT ..."\n  pnpm db:exec ./path/to/script.sql\n\nDirect SQL bypasses domain invariants and repositories. Reload the browser after writes.\n')
    return 1
  }
  let response
  try {
    response = await fetchImpl(BRIDGE_SQL_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sql }),
    })
  } catch {
    stderr.write('Live database bridge is unavailable. Start `pnpm dev` and keep the app open in one browser tab.\n')
    return 1
  }
  const body = await response.json()
  if (!response.ok) {
    const messages = {
      NO_BROWSER_CONNECTED: 'No development app tab is connected. Open the Vite app in one browser tab and retry.',
      BROWSER_DISCONNECTED: 'Live database browser tab disconnected while SQL was running. Reload the app and retry.',
      REQUEST_TIMEOUT: 'Live database request timed out. Reload the app and retry.',
      SQL_EXECUTION_FAILED: `SQL execution failed: ${body.error.message}`,
    }
    stderr.write(`${messages[body.error.code] ?? body.error.message}\n`)
    return 1
  }
  for (const statement of body.statements) printStatement(statement, stdout)
  return 0
}

function printStatement(statement, stdout) {
  if (statement.rows.length > 0) {
    stdout.write(`${formatTable(statement.rows, statement.fields.map(field => field.name))}\n`)
  } else {
    const count = statement.affectedRows ?? 0
    stdout.write(`${count} ${count === 1 ? 'row' : 'rows'} affected\n`)
  }
}

function formatTable(rows, columns) {
  const display = value => value === null ? 'NULL' : typeof value === 'object' ? JSON.stringify(value) : String(value)
  const values = rows.map(row => columns.map(column => display(row[column])))
  const widths = columns.map((column, index) =>
    Math.max(column.length, ...values.map(row => row[index].length)))
  const line = cells => cells.map((cell, index) => cell.padEnd(widths[index])).join(' | ')
  return [line(columns), widths.map(width => '-'.repeat(width)).join('-+-'), ...values.map(line)].join('\n')
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await runCli({ args: process.argv.slice(2) })
}
```

Use these exact actionable messages:

```text
Live database bridge is unavailable. Start `pnpm dev` and keep the app open in one browser tab.
No development app tab is connected. Open the Vite app in one browser tab and retry.
Live database browser tab disconnected while SQL was running. Reload the app and retry.
Live database request timed out. Reload the app and retry.
Could not read SQL file "<path>": <filesystem message>
SQL execution failed: <database message>
```

When the mode or required argument is absent, print:

```text
Usage:
  pnpm db:sql "SELECT ..."
  pnpm db:exec ./path/to/script.sql

Direct SQL bypasses domain invariants and repositories. Reload the browser after writes.
```

- [ ] **Step 4: Run CLI tests**

Run:

```bash
node --test scripts/dev-db-bridge/__tests__/cli.test.mjs
```

Expected: PASS for inline SQL, file SQL, unavailable server, SQL failure, missing file, and affected-row summary.

- [ ] **Step 5: Run all bridge Node tests**

Run:

```bash
pnpm test:dev-db-bridge
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add scripts/dev-db-bridge/cli.mjs scripts/dev-db-bridge/__tests__/cli.test.mjs
git commit -m "feat: add live database SQL CLI"
```

## Task 4: Implement The Development-Gated Browser Bridge Client With TDD

**Files:**
- Create: `src/ui/devDbBridge/connectDevDbBridge.ts`
- Create: `src/ui/devDbBridge/__tests__/connectDevDbBridge.test.ts`

- [ ] **Step 1: Write failing browser-client tests**

Create `src/ui/devDbBridge/__tests__/connectDevDbBridge.test.ts` with an in-memory `TestSocket` implementing only the browser socket members the client uses: `addEventListener`, `removeEventListener`, `send`, `close`, and event dispatch helpers.

Cover these behaviors:

```ts
import { describe, expect, it } from 'vitest'
import { connectDevDbBridge } from '../connectDevDbBridge'

type TestSocketEventMap = {
  open: Event
  close: Event
  message: MessageEvent<string>
}

class TestSocket {
  readonly sent: string[] = []
  private readonly listeners: {
    [K in keyof TestSocketEventMap]: Set<(event: TestSocketEventMap[K]) => void | Promise<void>>
  } = {
    open: new Set(),
    close: new Set(),
    message: new Set(),
  }

  addEventListener<K extends keyof TestSocketEventMap>(
    type: K,
    listener: (event: TestSocketEventMap[K]) => void | Promise<void>,
  ) {
    this.listeners[type].add(listener)
  }

  removeEventListener<K extends keyof TestSocketEventMap>(
    type: K,
    listener: (event: TestSocketEventMap[K]) => void | Promise<void>,
  ) {
    this.listeners[type].delete(listener)
  }

  send(value: string) {
    this.sent.push(value)
  }

  close() {
    this.dispatch('close')
  }

  dispatch<K extends 'open' | 'close'>(type: K) {
    for (const listener of this.listeners[type]) {
      listener(new MessageEvent(type))
    }
  }

  async dispatchMessage(value: unknown) {
    const promises = [...this.listeners.message]
      .map(listener => listener(new MessageEvent('message', { data: JSON.stringify(value) })))
    await Promise.all(promises)
  }
}

describe('connectDevDbBridge', () => {
  it('does not construct a socket when development mode is disabled', () => {
    let socketCreated = false
    const disconnect = connectDevDbBridge({
      enabled: false,
      client: { exec: async () => [] },
      createSocket: () => {
        socketCreated = true
        return new TestSocket()
      },
      onConnectedChange: () => {},
    })
    disconnect()
    expect(socketCreated).toBe(false)
  })

  it('executes forwarded SQL and sends structured statements', async () => {
    const socket = new TestSocket()
    connectDevDbBridge({
      client: { exec: async sql => {
        expect(sql).toBe('SELECT 1 AS n')
        return [{ rows: [{ n: 1n }], fields: [{ name: 'n', dataTypeID: 20 }], affectedRows: 0 }]
      } },
      createSocket: () => socket,
      onConnectedChange: () => {},
    })
    await socket.dispatchMessage({ type: 'execute', requestId: 'request-1', sql: 'SELECT 1 AS n' })
    expect(JSON.parse(socket.sent[0])).toEqual({
      type: 'result',
      requestId: 'request-1',
      statements: [{ rows: [{ n: '1' }], fields: [{ name: 'n', dataTypeID: 20 }], affectedRows: 0 }],
    })
  })

  it('returns a structured SQL error message', async () => {
    const socket = new TestSocket()
    connectDevDbBridge({
      client: { exec: async () => { throw new Error('bad sql') } },
      createSocket: () => socket,
      onConnectedChange: () => {},
    })
    await socket.dispatchMessage({ type: 'execute', requestId: 'request-1', sql: 'bad sql' })
    expect(JSON.parse(socket.sent[0])).toEqual({ type: 'error', requestId: 'request-1', message: 'bad sql' })
  })

  it('reports connected state while the socket is open', () => {
    const socket = new TestSocket()
    const states: boolean[] = []
    connectDevDbBridge({
      client: { exec: async () => [] },
      createSocket: () => socket,
      onConnectedChange: connected => states.push(connected),
    })
    socket.dispatch('open')
    socket.dispatch('close')
    expect(states).toEqual([true, false])
  })
})
```

Define the test client's `exec` result with PGLite's actual shape:

```ts
[{ rows: [{ n: 1n }], fields: [{ name: 'n', dataTypeID: 20 }], affectedRows: 0 }]
```

Assert that the sent JSON serializes the `bigint` cell as `"1"` so unrestricted SQL cannot break the bridge response serializer.

- [ ] **Step 2: Run browser-client tests to verify they fail**

Run:

```bash
pnpm vitest run src/ui/devDbBridge/__tests__/connectDevDbBridge.test.ts
```

Expected: FAIL because `../connectDevDbBridge` does not exist.

- [ ] **Step 3: Implement the browser bridge client**

Create `src/ui/devDbBridge/connectDevDbBridge.ts`:

```ts
type JsonPrimitive = string | number | boolean | null
type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue }

type ExecResult = {
  rows: Record<string, unknown>[]
  fields: { name: string; dataTypeID: number }[]
  affectedRows?: number
}

type SqlClient = {
  exec: (sql: string) => Promise<ExecResult[]>
}

type SocketEventMap = {
  open: Event
  close: Event
  message: MessageEvent<string>
}

type Socket = {
  addEventListener<K extends keyof SocketEventMap>(
    type: K,
    listener: (event: SocketEventMap[K]) => void | Promise<void>,
  ): void
  removeEventListener<K extends keyof SocketEventMap>(
    type: K,
    listener: (event: SocketEventMap[K]) => void | Promise<void>,
  ): void
  send(value: string): void
  close(): void
}

export function connectDevDbBridge({
  client,
  enabled = import.meta.env.DEV,
  createSocket = () => new WebSocket('ws://127.0.0.1:5174/browser'),
  onConnectedChange,
}: {
  client: SqlClient
  enabled?: boolean
  createSocket?: () => Socket
  onConnectedChange: (connected: boolean) => void
}): () => void {
  if (!enabled) return () => {}
  const socket = createSocket()
  const onOpen = () => onConnectedChange(true)
  const onClose = () => onConnectedChange(false)
  const onMessage = async (event: MessageEvent<string>) => {
    let message: unknown
    try {
      message = JSON.parse(event.data)
    } catch {
      return
    }
    if (!isExecuteMessage(message)) return
    try {
      socket.send(JSON.stringify({
        type: 'result',
        requestId: message.requestId,
        statements: toJsonValue(await client.exec(message.sql)),
      }))
    } catch (error) {
      socket.send(JSON.stringify({
        type: 'error',
        requestId: message.requestId,
        message: error instanceof Error ? error.message : String(error),
      }))
    }
  }
  socket.addEventListener('open', onOpen)
  socket.addEventListener('close', onClose)
  socket.addEventListener('message', onMessage)
  return () => {
    socket.removeEventListener('open', onOpen)
    socket.removeEventListener('close', onClose)
    socket.removeEventListener('message', onMessage)
    socket.close()
    onConnectedChange(false)
  }
}

function isExecuteMessage(value: unknown): value is { type: 'execute'; requestId: string; sql: string } {
  if (!value || typeof value !== 'object') return false
  return 'type' in value && value.type === 'execute'
    && 'requestId' in value && typeof value.requestId === 'string'
    && 'sql' in value && typeof value.sql === 'string'
}

function toJsonValue(value: unknown): JsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : String(value)
  if (typeof value === 'bigint') return value.toString()
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) return value.map(toJsonValue)
  if (typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toJsonValue(item)]))
  }
  return String(value)
}
```

Parse inbound data defensively. Ignore malformed WebSocket messages rather than executing them. For caught values, send `error instanceof Error ? error.message : String(error)`. Do not add repository calls, smart constructors, or invalidation logic.

- [ ] **Step 4: Run browser-client tests**

Run:

```bash
pnpm vitest run src/ui/devDbBridge/__tests__/connectDevDbBridge.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/devDbBridge/connectDevDbBridge.ts src/ui/devDbBridge/__tests__/connectDevDbBridge.test.ts
git commit -m "feat: execute bridge SQL in development tab"
```

## Task 5: Wire The Connected Warning Into DbProvider

**Files:**
- Create: `src/ui/devDbBridge/DevDbBridgeWarning.tsx`
- Create: `src/ui/devDbBridge/__tests__/DevDbBridgeWarning.test.tsx`
- Modify: `src/ui/providers/DbProvider.tsx`

- [ ] **Step 1: Write the failing warning test**

Create `src/ui/devDbBridge/__tests__/DevDbBridgeWarning.test.tsx`:

```tsx
import { MantineProvider } from '@mantine/core'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DevDbBridgeWarning } from '../DevDbBridgeWarning'

describe('DevDbBridgeWarning', () => {
  it('warns that direct SQL bypasses invariants and writes require reload', () => {
    render(<DevDbBridgeWarning />, { wrapper: MantineProvider })
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Live database SQL bridge connected. Direct writes bypass domain invariants and repositories. Reload the page after writes to refresh UI state.',
    )
  })
})
```

- [ ] **Step 2: Run warning test to verify it fails**

Run:

```bash
pnpm vitest run src/ui/devDbBridge/__tests__/DevDbBridgeWarning.test.tsx
```

Expected: FAIL because `../DevDbBridgeWarning` does not exist.

- [ ] **Step 3: Add the warning component**

Create `src/ui/devDbBridge/DevDbBridgeWarning.tsx`:

```tsx
import { Alert } from '@mantine/core'

export function DevDbBridgeWarning() {
  return (
    <Alert color="yellow" role="alert" title="Development SQL bridge active">
      Live database SQL bridge connected. Direct writes bypass domain invariants and repositories.
      Reload the page after writes to refresh UI state.
    </Alert>
  )
}
```

- [ ] **Step 4: Attach the bridge after the live database resolves**

Modify `src/ui/providers/DbProvider.tsx`:

```tsx
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { connectDevDbBridge } from '../devDbBridge/connectDevDbBridge'
import { DevDbBridgeWarning } from '../devDbBridge/DevDbBridgeWarning'

// Add this state inside DbProvider alongside the existing db/error state.
const [bridgeConnected, setBridgeConnected] = useState(false)

useEffect(() => {
  if (!db || injectedDb) return
  return connectDevDbBridge({
    client: db.$client,
    onConnectedChange: setBridgeConnected,
  })
}, [db, injectedDb])

return (
  <DbContext.Provider value={db}>
    {bridgeConnected ? <DevDbBridgeWarning /> : null}
    {children}
  </DbContext.Provider>
)
```

Place the new effect after the existing `getDb()` initialization effect. The `injectedDb` guard prevents UI tests and in-memory test databases from opening operator sockets.

- [ ] **Step 5: Run warning and browser-client tests**

Run:

```bash
pnpm vitest run src/ui/devDbBridge
```

Expected: PASS.

- [ ] **Step 6: Run typecheck**

Run:

```bash
pnpm typecheck
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/ui/devDbBridge src/ui/providers/DbProvider.tsx
git commit -m "feat: show active SQL bridge warning"
```

## Task 6: Verify Build, Automated Tests, And Live Operator Workflow

**Files:**
- No new files

- [ ] **Step 1: Run the full automated suite**

Run:

```bash
pnpm test
```

Expected: PASS for Vitest and `node --test` bridge suites.

- [ ] **Step 2: Run the production build**

Run:

```bash
pnpm build
```

Expected: PASS. This verifies the development-gated browser bridge compiles without exposing an active production connection path.

- [ ] **Step 3: Start the host-local development environment**

Run:

```bash
pnpm dev
```

Expected: `concurrently` reports both the bridge server at `http://127.0.0.1:5174` and Vite at `http://localhost:5173`.

- [ ] **Step 4: Confirm the missing-tab error before opening the app**

In a second terminal, run:

```bash
pnpm db:sql "SELECT 1 AS n"
```

Expected: non-zero exit with:

```text
No development app tab is connected. Open the Vite app in one browser tab and retry.
```

- [ ] **Step 5: Open one browser tab and verify reads**

Open `http://localhost:5173`, confirm the yellow `Development SQL bridge active` warning appears, then run:

```bash
pnpm db:sql "SELECT version, name FROM schema_version ORDER BY version"
```

Expected: a terminal table containing the applied migration rows.

- [ ] **Step 6: Verify inline writes and reload behavior**

Run:

```bash
pnpm db:sql "CREATE TEMP TABLE dev_bridge_check (value text NOT NULL); INSERT INTO dev_bridge_check (value) VALUES ('live'); SELECT value FROM dev_bridge_check"
pnpm db:sql "SELECT value FROM dev_bridge_check"
```

Expected: the first command prints write summaries plus a `live` row, and the second command reads the same `live` value from the browser-owned PGLite session.

- [ ] **Step 7: Verify file SQL**

Create a disposable file outside the repository:

```bash
printf "SELECT count(*)::int AS migration_count FROM schema_version;\\n" > /tmp/chrisworkoutapp-dev-bridge-check.sql
pnpm db:exec /tmp/chrisworkoutapp-dev-bridge-check.sql
rm /tmp/chrisworkoutapp-dev-bridge-check.sql
```

Expected: a table containing `migration_count`.

- [ ] **Step 8: Verify second-tab rejection**

Open `http://localhost:5173` in a second browser tab.

Expected: the original tab retains the active bridge. The second tab does not replace it, and its bridge WebSocket closes with the server's single-tab rejection reason.

- [ ] **Step 9: Verify unavailable-server error**

Stop `pnpm dev`, then run:

```bash
pnpm db:sql "SELECT 1"
```

Expected: non-zero exit with:

```text
Live database bridge is unavailable. Start `pnpm dev` and keep the app open in one browser tab.
```

- [ ] **Step 10: Inspect final changes**

Run:

```bash
git status --short
git diff --stat HEAD
```

Expected: only the planned files are changed. Do not stage or commit unrelated user changes.

## Self-Review

### Spec Coverage

- Inline SQL and SQL-file commands: Tasks 1 and 3.
- Unrestricted read/write/DDL execution: Task 4 uses `db.$client.exec(sql)` directly; Task 6 manually verifies DDL, write, and read statements.
- Structured human/agent-friendly output: Protocol contract and Task 3.
- Loopback-only server and development-only browser connection: Tasks 2 and 4.
- Sole browser ownership of IndexedDB PGLite: Task 4 receives the already-open live `db.$client`; the Node server never imports PGLite.
- One-tab rule: Task 2 automated test and Task 6 manual verification.
- Visible warning and reload guidance: Task 5.
- Distinct unavailable server, no tab, disconnect, SQL error, file-read error, and timeout handling: Tasks 2 and 3.
- Production mode does not initialize browser connection: Task 4 test with `enabled: false`, plus Task 6 production build.
- Deferred snapshot, JSON, browser console, and wire protocol work: explicitly excluded.

### Placeholder Scan

The plan contains no `TBD`, `TODO`, deferred implementation body, or "similar to" instruction. Each code-writing step names the concrete branch behavior, messages, and protocol fields required for execution.

### Type Consistency

- Browser transport consistently uses `requestId`, `sql`, `statements`, `rows`, `fields`, and optional `affectedRows`.
- The browser client accepts the minimal `exec(sql): Promise<ExecResult[]>` surface exposed by `db.$client`.
- Server HTTP responses strip browser-only `type` and `requestId` before returning structured statements to the CLI.
- UI wiring passes `db.$client` and updates `bridgeConnected` only through `onConnectedChange`.
