/** `npm run migrate`: creates/updates the MySQL schema and seeds the catalog, then exits. */
import { env } from '../config/env.js'
import { closeDatabase } from '../database/pool.js'
import { ensureSchema } from '../database/schema.js'
import { describeStartupError } from '../database/errors.js'

async function migrate() {
  await ensureSchema()
  console.log(`Ensured MySQL schema for ${env.MYSQL_DATABASE}`)
  await closeDatabase()
}

migrate().catch(async (error: unknown) => {
  console.error(describeStartupError(error))
  await closeDatabase()
  process.exitCode = 1
})
