const express = require('express');
const router = express.Router();
const {
  createOrder,
  getMyOrders,
  getAdminOrders,
  updateOrderStatus,
  createBulkOrder,
  payOrder,
  cancelOrder,
  completeOrder,
} = require('../controllers/orderController');
const { authenticate, requireRole } = require('../middleware/authMiddleware');

router.post('/', authenticate, createOrder);
router.post('/bulk', authenticate, createBulkOrder);
router.get('/my', authenticate, getMyOrders);
router.get('/admin', authenticate, requireRole('ADMIN_RW'), getAdminOrders);
router.patch('/:id/status', authenticate, requireRole('ADMIN_RW'), updateOrderStatus);
router.post('/:id/pay', authenticate, payOrder);
router.post('/:id/cancel', authenticate, cancelOrder);
router.post('/:id/complete', authenticate, completeOrder);

module.exports = router;
