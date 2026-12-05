const express = require('express');
const router = express.Router();
const tradeController = require('../controllers/tradeController');
const validateTrade = require('../middleware/validateTrade');
const { protect } = require('../middleware/authMiddleware');

// Enforce authentication on all trade routes
router.use(protect);

// Primary REST trade routes
router.get('/stats', tradeController.getStats);
router.get('/', tradeController.listTrades);
router.post('/', validateTrade, tradeController.executeTrade);
router.put('/:id/close', tradeController.closeTrade);

// Backwards-compatible legacy routes (strictly enforced against req.user in controller)
router.post('/portfolio/:username/trade', validateTrade, tradeController.executeTrade);
router.put('/portfolio/:username/trade/close', tradeController.closeTrade);
router.get('/stats/:username', tradeController.getStats);

module.exports = router;
