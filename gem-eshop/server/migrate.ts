import { closeDatabase, ensureSchema } from './db.js'
import { env } from './config/env.js'

async function migrate() {
  await ensureSchema()
  console.log(`Ensured MySQL schema for ${env.MYSQL_DATABASE}`)
  await closeDatabase()
}

migrate().catch(async (error: unknown) => {
  console.error(error)
  await closeDatabase()
  process.exitCode = 1
})
