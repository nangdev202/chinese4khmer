function validateOrder(req, res, next) {
  const { userId, items, totalAmount, paymentMethod } = req.body || {}
  const validItems = Array.isArray(items) && items.length > 0 && items.every((item) =>
    item !== null
    && typeof item === 'object'
    && Number.isInteger(Number(item.productId))
    && Number(item.productId) > 0
    && Number.isInteger(Number(item.quantity))
    && Number(item.quantity) > 0
    && Number.isFinite(Number(item.price))
    && Number(item.price) >= 0,
  )

  if (
    !Number.isInteger(Number(userId))
    || Number(userId) <= 0
    || !validItems
    || !Number.isFinite(Number(totalAmount))
    || Number(totalAmount) < 0
    || typeof paymentMethod !== 'string'
    || paymentMethod.trim().length === 0
  ) {
    return res.status(400).json({ error: 'Invalid order request' })
  }

  next()
}

module.exports = validateOrder
