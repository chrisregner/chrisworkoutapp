import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { devInstanceConfig } from './config.mjs'

const BRIDGE_SQL_URL = `http://127.0.0.1:${devInstanceConfig.bridgePort}/sql`
const INVALID_RESPONSE = 'Live database bridge returned an invalid response. Restart `pnpm dev` and retry.\n'
const DUPLICATE_COLUMNS = 'Live database bridge returned duplicate column names. Alias duplicate columns and retry.\n'

export async function runCli({
  args,
  bridgeSqlUrl = BRIDGE_SQL_URL,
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
      stderr.write(`Could not read SQL file "${sanitize(rest[0])}": ${sanitize(error instanceof Error ? error.message : String(error))}\n`)
      return 1
    }
  } else {
    stderr.write('Usage:\n  pnpm db:sql "SELECT ..."\n  pnpm db:exec ./path/to/script.sql\n\nDirect SQL bypasses domain invariants and repositories. Reload the browser after writes.\n')
    return 1
  }
  let response
  try {
    response = await fetchImpl(bridgeSqlUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sql }),
    })
  } catch {
    stderr.write('Live database bridge is unavailable. Start `pnpm dev` and keep the app open in one browser tab.\n')
    return 1
  }
  let body
  try {
    body = await response.json()
  } catch {
    stderr.write(INVALID_RESPONSE)
    return 1
  }
  if (!response.ok) {
    if (!isBridgeError(body)) {
      stderr.write(INVALID_RESPONSE)
      return 1
    }
    const messages = {
      NO_BROWSER_CONNECTED: 'No development app tab is connected. Open the Vite app in one browser tab and retry.',
      BROWSER_DISCONNECTED: 'Live database browser tab disconnected while SQL was running. Reload the app and retry.',
      REQUEST_TIMEOUT: 'Live database request timed out. Reload the app and retry.',
      SQL_EXECUTION_FAILED: `SQL execution failed: ${body.error.message}`,
    }
    stderr.write(`${sanitize(messages[body.error.code] ?? body.error.message)}\n`)
    return 1
  }
  if (!isBridgeSuccess(body)) {
    stderr.write(INVALID_RESPONSE)
    return 1
  }
  if (body.statements.some(hasDuplicateFieldNames)) {
    stderr.write(DUPLICATE_COLUMNS)
    return 1
  }
  for (const statement of body.statements) printStatement(statement, stdout)
  return 0
}

function isBridgeError(body) {
  return isRecord(body) &&
    isRecord(body.error) &&
    typeof body.error.code === 'string' &&
    typeof body.error.message === 'string'
}

function isBridgeSuccess(body) {
  return isRecord(body) && Array.isArray(body.statements) && body.statements.every(statement =>
    isRecord(statement) &&
    Array.isArray(statement.rows) &&
    Array.isArray(statement.fields) &&
    statement.fields.every(field => isRecord(field) && typeof field.name === 'string') &&
    (statement.fields.length > 0 || statement.rows.length === 0) &&
    statement.rows.every(row =>
      isRecord(row) &&
      statement.fields.every(field => Object.hasOwn(row, field.name))) &&
    (statement.affectedRows === undefined ||
      (Number.isInteger(statement.affectedRows) && statement.affectedRows >= 0)))
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasDuplicateFieldNames(statement) {
  const names = statement.fields.map(field => field.name)
  return new Set(names).size !== names.length
}

function printStatement(statement, stdout) {
  if (statement.fields.length > 0) {
    stdout.write(`${formatTable(statement.rows, statement.fields.map(field => field.name))}\n`)
  } else {
    const count = statement.affectedRows ?? 0
    stdout.write(`${count} ${count === 1 ? 'row' : 'rows'} affected\n`)
  }
}

function formatTable(rows, columns) {
  const display = value => sanitize(value === null ? 'NULL' : typeof value === 'object' ? JSON.stringify(value) : String(value))
  const headers = columns.map(sanitize)
  const values = rows.map(row => columns.map(column => display(row[column])))
  const widths = headers.map((column, index) =>
    Math.max(column.length, ...values.map(row => row[index].length)))
  const line = cells => cells.map((cell, index) => cell.padEnd(widths[index])).join(' | ')
  return [line(headers), widths.map(width => '-'.repeat(width)).join('-+-'), ...values.map(line)].join('\n')
}

function sanitize(value) {
  return value.replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e-\u200f\u2028-\u202e\u2066-\u2069]/g, character => {
    const replacements = { '\n': '\\n', '\r': '\\r', '\t': '\\t' }
    const codePoint = character.charCodeAt(0)
    return replacements[character] ??
      (codePoint <= 0xff
        ? `\\x${codePoint.toString(16).padStart(2, '0')}`
        : `\\u${codePoint.toString(16).padStart(4, '0')}`)
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await runCli({ args: process.argv.slice(2) })
}
