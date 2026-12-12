const express = require('express');
const paymentController = require('../controllers/paymentController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/config', paymentController.getPaymentConfig);
router.post('/create-order', authenticate, authorizeRoles('patient'), paymentController.createOrder);
router.post('/verify', authenticate, authorizeRoles('patient'), paymentController.verifyOrder);

module.exports = router;
