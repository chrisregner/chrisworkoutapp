import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { loadDevInstanceConfig } from '../config.mjs'

const directories = []

afterEach(async () => {
  await Promise.all(directories.splice(0).map(directory => rm(directory, { recursive: true, force: true })))
})

async function makeDirectory() {
  const directory = await mkdtemp(join(tmpdir(), 'chrisworkoutapp-config-'))
  directories.push(directory)
  return directory
}

describe('loadDevInstanceConfig', () => {
  it('uses the main-checkout defaults when no local config exists', () => {
    assert.deepEqual(loadDevInstanceConfig({ cwd: '/missing', env: {} }), {
      appPort: 5173,
      bridgePort: 5174,
      bridgeHost: '127.0.0.1',
    })
  })

  it('loads stable worktree ports from .env.local', async () => {
    const cwd = await makeDirectory()
    await writeFile(join(cwd, '.env.local'), 'DEV_APP_PORT=5183\nDEV_DB_BRIDGE_PORT=5184\n')

    assert.deepEqual(loadDevInstanceConfig({ cwd, env: {} }), {
      appPort: 5183,
      bridgePort: 5184,
      bridgeHost: '127.0.0.1',
    })
  })

  it('lets process environment override .env.local for Docker', async () => {
    const cwd = await makeDirectory()
    await writeFile(join(cwd, '.env.local'), 'DEV_APP_PORT=5183\nDEV_DB_BRIDGE_PORT=5184\n')

    assert.deepEqual(loadDevInstanceConfig({
      cwd,
      env: {
        DEV_APP_PORT: '5193',
        DEV_DB_BRIDGE_PORT: '5194',
        DEV_DB_BRIDGE_HOST: '0.0.0.0',
      },
    }), {
      appPort: 5193,
      bridgePort: 5194,
      bridgeHost: '0.0.0.0',
    })
  })

  it('rejects invalid and reused ports', () => {
    for (const env of [
      { DEV_APP_PORT: '0' },
      { DEV_APP_PORT: 'abc' },
      { DEV_DB_BRIDGE_PORT: '65536' },
      { DEV_APP_PORT: '5183', DEV_DB_BRIDGE_PORT: '5183' },
    ]) {
      assert.throws(() => loadDevInstanceConfig({ cwd: '/missing', env }), /DEV_|must use different ports/)
    }
  })
})
