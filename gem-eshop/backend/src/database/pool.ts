/** MySQL connection pool. Creates the database on first use. */
import mysql from 'mysql2/promise'
import { env } from '../config/env.js'

let pool: mysql.Pool | undefined

/** TLS options for hosted databases; verifies the server when a CA certificate is configured. */
function sslOptions() {
  if (!env.MYSQL_SSL) return undefined
  const ca = env.MYSQL_SSL_CA?.replace(/\\n/g, '\n')
  return ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false }
}

export async function getMySQLPool(): Promise<mysql.Pool> {
  if (pool) return pool

  const bootstrap = await mysql.createConnection({
    host: env.MYSQL_HOST,
    port: env.MYSQL_PORT,
    user: env.MYSQL_USER,
    password: env.MYSQL_PASSWORD,
    ssl: sslOptions(),
  })
  try {
    await bootstrap.query(`CREATE DATABASE IF NOT EXISTS \`${env.MYSQL_DATABASE}\``)
  } finally {
    await bootstrap.end()
  }

  pool = mysql.createPool({
    host: env.MYSQL_HOST,
    port: env.MYSQL_PORT,
    user: env.MYSQL_USER,
    password: env.MYSQL_PASSWORD,
    database: env.MYSQL_DATABASE,
    ssl: sslOptions(),
    waitForConnections: true,
    connectionLimit: 10,
    decimalNumbers: true,
  })
  return pool
}

export async function checkDatabaseConnection() {
  const connection = await getMySQLPool()
  await connection.query('SELECT 1')
}

export async function closeDatabase() {
  const activePool = pool
  pool = undefined
  await activePool?.end()
}
