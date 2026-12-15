const express = require('express');
const router = express.Router();
const {
  getWasteStock,
  submitBuyRequest,
  getB2bRequests,
  approveB2bRequest,
  rejectB2bRequest,
  cancelB2bRequest,
  updateB2bRequestStatus,
} = require('../controllers/b2bController');
const { authenticate, requireRole } = require('../middleware/authMiddleware');

router.get('/waste-stock', getWasteStock);
router.post('/buy-request', authenticate, requireRole('B2B_BUYER', 'ADMIN_RW'), submitBuyRequest);
router.get('/requests', authenticate, requireRole('B2B_BUYER', 'ADMIN_RW'), getB2bRequests);
router.patch('/requests/:id/approve', authenticate, requireRole('ADMIN_RW'), approveB2bRequest);
router.patch('/requests/:id/reject', authenticate, requireRole('ADMIN_RW'), rejectB2bRequest);
router.patch('/requests/:id/cancel', authenticate, requireRole('B2B_BUYER', 'ADMIN_RW'), cancelB2bRequest);
router.patch('/requests/:id/status', authenticate, requireRole('B2B_BUYER', 'ADMIN_RW'), updateB2bRequestStatus);

module.exports = router;
