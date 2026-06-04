import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { describe, it } from 'node:test'
import { runCli } from '../cli.mjs'

const execFileAsync = promisify(execFile)
const INVALID_RESPONSE = 'Live database bridge returned an invalid response. Restart `pnpm dev` and retry.\n'
const TEST_BRIDGE_SQL_URL = 'http://127.0.0.1:65432/sql'
const USAGE = `Usage:
  pnpm db:sql "SELECT ..."
  pnpm db:exec ./path/to/script.sql

Direct SQL bypasses domain invariants and repositories. Reload the browser after writes.
`
const UNSAFE_UNICODE = '\u061c\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069\u2028\u2029'
const ESCAPED_UNSAFE_UNICODE = '\\u061c\\u200e\\u200f\\u202a\\u202b\\u202c\\u202d\\u202e\\u2066\\u2067\\u2068\\u2069\\u2028\\u2029'

function capture() {
  let text = ''
  return { write: chunk => { text += chunk }, read: () => text }
}

function errorResponse(code, message, status) {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('runCli', () => {
  it('sends inline SQL and prints tabular rows', async () => {
    const stdout = capture()
    let requestUrl
    let requestMethod
    let requestContentType
    let requestBody
    const code = await runCli({
      args: ['sql', 'SELECT 1 AS n'],
      bridgeSqlUrl: TEST_BRIDGE_SQL_URL,
      fetchImpl: async (url, init) => {
        requestUrl = url
        requestMethod = init.method
        requestContentType = init.headers['content-type']
        requestBody = JSON.parse(init.body)
        return Response.json({
          statements: [{ rows: [{ n: 1 }], fields: [{ name: 'n', dataTypeID: 23 }], affectedRows: 0 }],
        })
      },
      stdout,
      stderr: capture(),
    })

    assert.equal(requestUrl, TEST_BRIDGE_SQL_URL)
    assert.equal(requestMethod, 'POST')
    assert.equal(requestContentType, 'application/json')
    assert.deepEqual(requestBody, { sql: 'SELECT 1 AS n' })
    assert.equal(stdout.read(), 'n\n-\n1\n')
    assert.equal(code, 0)
  })

  it('prints headers for a tabular result with zero rows', async () => {
    const stdout = capture()
    const code = await runCli({
      args: ['sql', 'SELECT name FROM equipment_defs WHERE false'],
      fetchImpl: async () => Response.json({
        statements: [{ rows: [], fields: [{ name: 'name', dataTypeID: 25 }], affectedRows: 0 }],
      }),
      stdout,
      stderr: capture(),
    })

    assert.equal(stdout.read(), 'name\n----\n')
    assert.equal(code, 0)
  })

  it('loads SQL from a file for exec mode', async () => {
    let requestBody
    const code = await runCli({
      args: ['exec', './fix.sql'],
      readFileImpl: async (path, encoding) => {
        assert.equal(path, './fix.sql')
        assert.equal(encoding, 'utf8')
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

    assert.equal(stderr.read(), 'Live database bridge is unavailable. Start `pnpm dev` and keep the app open in one browser tab.\n')
    assert.equal(code, 1)
  })

  it('prints the server SQL error and exits non-zero', async () => {
    const stderr = capture()
    const code = await runCli({
      args: ['sql', 'SELECT * FROM missing_table'],
      fetchImpl: async () => errorResponse('SQL_EXECUTION_FAILED', 'relation "missing_table" does not exist', 422),
      stdout: capture(),
      stderr,
    })

    assert.equal(stderr.read(), 'SQL execution failed: relation "missing_table" does not exist\n')
    assert.equal(code, 1)
  })

  it('escapes terminal control characters in server SQL errors', async () => {
    const stderr = capture()
    const code = await runCli({
      args: ['sql', 'SELECT 1'],
      fetchImpl: async () => errorResponse('SQL_EXECUTION_FAILED', 'bad\nline\t\u001b\u0001\u009b', 422),
      stdout: capture(),
      stderr,
    })

    assert.equal(stderr.read(), 'SQL execution failed: bad\\nline\\t\\x1b\\x01\\x9b\n')
    assert.equal(code, 1)
  })

  it('escapes Unicode bidi controls in server SQL errors', async () => {
    const stderr = capture()
    const code = await runCli({
      args: ['sql', 'SELECT 1'],
      fetchImpl: async () => errorResponse('SQL_EXECUTION_FAILED', 'bad\u202eline\u2066text\u2069', 422),
      stdout: capture(),
      stderr,
    })

    assert.equal(stderr.read(), 'SQL execution failed: bad\\u202eline\\u2066text\\u2069\n')
    assert.equal(code, 1)
  })

  it('escapes terminal control characters in fallback server errors', async () => {
    const stderr = capture()
    const code = await runCli({
      args: ['sql', 'SELECT 1'],
      fetchImpl: async () => errorResponse('UNKNOWN_ERROR', 'bad\nline\t\u001b\u0001\u009b', 500),
      stdout: capture(),
      stderr,
    })

    assert.equal(stderr.read(), 'bad\\nline\\t\\x1b\\x01\\x9b\n')
    assert.equal(code, 1)
  })

  it('prints an actionable error for a non-JSON bridge response', async () => {
    const stderr = capture()
    const code = await runCli({
      args: ['sql', 'SELECT 1'],
      fetchImpl: async () => new Response('not json'),
      stdout: capture(),
      stderr,
    })

    assert.equal(stderr.read(), INVALID_RESPONSE)
    assert.equal(code, 1)
  })

  it('prints an actionable error for a malformed successful bridge response', async () => {
    const stderr = capture()
    const code = await runCli({
      args: ['sql', 'SELECT 1'],
      fetchImpl: async () => Response.json({ statements: {} }),
      stdout: capture(),
      stderr,
    })

    assert.equal(stderr.read(), INVALID_RESPONSE)
    assert.equal(code, 1)
  })

  it('prints an actionable error for a malformed bridge error response', async () => {
    const stderr = capture()
    const code = await runCli({
      args: ['sql', 'SELECT 1'],
      fetchImpl: async () => Response.json({ error: { code: 'SQL_EXECUTION_FAILED' } }, { status: 422 }),
      stdout: capture(),
      stderr,
    })

    assert.equal(stderr.read(), INVALID_RESPONSE)
    assert.equal(code, 1)
  })

  it('prints an actionable error when the bridge error code is missing or non-string', async () => {
    for (const error of [
      { message: 'failed' },
      { code: 42, message: 'failed' },
    ]) {
      const stderr = capture()
      const code = await runCli({
        args: ['sql', 'SELECT 1'],
        fetchImpl: async () => Response.json({ error }, { status: 422 }),
        stdout: capture(),
        stderr,
      })

      assert.equal(stderr.read(), INVALID_RESPONSE)
      assert.equal(code, 1)
    }
  })

  it('prints an actionable error when a successful bridge response contains an array row', async () => {
    const stderr = capture()
    const code = await runCli({
      args: ['sql', 'SELECT 1'],
      fetchImpl: async () => Response.json({
        statements: [{ rows: [[]], fields: [], affectedRows: 0 }],
      }),
      stdout: capture(),
      stderr,
    })

    assert.equal(stderr.read(), INVALID_RESPONSE)
    assert.equal(code, 1)
  })

  it('prints an actionable error when a successful bridge response contains rows without fields', async () => {
    const stderr = capture()
    const code = await runCli({
      args: ['sql', 'SELECT 1'],
      fetchImpl: async () => Response.json({
        statements: [{ rows: [{ n: 1 }], fields: [], affectedRows: 0 }],
      }),
      stdout: capture(),
      stderr,
    })

    assert.equal(stderr.read(), INVALID_RESPONSE)
    assert.equal(code, 1)
  })

  it('prints an actionable error when a successful bridge response row is missing a declared field', async () => {
    const stderr = capture()
    const code = await runCli({
      args: ['sql', 'SELECT first_name, last_name'],
      fetchImpl: async () => Response.json({
        statements: [{
          rows: [{ first_name: 'Chris' }],
          fields: [{ name: 'first_name' }, { name: 'last_name' }],
          affectedRows: 0,
        }],
      }),
      stdout: capture(),
      stderr,
    })

    assert.equal(stderr.read(), INVALID_RESPONSE)
    assert.equal(code, 1)
  })

  it('rejects duplicate column names rather than printing fabricated values', async () => {
    const stdout = capture()
    const stderr = capture()
    const code = await runCli({
      args: ['sql', 'SELECT 1 AS id, 2 AS id'],
      fetchImpl: async () => Response.json({
        statements: [{
          rows: [{ id: 2 }],
          fields: [{ name: 'id' }, { name: 'id' }],
          affectedRows: 0,
        }],
      }),
      stdout,
      stderr,
    })

    assert.equal(stdout.read(), '')
    assert.equal(stderr.read(), 'Live database bridge returned duplicate column names. Alias duplicate columns and retry.\n')
    assert.equal(code, 1)
  })

  it('prints an actionable error when affected rows is not a non-negative integer', async () => {
    for (const affectedRows of [-1, 1.5]) {
      const stderr = capture()
      const code = await runCli({
        args: ['sql', 'UPDATE equipment_defs SET name = name'],
        fetchImpl: async () => Response.json({
          statements: [{ rows: [], fields: [], affectedRows }],
        }),
        stdout: capture(),
        stderr,
      })

      assert.equal(stderr.read(), INVALID_RESPONSE)
      assert.equal(code, 1)
    }
  })

  it('prints an actionable missing-file error and exits non-zero', async () => {
    const stderr = capture()
    const code = await runCli({
      args: ['exec', './missing.sql'],
      readFileImpl: async () => { throw new Error('ENOENT') },
      stdout: capture(),
      stderr,
    })

    assert.equal(stderr.read(), 'Could not read SQL file "./missing.sql": ENOENT\n')
    assert.equal(code, 1)
  })

  it('escapes terminal control characters in missing-file errors', async () => {
    const stderr = capture()
    const code = await runCli({
      args: ['exec', './bad\npath\t\u001b\u0001\u009b.sql'],
      readFileImpl: async () => { throw new Error('ENOENT\nline\t\u001b\u0001\u009b') },
      stdout: capture(),
      stderr,
    })

    assert.equal(stderr.read(), 'Could not read SQL file "./bad\\npath\\t\\x1b\\x01\\x9b.sql": ENOENT\\nline\\t\\x1b\\x01\\x9b\n')
    assert.equal(code, 1)
  })

  it('prints affected-row summaries for writes with singular and plural grammar', async () => {
    const stdout = capture()
    const responses = [
      Response.json({ statements: [{ rows: [], fields: [], affectedRows: 1 }] }),
      Response.json({ statements: [{ rows: [], fields: [], affectedRows: 2 }] }),
    ]

    for (const response of responses) {
      const code = await runCli({
        args: ['sql', 'UPDATE equipment_defs SET name = name'],
        fetchImpl: async () => response,
        stdout,
        stderr: capture(),
      })
      assert.equal(code, 0)
    }

    assert.equal(stdout.read(), '1 row affected\n2 rows affected\n')
  })

  it('escapes terminal control characters in displayed cells', async () => {
    const stdout = capture()
    const code = await runCli({
      args: ['sql', 'SELECT text, details'],
      fetchImpl: async () => Response.json({
        statements: [{
          rows: [{ text: 'a\nb\tc\rd\u001be\u0001f\u009bg', details: { line: 'x\ny' } }],
          fields: [{ name: 'text' }, { name: 'details' }],
          affectedRows: 0,
        }],
      }),
      stdout,
      stderr: capture(),
    })

    assert.match(stdout.read(), /a\\nb\\tc\\rd\\x1be\\x01f\\x9bg/)
    assert.match(stdout.read(), /\{"line":"x\\ny"\}/)
    assert.doesNotMatch(stdout.read(), /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/)
    assert.equal(code, 0)
  })

  it('escapes Unicode bidi controls in displayed cells', async () => {
    const stdout = capture()
    const code = await runCli({
      args: ['sql', 'SELECT text, details'],
      fetchImpl: async () => Response.json({
        statements: [{
          rows: [{ text: 'a\u202eb\u2066c\u2069', details: { line: 'x\u202ay\u2067z' } }],
          fields: [{ name: 'text' }, { name: 'details' }],
          affectedRows: 0,
        }],
      }),
      stdout,
      stderr: capture(),
    })

    assert.match(stdout.read(), /a\\u202eb\\u2066c\\u2069/)
    assert.match(stdout.read(), /\{"line":"x\\u202ay\\u2067z"\}/)
    assert.doesNotMatch(stdout.read(), /[\u202a-\u202e\u2066-\u2069]/)
    assert.equal(code, 0)
  })

  it('escapes every unsafe Unicode control in displayed cells', async () => {
    const stdout = capture()
    const code = await runCli({
      args: ['sql', 'SELECT text'],
      fetchImpl: async () => Response.json({
        statements: [{
          rows: [{ text: `a${UNSAFE_UNICODE}b` }],
          fields: [{ name: 'text' }],
          affectedRows: 0,
        }],
      }),
      stdout,
      stderr: capture(),
    })

    assert.match(stdout.read(), new RegExp(`a${ESCAPED_UNSAFE_UNICODE.replaceAll('\\', '\\\\')}b`))
    assert.equal(code, 0)
  })

  it('escapes every unsafe Unicode control in displayed headers', async () => {
    const stdout = capture()
    const column = `a${UNSAFE_UNICODE}b`
    const code = await runCli({
      args: ['sql', 'SELECT text'],
      fetchImpl: async () => Response.json({
        statements: [{
          rows: [{ [column]: 'value' }],
          fields: [{ name: column }],
          affectedRows: 0,
        }],
      }),
      stdout,
      stderr: capture(),
    })

    assert.match(stdout.read(), new RegExp(`a${ESCAPED_UNSAFE_UNICODE.replaceAll('\\', '\\\\')}b`))
    assert.equal(code, 0)
  })

  it('escapes every unsafe Unicode control in missing-file paths', async () => {
    const stderr = capture()
    const code = await runCli({
      args: ['exec', `./a${UNSAFE_UNICODE}b.sql`],
      readFileImpl: async () => { throw new Error('ENOENT') },
      stdout: capture(),
      stderr,
    })

    assert.equal(stderr.read(), `Could not read SQL file "./a${ESCAPED_UNSAFE_UNICODE}b.sql": ENOENT\n`)
    assert.equal(code, 1)
  })

  it('prints exact usage text for invalid arguments', async () => {
    const stderr = capture()
    const code = await runCli({
      args: ['exec'],
      fetchImpl: async () => { throw new Error('fetch should not run') },
      stdout: capture(),
      stderr,
    })

    assert.equal(stderr.read(), USAGE)
    assert.equal(code, 1)
  })

  it('maps stable bridge server errors to actionable messages', async () => {
    const cases = [
      ['NO_BROWSER_CONNECTED', 'No development app tab is connected. Open the Vite app in one browser tab and retry.'],
      ['BROWSER_DISCONNECTED', 'Live database browser tab disconnected while SQL was running. Reload the app and retry.'],
      ['REQUEST_TIMEOUT', 'Live database request timed out. Reload the app and retry.'],
    ]

    for (const [serverCode, expectedMessage] of cases) {
      const stderr = capture()
      const code = await runCli({
        args: ['sql', 'SELECT 1'],
        fetchImpl: async () => errorResponse(serverCode, 'server detail', 503),
        stdout: capture(),
        stderr,
      })

      assert.equal(stderr.read(), `${expectedMessage}\n`)
      assert.equal(code, 1)
    }
  })

  it('can be imported when process.argv[1] is absent', async () => {
    const cliUrl = new URL('../cli.mjs', import.meta.url).href
    await execFileAsync(process.execPath, [
      '--input-type=module',
      '--eval',
      `await import(${JSON.stringify(cliUrl)})`,
    ])
  })
})
