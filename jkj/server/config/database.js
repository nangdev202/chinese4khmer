const mysql = require('mysql2/promise')
const { database: databaseConfig } = require('./env')

const pool = mysql.createPool(databaseConfig)
let available = false

async function initializeDatabase() {
  let connection
  try {
    connection = await pool.getConnection()
    available = true
    console.log('Connected to MySQL database')
  } catch (error) {
    available = false
    console.warn('MySQL unavailable; using in-memory product data:', error.message)
  } finally {
    connection?.release()
  }
}

function isDatabaseAvailable() {
  return available
}

function markDatabaseUnavailable() {
  available = false
}

async function closeDatabase() {
  await pool.end()
}

module.exports = {
  pool,
  initializeDatabase,
  isDatabaseAvailable,
  markDatabaseUnavailable,
  closeDatabase,
}
