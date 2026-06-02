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

const reconnectDelayMs = 50
const maxReconnectAttempts = 3
// Port must match BRIDGE_PORT in scripts/dev-db-bridge/config.mjs
const bridgePort = 5174

export function connectDevDbBridge({
  client,
  enabled = import.meta.env.DEV,
  createSocket = () => new WebSocket(`ws://127.0.0.1:${bridgePort}/browser`),
  onConnectedChange,
}: {
  client: SqlClient
  enabled?: boolean
  createSocket?: () => Socket
  onConnectedChange: (connected: boolean) => void
}): () => void {
  if (!(import.meta.env.DEV && enabled)) return () => {}
  let activeSocket: Socket | undefined
  let removeActiveSocketListeners: (() => void) | undefined
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined
  let reconnectAttempts = 0
  let disconnected = false
  let wasConnected = false

  const scheduleReconnect = () => {
    if (disconnected || activeSocket || reconnectTimer || reconnectAttempts >= maxReconnectAttempts) return
    reconnectTimer = setTimeout(() => {
      reconnectTimer = undefined
      if (disconnected || activeSocket) return
      reconnectAttempts += 1
      connectSocket()
    }, reconnectDelayMs)
  }

  const connectSocket = () => {
    const socket = createSocket()
    activeSocket = socket
    const removeListeners = () => {
      socket.removeEventListener('open', onOpen)
      socket.removeEventListener('close', onClose)
      socket.removeEventListener('message', onMessage)
    }
    const onOpen = () => {
      if (disconnected || activeSocket !== socket) return
      reconnectAttempts = 0
      wasConnected = true
      onConnectedChange(true)
    }
    const onClose = () => {
      removeListeners()
      if (activeSocket !== socket) return
      activeSocket = undefined
      removeActiveSocketListeners = undefined
      onConnectedChange(false)
      scheduleReconnect()
    }
    const onMessage = async (event: MessageEvent<string>) => {
      let message: unknown
      try {
        message = JSON.parse(event.data)
      } catch {
        return
      }
      if (!isExecuteMessage(message)) return
      try {
        const statements = toJsonValue(await client.exec(message.sql))
        if (disconnected || activeSocket !== socket) return
        socket.send(JSON.stringify({
          type: 'result',
          requestId: message.requestId,
          statements,
        }))
      } catch (error) {
        if (disconnected || activeSocket !== socket) return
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
    removeActiveSocketListeners = removeListeners
  }

  connectSocket()
  return () => {
    disconnected = true
    if (reconnectTimer) {
      clearTimeout(reconnectTimer)
      reconnectTimer = undefined
    }
    const socket = activeSocket
    activeSocket = undefined
    removeActiveSocketListeners?.()
    removeActiveSocketListeners = undefined
    socket?.close()
    if (wasConnected) onConnectedChange(false)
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
