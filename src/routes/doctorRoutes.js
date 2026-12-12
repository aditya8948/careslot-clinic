const express = require('express');
const doctorController = require('../controllers/doctorController');
const { authenticate, optionalAuthenticate, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', optionalAuthenticate, doctorController.listDoctors);
router.get('/:id', doctorController.getDoctorById);
router.get('/:id/slots', doctorController.getDoctorSlots);
router.post('/', authenticate, authorizeRoles('admin'), doctorController.createDoctor);
router.put('/:id', authenticate, authorizeRoles('admin'), doctorController.updateDoctor);

module.exports = router;
