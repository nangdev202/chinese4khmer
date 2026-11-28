const Order = require('../models/orderModel')

async function createOrder(req, res) {
  try {
    res.json(await Order.create(req.body))
  } catch (error) {
    console.error('Failed to create order:', error)
    res.status(500).json({ error: 'Failed to create order' })
  }
}

async function getOrder(req, res, next) {
  try {
    const order = await Order.findById(req.params.id)
    if (!order) {
      return res.status(404).json({ error: 'Order not found' })
    }
    res.json(order)
  } catch (error) {
    next(error)
  }
}

async function listOrders(req, res, next) {
  try {
    res.json(await Order.findByUserId(req.query.userId))
  } catch (error) {
    next(error)
  }
}

module.exports = { createOrder, getOrder, listOrders }
