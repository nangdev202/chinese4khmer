const express = require('express')
const ProductController = require('../controllers/productController')

const router = express.Router()

router.get('/', ProductController.listProducts)
router.get('/:id', ProductController.getProduct)

module.exports = router
