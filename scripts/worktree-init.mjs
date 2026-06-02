import { spawnSync, execFileSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { loadDevInstanceConfig } from './dev-db-bridge/config.mjs'

const FIRST_WORKTREE_APP_PORT = 5183
const PORT_PAIR_STEP = 10

export async function findAvailablePortPair({
  usedPorts,
  isPortAvailable = portIsAvailable,
}) {
  for (let appPort = FIRST_WORKTREE_APP_PORT; appPort < 65535; appPort += PORT_PAIR_STEP) {
    const bridgePort = appPort + 1
    if (usedPorts.has(appPort) || usedPorts.has(bridgePort)) continue
    if (await isPortAvailable(appPort) && await isPortAvailable(bridgePort)) return { appPort, bridgePort }
  }
  throw new Error('Could not find an available development port pair.')
}

export async function initWorktree({
  cwd = process.cwd(),
  stdout = process.stdout,
  listWorktreePaths = defaultListWorktreePaths,
  isPortAvailable = portIsAvailable,
  install = defaultInstall,
} = {}) {
  const envPath = join(cwd, '.env.local')
  let config
  if (existsSync(envPath)) {
    config = loadDevInstanceConfig({ cwd, env: {} })
    stdout.write('Using existing .env.local port assignment.\n')
  } else {
    const usedPorts = configuredPorts(listWorktreePaths().filter(path => path !== cwd))
    config = await findAvailablePortPair({ usedPorts, isPortAvailable })
    const projectName = `chrisworkoutapp-${sanitizeName(basename(cwd))}-${config.appPort}`
    writeFileSync(envPath, [
      `DEV_APP_PORT=${config.appPort}`,
      `DEV_DB_BRIDGE_PORT=${config.bridgePort}`,
      `COMPOSE_PROJECT_NAME=${projectName}`,
      '',
    ].join('\n'))
    stdout.write('Created .env.local port assignment.\n')
  }
  install(['install', '--frozen-lockfile'])
  stdout.write([
    `App: http://localhost:${config.appPort}`,
    `SQL bridge: http://127.0.0.1:${config.bridgePort}`,
    'Start: pnpm dev',
    'Docker: docker compose --env-file .env.local up',
    '',
  ].join('\n'))
  return 0
}

function configuredPorts(worktreePaths) {
  const ports = new Set()
  for (const path of worktreePaths) {
    const envPath = join(path, '.env.local')
    if (!existsSync(envPath)) continue
    const config = loadDevInstanceConfig({ cwd: path, env: {} })
    ports.add(config.appPort)
    ports.add(config.bridgePort)
  }
  return ports
}

function defaultListWorktreePaths() {
  return execFileSync('git', ['worktree', 'list', '--porcelain'], { encoding: 'utf8' })
    .split(/\r?\n/)
    .filter(line => line.startsWith('worktree '))
    .map(line => line.slice('worktree '.length))
}

function defaultInstall(args) {
  const result = spawnSync('pnpm', args, { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`pnpm ${args.join(' ')} failed with exit code ${result.status}.`)
}

function portIsAvailable(port) {
  return new Promise(resolve => {
    const server = createServer()
    server.once('error', () => resolve(false))
    server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)))
  })
}

function sanitizeName(value) {
  return value.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'worktree'
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await initWorktree()
}
