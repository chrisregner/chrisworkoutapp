import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const DEFAULT_APP_PORT = 5173
const DEFAULT_BRIDGE_PORT = 5174
const DEFAULT_BRIDGE_HOST = '127.0.0.1'

export function loadDevInstanceConfig({ cwd = process.cwd(), env = process.env } = {}) {
  const local = readEnvLocal(cwd)
  const appPort = parsePort('DEV_APP_PORT', env.DEV_APP_PORT ?? local.DEV_APP_PORT, DEFAULT_APP_PORT)
  const bridgePort = parsePort('DEV_DB_BRIDGE_PORT', env.DEV_DB_BRIDGE_PORT ?? local.DEV_DB_BRIDGE_PORT, DEFAULT_BRIDGE_PORT)
  if (appPort === bridgePort) throw new Error('DEV_APP_PORT and DEV_DB_BRIDGE_PORT must use different ports.')
  return {
    appPort,
    bridgePort,
    bridgeHost: env.DEV_DB_BRIDGE_HOST ?? local.DEV_DB_BRIDGE_HOST ?? DEFAULT_BRIDGE_HOST,
  }
}

function readEnvLocal(cwd) {
  let source
  try {
    source = readFileSync(resolve(cwd, '.env.local'), 'utf8')
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') return {}
    throw error
  }
  return Object.fromEntries(source
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'))
    .map(line => {
      const separator = line.indexOf('=')
      if (separator < 1) throw new Error(`Invalid .env.local line: ${line}`)
      return [line.slice(0, separator).trim(), unquote(line.slice(separator + 1).trim())]
    }))
}

function unquote(value) {
  if ((value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))) return value.slice(1, -1)
  return value
}

function parsePort(name, value, fallback) {
  if (value === undefined) return fallback
  if (!/^\d+$/.test(value)) throw new Error(`${name} must be an integer from 1 to 65535.`)
  const port = Number(value)
  if (port < 1 || port > 65535) throw new Error(`${name} must be an integer from 1 to 65535.`)
  return port
}

export const devInstanceConfig = loadDevInstanceConfig()
