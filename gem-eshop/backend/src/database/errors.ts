import { env } from '../config/env.js'

/** Turns common MySQL connection failures into an actionable one-line message. */
export function describeStartupError(error: unknown) {
  const code = (error as { code?: string } | null)?.code
  const target = `${env.MYSQL_HOST}:${env.MYSQL_PORT}`
  switch (code) {
    case 'ECONNREFUSED':
      return `MySQL is not running at ${target}. Start it (XAMPP: /Applications/XAMPP/xamppfiles/bin/mysql.server start) and try again.`
    case 'ENOTFOUND':
      return `MySQL host "${env.MYSQL_HOST}" was not found. Check MYSQL_HOST in backend/.env.`
    case 'ER_ACCESS_DENIED_ERROR':
      return `MySQL rejected user "${env.MYSQL_USER}". Check MYSQL_USER and MYSQL_PASSWORD in backend/.env.`
    case 'ER_DBACCESS_DENIED_ERROR':
      return `MySQL user "${env.MYSQL_USER}" cannot create or open database "${env.MYSQL_DATABASE}". Grant it access.`
    default:
      return error instanceof Error ? `Database setup failed: ${error.stack ?? error.message}` : `Database setup failed: ${String(error)}`
  }
}
