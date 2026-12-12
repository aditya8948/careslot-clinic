const appointmentService = require('../services/appointmentService');
const asyncHandler = require('../utils/asyncHandler');

const bookAppointment = asyncHandler(async (req, res) => {
  const { doctor_id, appointment_date, time_slot, reason } = req.body || {};
  const appointment = await appointmentService.bookAppointment({
    patientId: req.user.id,
    doctorId: doctor_id,
    appointmentDate: appointment_date,
    timeSlot: time_slot,
    reason,
  });

  res.status(201).json({
    success: true,
    message: 'Appointment booked successfully.',
    data: { appointment },
  });
});

const getMyAppointments = asyncHandler(async (req, res) => {
  const appointments = await appointmentService.getPatientAppointments(req.user.id, {
    status: req.query.status || 'all',
  });

  res.status(200).json({
    success: true,
    data: { appointments },
  });
});

const cancelMyAppointment = asyncHandler(async (req, res) => {
  const appointment = await appointmentService.cancelAppointmentByPatient({
    appointmentId: req.params.id,
    patientId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: 'Appointment cancelled.',
    data: { appointment },
  });
});

const getAllAppointments = asyncHandler(async (req, res) => {
  const appointments = await appointmentService.getAdminAppointments({
    status: req.query.status || 'all',
    doctorId: req.query.doctorId,
    date: req.query.date,
    search: req.query.search,
  });

  res.status(200).json({
    success: true,
    data: { appointments },
  });
});

const getAdminStats = asyncHandler(async (req, res) => {
  const stats = await appointmentService.getAdminStats();
  res.status(200).json({
    success: true,
    data: { stats },
  });
});

const updateAppointmentStatus = asyncHandler(async (req, res) => {
  const { status, doctor_notes } = req.body || {};
  const appointment = await appointmentService.updateAppointmentStatusByAdmin({
    appointmentId: req.params.id,
    status,
    doctorNotes: doctor_notes,
  });

  res.status(200).json({
    success: true,
    message: `Appointment marked as ${appointment.status}.`,
    data: { appointment },
  });
});

module.exports = {
  bookAppointment,
  getMyAppointments,
  cancelMyAppointment,
  getAllAppointments,
  getAdminStats,
  updateAppointmentStatus,
};
