const doctorService = require('../services/doctorService');
const asyncHandler = require('../utils/asyncHandler');

const listDoctors = asyncHandler(async (req, res) => {
  const includeInactive = req.query.includeInactive === 'true' && req.user?.role === 'admin';
  const data = await doctorService.listDoctors({
    specialty: req.query.specialty,
    search: req.query.search,
    includeInactive,
  });

  res.status(200).json({
    success: true,
    data,
  });
});

const getDoctorById = asyncHandler(async (req, res) => {
  const doctor = await doctorService.getDoctorById(req.params.id);
  res.status(200).json({
    success: true,
    data: { doctor },
  });
});

const getDoctorSlots = asyncHandler(async (req, res) => {
  const availability = await doctorService.getDoctorSlots(req.params.id, req.query.date);
  res.status(200).json({
    success: true,
    data: availability,
  });
});

const createDoctor = asyncHandler(async (req, res) => {
  const doctor = await doctorService.createDoctor(req.body || {});
  res.status(201).json({
    success: true,
    message: 'Doctor added successfully.',
    data: { doctor },
  });
});

const updateDoctor = asyncHandler(async (req, res) => {
  const doctor = await doctorService.updateDoctor(req.params.id, req.body || {});
  res.status(200).json({
    success: true,
    message: 'Doctor updated successfully.',
    data: { doctor },
  });
});

module.exports = {
  listDoctors,
  getDoctorById,
  getDoctorSlots,
  createDoctor,
  updateDoctor,
};
