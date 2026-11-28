const app = require('./app')
const { closeDatabase, initializeDatabase } = require('./config/database')
const { port } = require('./config/env')

initializeDatabase()

const server = app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`)
})

async function shutdown(signal) {
  console.log(`${signal} received; shutting down server`)
  server.close(async () => {
    try {
      await closeDatabase()
      process.exitCode = 0
    } catch (error) {
      console.error('Failed to close database pool:', error)
      process.exitCode = 1
    }
  })
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
