const express = require('express');
const appointmentController = require('../controllers/appointmentController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

// Patient endpoints
router.post('/', authenticate, authorizeRoles('patient'), appointmentController.bookAppointment);
router.get('/my', authenticate, authorizeRoles('patient'), appointmentController.getMyAppointments);
router.patch(
  '/:id/cancel',
  authenticate,
  authorizeRoles('patient'),
  appointmentController.cancelMyAppointment
);

// Admin / Clinic Manager endpoints
router.get('/stats', authenticate, authorizeRoles('admin'), appointmentController.getAdminStats);
router.get('/', authenticate, authorizeRoles('admin'), appointmentController.getAllAppointments);
router.patch(
  '/:id/status',
  authenticate,
  authorizeRoles('admin'),
  appointmentController.updateAppointmentStatus
);

module.exports = router;
