const paymentService = require('../services/paymentService');
const asyncHandler = require('../utils/asyncHandler');

const getPaymentConfig = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    data: paymentService.getClientConfig(),
  });
});

const createOrder = asyncHandler(async (req, res) => {
  const { doctor_id, appointment_date, time_slot, reason } = req.body || {};
  const baseUrl = `${req.protocol}://${req.get('host')}`;

  const order = await paymentService.createOrder({
    patientId: req.user.id,
    doctorId: doctor_id,
    appointmentDate: appointment_date,
    timeSlot: time_slot,
    reason,
    baseUrl,
  });

  res.status(201).json({
    success: true,
    message: 'Payment order created.',
    data: order,
  });
});

const verifyOrder = asyncHandler(async (req, res) => {
  const { order_id } = req.body || {};
  const result = await paymentService.verifyAndConfirmOrder({
    orderId: order_id,
    patientId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: result.paid
      ? 'Payment verified and appointment booked.'
      : `Payment status is ${result.status}.`,
    data: result,
  });
});

module.exports = {
  getPaymentConfig,
  createOrder,
  verifyOrder,
};
