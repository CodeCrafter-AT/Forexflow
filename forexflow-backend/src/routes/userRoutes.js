const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');

// Enforce authentication on all user routes
router.use(protect);

// Primary authenticated user routes
router.get('/me', userController.getPortfolio);
router.put('/me/symbol', userController.updateSymbol);
router.post('/reset', userController.resetAccount);

// Legacy routes (strictly enforced against req.user)
router.get('/portfolio/:username', userController.getPortfolio);
router.put('/portfolio/:username/symbol', userController.updateSymbol);
router.put('/portfolio/:username/reset', userController.resetAccount);

module.exports = router;
