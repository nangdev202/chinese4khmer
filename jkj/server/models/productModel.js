const { isDatabaseAvailable, pool } = require('../config/database')
const fallbackProducts = require('../data/fallbackProducts')

async function findAll() {
  if (!isDatabaseAvailable()) {
    return fallbackProducts
  }

  try {
    const [rows] = await pool.query('SELECT * FROM products')
    return rows
  } catch (error) {
    console.error('MySQL product query failed:', error.message)
    return fallbackProducts
  }
}

async function findById(id) {
  const products = await findAll()
  return products.find((product) => String(product.id) === String(id)) || null
}

module.exports = { findAll, findById }
