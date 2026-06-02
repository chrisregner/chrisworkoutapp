import { afterEach, describe, expect, it, vi } from 'vitest'
import { connectDevDbBridge } from '../connectDevDbBridge'

type TestSocketEventMap = {
  open: Event
  close: Event
  message: MessageEvent<string>
}

class TestSocket {
  readonly sent: string[] = []
  closed = false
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
    this.closed = true
    this.dispatch('close')
  }

  dispatch<K extends 'open' | 'close'>(type: K) {
    for (const listener of this.listeners[type]) {
      listener(new MessageEvent(type))
    }
  }

  async dispatchMessage(value: unknown) {
    await this.dispatchRawMessage(JSON.stringify(value))
  }

  async dispatchRawMessage(value: string) {
    const promises = [...this.listeners.message]
      .map(listener => listener(new MessageEvent('message', { data: value })))
    await Promise.all(promises)
  }
}

describe('connectDevDbBridge', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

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

  it('does not let enabled true override production containment', () => {
    vi.stubEnv('DEV', false)
    let socketCreated = false
    const disconnect = connectDevDbBridge({
      enabled: true,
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

  it('ignores malformed raw JSON frames', async () => {
    const socket = new TestSocket()
    let executions = 0
    connectDevDbBridge({
      client: { exec: async () => {
        executions += 1
        return []
      } },
      createSocket: () => socket,
      onConnectedChange: () => {},
    })
    await socket.dispatchRawMessage('{')
    expect({ executions, sent: socket.sent }).toEqual({ executions: 0, sent: [] })
  })

  it('ignores wrong-shape JSON messages', async () => {
    const socket = new TestSocket()
    let executions = 0
    connectDevDbBridge({
      client: { exec: async () => {
        executions += 1
        return []
      } },
      createSocket: () => socket,
      onConnectedChange: () => {},
    })
    await socket.dispatchMessage({ type: 'execute', requestId: 'request-1' })
    expect({ executions, sent: socket.sent }).toEqual({ executions: 0, sent: [] })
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

  it('reconnects after an unexpected close and reports a later socket opening', () => {
    vi.useFakeTimers()
    const sockets = [new TestSocket(), new TestSocket()]
    const createdSockets: TestSocket[] = []
    const states: boolean[] = []
    connectDevDbBridge({
      client: { exec: async () => [] },
      createSocket: () => {
        const socket = sockets.shift() ?? new TestSocket()
        createdSockets.push(socket)
        return socket
      },
      onConnectedChange: connected => states.push(connected),
    })
    const firstSocket = createdSockets[0]
    firstSocket.dispatch('open')
    firstSocket.dispatch('close')
    vi.runAllTimers()
    const replacementSocket = createdSockets[1]
    replacementSocket.dispatch('open')
    expect(states).toEqual([true, false, true])
  })

  it('does not report disconnected when socket never opened before disconnect', () => {
    const states: boolean[] = []
    const disconnect = connectDevDbBridge({
      client: { exec: async () => [] },
      createSocket: () => new TestSocket(),
      onConnectedChange: connected => states.push(connected),
    })
    disconnect()
    expect(states).toEqual([])
  })

  it('disconnect cancels a pending reconnect and creates no replacement socket', () => {
    vi.useFakeTimers()
    const socket = new TestSocket()
    let socketsCreated = 0
    const disconnect = connectDevDbBridge({
      client: { exec: async () => [] },
      createSocket: () => {
        socketsCreated += 1
        return socket
      },
      onConnectedChange: () => {},
    })
    socket.dispatch('close')
    disconnect()
    vi.runAllTimers()
    expect(socketsCreated).toBe(1)
  })

  it('stops reconnecting after a finite number of consecutive failures without connecting', () => {
    vi.useFakeTimers()
    const sockets: TestSocket[] = []
    connectDevDbBridge({
      client: { exec: async () => [] },
      createSocket: () => {
        const socket = new TestSocket()
        sockets.push(socket)
        return socket
      },
      onConnectedChange: () => {},
    })
    for (let index = 0; index < 20; index += 1) {
      if (!sockets[index]) break
      sockets[index].dispatch('close')
      vi.runAllTimers()
    }
    expect(sockets).toHaveLength(4)
  })

  it('resets reconnect budget after each successful connection', () => {
    vi.useFakeTimers()
    const sockets: TestSocket[] = []
    connectDevDbBridge({
      client: { exec: async () => [] },
      createSocket: () => {
        const socket = new TestSocket()
        sockets.push(socket)
        return socket
      },
      onConnectedChange: () => {},
    })
    // Two successful open+close cycles — each resets the budget
    sockets[0].dispatch('open')
    sockets[0].dispatch('close')
    vi.runAllTimers()
    sockets[1].dispatch('open')
    sockets[1].dispatch('close')
    vi.runAllTimers()
    // Budget is reset; reconnect 3 more times before giving up
    for (let index = 2; index < 20; index += 1) {
      if (!sockets[index]) break
      sockets[index].dispatch('close')
      vi.runAllTimers()
    }
    // socket 0 open/close, socket 1 open/close (budget resets), then 3 consecutive failures: sockets 2-4
    expect(sockets).toHaveLength(5)
  })

  it('disconnect removes listeners, closes the socket, and reports disconnected', async () => {
    const socket = new TestSocket()
    const states: boolean[] = []
    let executions = 0
    const disconnect = connectDevDbBridge({
      client: { exec: async () => {
        executions += 1
        return []
      } },
      createSocket: () => socket,
      onConnectedChange: connected => states.push(connected),
    })
    socket.dispatch('open')
    disconnect()
    await socket.dispatchMessage({ type: 'execute', requestId: 'request-1', sql: 'SELECT 1' })
    expect({ closed: socket.closed, executions, states }).toEqual({
      closed: true,
      executions: 0,
      states: [true, false],
    })
  })

  it('does not send a late result after disconnect while SQL is in flight', async () => {
    const socket = new TestSocket()
    let resolveExec: ((value: []) => void) | undefined
    const disconnect = connectDevDbBridge({
      client: { exec: () => new Promise<[]>(resolve => {
        resolveExec = resolve
      }) },
      createSocket: () => socket,
      onConnectedChange: () => {},
    })
    const dispatch = socket.dispatchMessage({ type: 'execute', requestId: 'request-1', sql: 'SELECT 1' })
    disconnect()
    resolveExec?.([])
    await dispatch
    expect(socket.sent).toEqual([])
  })

  it('does not send a late error after disconnect while SQL is in flight', async () => {
    const socket = new TestSocket()
    let rejectExec: ((reason?: unknown) => void) | undefined
    const disconnect = connectDevDbBridge({
      client: { exec: () => new Promise<[]>((_, reject) => {
        rejectExec = reject
      }) },
      createSocket: () => socket,
      onConnectedChange: () => {},
    })
    const dispatch = socket.dispatchMessage({ type: 'execute', requestId: 'request-1', sql: 'bad sql' })
    disconnect()
    rejectExec?.(new Error('bad sql'))
    await dispatch
    expect(socket.sent).toEqual([])
  })
})
