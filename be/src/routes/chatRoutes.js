const express = require('express');
const router = express.Router();
const { processChat, analyzeWasteImage } = require('../controllers/chatController');

router.post('/', processChat);
router.post('/analyze-waste', analyzeWasteImage);

module.exports = router;
