import { Router } from 'express'
import { adminController } from '../controllers/adminController.js'
import { adminRequired } from '../middleware/adminRequired.js'
import { asyncHandler } from '../middleware/asyncHandler.js'
import { authRequired } from '../middleware/authMiddleware.js'

/** /api/admin: administrator-only management API used by the admin panel. */
export const adminRoutes = Router()

adminRoutes.use(authRequired, adminRequired)

adminRoutes.get('/dashboard', asyncHandler(adminController.dashboard))
adminRoutes.get('/reports/sales', asyncHandler(adminController.report))
adminRoutes.post('/pos/quote', asyncHandler(adminController.posQuote))
adminRoutes.post('/pos/sales', asyncHandler(adminController.posSell))
adminRoutes.post('/pos/orders/:orderId/khqr', asyncHandler(adminController.posKhqr))
adminRoutes.post('/pos/orders/:orderId/check', asyncHandler(adminController.posCheck))
adminRoutes.get('/balances', asyncHandler(adminController.balances))
adminRoutes.get('/integrations', adminController.integrations)

adminRoutes.get('/orders', asyncHandler(adminController.listOrders))
adminRoutes.get('/orders/:orderId', asyncHandler(adminController.orderDetail))
adminRoutes.patch('/orders/:orderId/status', asyncHandler(adminController.updateOrderStatus))
adminRoutes.get('/orders/:orderId/events', asyncHandler(adminController.orderEvents))
adminRoutes.put('/orders/:orderId/items/:itemId/delivery', asyncHandler(adminController.deliverItem))

adminRoutes.get('/products', asyncHandler(adminController.listProducts))
adminRoutes.post('/products', asyncHandler(adminController.createProduct))
adminRoutes.patch('/products/:productId', asyncHandler(adminController.updateProduct))
adminRoutes.post('/products/bulk', asyncHandler(adminController.bulkProducts))
adminRoutes.get('/categories', asyncHandler(adminController.categories))
adminRoutes.post('/categories', asyncHandler(adminController.createCategory))

adminRoutes.get('/inventory', asyncHandler(adminController.inventory))
adminRoutes.get('/inventory/:productId', asyncHandler(adminController.inventoryDetail))
adminRoutes.patch('/inventory/:productId', asyncHandler(adminController.configureStock))
adminRoutes.post('/inventory/:productId/adjustments', asyncHandler(adminController.adjustStock))
adminRoutes.post('/inventory/:productId/codes', asyncHandler(adminController.addCodes))
adminRoutes.delete('/inventory/:productId/codes/:codeId', asyncHandler(adminController.voidCode))

adminRoutes.get('/users', asyncHandler(adminController.listUsers))
adminRoutes.get('/users/:userId', asyncHandler(adminController.userDetail))
adminRoutes.patch('/users/:userId', asyncHandler(adminController.updateUser))
adminRoutes.post('/users/:userId/wallet-adjustments', asyncHandler(adminController.adjustWallet))

adminRoutes.get('/tickets', asyncHandler(adminController.listTickets))
adminRoutes.get('/tickets/:ticketId', asyncHandler(adminController.ticketDetail))
adminRoutes.post('/tickets/:ticketId/replies', asyncHandler(adminController.replyTicket))
adminRoutes.patch('/tickets/:ticketId', asyncHandler(adminController.updateTicket))

adminRoutes.get('/payments', asyncHandler(adminController.listPayments))
adminRoutes.get('/notifications', asyncHandler(adminController.listNotifications))
adminRoutes.post('/notifications/test', asyncHandler(adminController.testAlert))
adminRoutes.post('/notifications/:notificationId/retry', asyncHandler(adminController.retryNotification))

adminRoutes.get('/search', asyncHandler(adminController.search))
adminRoutes.get('/fulfillment', asyncHandler(adminController.fulfillment))
adminRoutes.get('/activity', asyncHandler(adminController.activity))

adminRoutes.get('/notes', asyncHandler(adminController.listNotes))
adminRoutes.post('/notes', asyncHandler(adminController.addNote))
adminRoutes.delete('/notes/:noteId', asyncHandler(adminController.deleteNote))

adminRoutes.get('/promotions', asyncHandler(adminController.listPromotions))
adminRoutes.post('/promotions', asyncHandler(adminController.createPromotion))
adminRoutes.get('/promotions/:promotionId', asyncHandler(adminController.promotion))
adminRoutes.put('/promotions/:promotionId', asyncHandler(adminController.updatePromotion))
adminRoutes.patch('/promotions/:promotionId/active', asyncHandler(adminController.setPromotionActive))
adminRoutes.delete('/promotions/:promotionId', asyncHandler(adminController.deletePromotion))

adminRoutes.get('/settings/store', asyncHandler(adminController.storeSettings))
adminRoutes.put('/settings/store', asyncHandler(adminController.updateStoreSettings))

adminRoutes.get('/suppliers', asyncHandler(adminController.listSuppliers))
adminRoutes.post('/suppliers', asyncHandler(adminController.createSupplier))
adminRoutes.put('/suppliers/:supplierId', asyncHandler(adminController.updateSupplier))
adminRoutes.get('/expense-categories', asyncHandler(adminController.expenseCategories))
adminRoutes.get('/expenses', asyncHandler(adminController.listExpenses))
adminRoutes.post('/expenses', asyncHandler(adminController.createExpense))

adminRoutes.get('/export/orders.csv', asyncHandler(adminController.exportOrders))
adminRoutes.get('/export/payments.csv', asyncHandler(adminController.exportPayments))
adminRoutes.get('/export/customers.csv', asyncHandler(adminController.exportCustomers))
