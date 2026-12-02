/**
 * `npm run admin:grant -- you@example.com`     makes an existing user an administrator.
 * `npm run admin:grant -- you@example.com --revoke` removes admin access.
 * The user must have signed up first. After that, admins can manage roles in /admin/users.
 */
import type { ResultSetHeader } from 'mysql2/promise'
import { closeDatabase, getMySQLPool } from '../database/pool.js'
import { ensureSchema } from '../database/schema.js'
import { describeStartupError } from '../database/errors.js'

async function main() {
  const args = process.argv.slice(2)
  const email = args.find((arg) => !arg.startsWith('--'))?.trim().toLowerCase()
  const revoke = args.includes('--revoke')
  if (!email) {
    console.error('Usage: npm run admin:grant -- <email> [--revoke]')
    process.exitCode = 1
    return
  }
  await ensureSchema()
  const pool = await getMySQLPool()
  const [result] = await pool.execute<ResultSetHeader>(
    "UPDATE users SET isAdmin = ?, status = IF(?, status, 'active') WHERE email = ?",
    [!revoke, revoke, email],
  )
  if (result.affectedRows === 0) {
    console.error(`No user with email ${email}. Sign up in the storefront first.`)
    process.exitCode = 1
  } else {
    console.log(revoke ? `Removed admin access from ${email}` : `${email} is now an administrator. Open /admin in the storefront.`)
  }
}

main()
  .catch((error: unknown) => {
    console.error(describeStartupError(error))
    process.exitCode = 1
  })
  .finally(() => closeDatabase())
