const express = require('express');
const router = express.Router();
const { getCommunityAnalytics, getNotifications, getAdminFinancialReport } = require('../controllers/analyticsController');
const { authenticate, requireRole } = require('../middleware/authMiddleware');

router.get('/community', getCommunityAnalytics);
router.get('/notifications', authenticate, getNotifications);
router.get('/admin-report', authenticate, requireRole('ADMIN_RW', 'SUPER_ADMIN'), getAdminFinancialReport);

module.exports = router;

