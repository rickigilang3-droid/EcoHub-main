const express = require('express');
const router = express.Router();
const {
  getMe,
  getUserByQr,
  searchUser,
  getCitizens,
  getCitizenDetail,
  createCitizen,
  updateCitizen,
  deleteCitizen,
  verifyCertificate,
} = require('../controllers/userController');
const { authenticate, requireRole } = require('../middleware/authMiddleware');

// Public Certificate Verification Route (No Auth Required for QR scanning)
router.get('/verify-certificate/:certNumber', verifyCertificate);

router.get('/me', authenticate, getMe);
router.get('/search', authenticate, requireRole('ADMIN_RW'), searchUser);
router.get('/citizens', authenticate, requireRole('ADMIN_RW'), getCitizens);
router.post('/citizens', authenticate, requireRole('ADMIN_RW'), createCitizen);
router.get('/citizens/:id', authenticate, requireRole('ADMIN_RW'), getCitizenDetail);
router.patch('/citizens/:id', authenticate, requireRole('ADMIN_RW'), updateCitizen);
router.delete('/citizens/:id', authenticate, requireRole('ADMIN_RW'), deleteCitizen);
router.get('/by-qr/:qr_code_id', authenticate, requireRole('ADMIN_RW'), getUserByQr);

module.exports = router;
