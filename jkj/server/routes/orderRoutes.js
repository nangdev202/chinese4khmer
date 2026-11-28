const express = require('express')
const OrderController = require('../controllers/orderController')
const validateOrder = require('../middleware/validateOrder')

const router = express.Router()

router.get('/', OrderController.listOrders)
router.post('/', validateOrder, OrderController.createOrder)
router.get('/:id', OrderController.getOrder)

module.exports = router
