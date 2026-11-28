const Product = require('../models/productModel')

async function listProducts(_req, res, next) {
  try {
    res.json(await Product.findAll())
  } catch (error) {
    next(error)
  }
}

async function getProduct(req, res, next) {
  try {
    const product = await Product.findById(req.params.id)
    if (!product) {
      return res.status(404).json({ error: 'Product not found' })
    }
    res.json(product)
  } catch (error) {
    next(error)
  }
}

module.exports = { listProducts, getProduct }
