import 'dotenv/config'
import http from 'http'
import { WebSocketServer, WebSocket } from 'ws'
import { Session } from './session'

const PORT = parseInt(process.env.PORT ?? '8080', 10)
const ORIGIN = process.env.CORS_ORIGIN ?? 'http://localhost:3000'

const sessions = new Map<string, Session>()

const httpServer = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', ORIGIN)
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return }

  if (req.url === '/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ status: 'ok', sessions: sessions.size, ts: Date.now() }))
    return
  }

  res.writeHead(404); res.end('Not found')
})

const wss = new WebSocketServer({ server: httpServer })

wss.on('connection', (ws: WebSocket) => {
  const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  const session = new Session(sessionId, ws)
  sessions.set(sessionId, session)

  console.log(`[gateway] connected: ${sessionId} (total: ${sessions.size})`)
  ws.send(JSON.stringify({ type: 'connected', sessionId }))

  ws.on('message', (data) => {
    try {
      session.handleMessage(data.toString())
    } catch (e) {
      console.error(`[gateway] session ${sessionId} error:`, e)
    }
  })

  ws.on('close', () => {
    console.log(`[gateway] disconnected: ${sessionId}`)
    session.dispose()
    sessions.delete(sessionId)
  })

  ws.on('error', (err) => {
    console.error(`[gateway] ws error ${sessionId}:`, err.message)
  })
})

httpServer.listen(PORT, '127.0.0.1', () => {
  console.log(`[gateway] listening on ws://127.0.0.1:${PORT}`)
  console.log(`[gateway] health -> http://127.0.0.1:${PORT}/health`)
})

process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)

function shutdown() {
  console.log('[gateway] shutting down...')
  sessions.forEach(s => s.dispose())
  wss.close(() => httpServer.close(() => process.exit(0)))
}
