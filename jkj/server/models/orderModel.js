const { isDatabaseAvailable, pool } = require('../config/database')

async function create({ userId, items, totalAmount, paymentMethod }) {
  if (!isDatabaseAvailable()) {
    const orderId = Math.floor(Math.random() * 100000)
    return {
      success: true,
      orderId,
      message: 'Order created (demo mode - MySQL not configured)',
    }
  }

  const connection = await pool.getConnection()
  let transactionStarted = false
  try {
    await connection.beginTransaction()
    transactionStarted = true

    const [orderResult] = await connection.query(
      'INSERT INTO orders (user_id, total_amount, payment_method, status) VALUES (?, ?, ?, ?)',
      [userId, totalAmount, paymentMethod, 'pending'],
    )
    const orderId = orderResult.insertId

    for (const item of items) {
      await connection.query(
        'INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)',
        [orderId, item.productId, item.quantity, item.price],
      )
      await connection.query(
        'UPDATE products SET sold_count = sold_count + ? WHERE id = ?',
        [item.quantity, item.productId],
      )
    }

    await connection.commit()
    return { success: true, orderId }
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback()
      } catch (rollbackError) {
        console.error('Failed to roll back order transaction:', rollbackError)
      }
    }
    throw error
  } finally {
    connection.release()
  }
}

async function findById(id) {
  if (!isDatabaseAvailable()) {
    return { id, status: 'demo_mode', message: 'MySQL not configured' }
  }

  const [rows] = await pool.query(
    'SELECT o.*, u.name, u.email FROM orders o JOIN users u ON o.user_id = u.id WHERE o.id = ?',
    [id],
  )
  return rows[0] || null
}

async function findByUserId(userId) {
  if (!isDatabaseAvailable()) {
    return []
  }

  const [rows] = await pool.query(
    'SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC',
    [userId],
  )
  return rows
}

module.exports = { create, findById, findByUserId }
