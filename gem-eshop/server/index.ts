import { createApp } from './app.js'
import { env } from './config/env.js'
import { closeDatabase, ensureSchema } from './db.js'

const app = createApp()
let server: ReturnType<typeof app.listen> | undefined

async function shutdown(signal: string) {
  console.log(`Received ${signal}; shutting down gracefully`)
  if (!server) {
    await closeDatabase()
    process.exit(0)
  }
  server.close(async () => {
    await closeDatabase()
    process.exit(0)
  })
  setTimeout(() => process.exit(1), 10_000).unref()
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))

ensureSchema()
  .then(() => {
    server = app.listen(env.API_PORT, () => {
      console.log(`GEMCambo API listening on http://localhost:${env.API_PORT}`)
    })
  })
  .catch(async (error: unknown) => {
    console.error('Failed to connect to MySQL:', error)
    await closeDatabase()
    process.exitCode = 1
  })
