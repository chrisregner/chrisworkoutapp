import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { findAvailablePortPair, initWorktree } from '../../worktree-init.mjs'

const directories = []

afterEach(async () => {
  await Promise.all(directories.splice(0).map(directory => rm(directory, { recursive: true, force: true })))
})

async function makeDirectory(name) {
  const directory = await mkdtemp(join(tmpdir(), `${name}-`))
  directories.push(directory)
  return directory
}

function capture() {
  let text = ''
  return { write: chunk => { text += chunk }, read: () => text }
}

describe('findAvailablePortPair', () => {
  it('skips port pairs reserved by another worktree', async () => {
    assert.deepEqual(await findAvailablePortPair({
      usedPorts: new Set([5183, 5184]),
      isPortAvailable: async () => true,
    }), { appPort: 5193, bridgePort: 5194 })
  })
})

describe('initWorktree', () => {
  it('creates stable local config, installs dependencies, and reports URLs', async () => {
    const cwd = await makeDirectory('feature-branch')
    const stdout = capture()
    const installs = []

    const exitCode = await initWorktree({
      cwd,
      stdout,
      listWorktreePaths: () => [cwd],
      isPortAvailable: async () => true,
      install: args => installs.push(args),
    })

    assert.equal(exitCode, 0)
    assert.equal(await readFile(join(cwd, '.env.local'), 'utf8'), [
      'DEV_APP_PORT=5183',
      'DEV_DB_BRIDGE_PORT=5184',
      `COMPOSE_PROJECT_NAME=chrisworkoutapp-${cwd.split('/').at(-1).toLowerCase()}-5183`,
      '',
    ].join('\n'))
    assert.deepEqual(installs, [['install', '--frozen-lockfile']])
    assert.match(stdout.read(), /App: http:\/\/localhost:5183/)
    assert.match(stdout.read(), /SQL bridge: http:\/\/127\.0\.0\.1:5184/)
  })
})
