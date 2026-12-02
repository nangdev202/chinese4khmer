/** Process entry: prepares the database, starts HTTP + the payment reconciler, shuts down cleanly. */
import type { Server } from 'node:http'
import { createApp } from './app.js'
import { env } from './config/env.js'
import { describeStartupError } from './database/errors.js'
import { closeDatabase } from './database/pool.js'
import { ensureSchema } from './database/schema.js'
import { startNotificationDispatcher } from './services/notifications/notificationDispatcher.js'
import { startPaymentReconciler } from './services/payments/paymentReconciler.js'
import { startTelegramUpdates } from './services/payments/telegramUpdates.js'

let server: Server | undefined
let stopWorkers: Array<() => void> = []

async function shutdown(signal: string, exitCode = 0) {
  if (signal) console.log(`Received ${signal}; shutting down gracefully`)
  for (const stop of stopWorkers) stop()
  setTimeout(() => process.exit(1), 10_000).unref()
  await new Promise<void>((resolve) => (server?.listening ? server.close(() => resolve()) : resolve()))
  await closeDatabase()
  process.exit(exitCode)
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))

function listen(app: ReturnType<typeof createApp>) {
  return new Promise<Server>((resolve, reject) => {
    const httpServer = app.listen(env.API_PORT)
    httpServer.once('listening', () => resolve(httpServer))
    httpServer.once('error', (error: NodeJS.ErrnoException) => {
      reject(error.code === 'EADDRINUSE'
        ? new Error(`Port ${env.API_PORT} is already in use. Stop the other API process (lsof -i :${env.API_PORT}) or set API_PORT in backend/.env.`)
        : error)
    })
  })
}

async function main() {
  try {
    await ensureSchema()
  } catch (error) {
    console.error(describeStartupError(error))
    return shutdown('', 1)
  }
  try {
    server = await listen(createApp())
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    return shutdown('', 1)
  }
  console.log(`GEMCambo API listening on http://localhost:${env.API_PORT}`)
  stopWorkers = [startPaymentReconciler(), startNotificationDispatcher(), startTelegramUpdates()]
}

void main()
