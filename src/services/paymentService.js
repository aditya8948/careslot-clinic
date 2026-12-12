const crypto = require('crypto');
const { Op } = require('sequelize');
const config = require('../config/env');
const { User, Doctor, Appointment, Payment } = require('../models');
const defaultAppointmentService = require('./appointmentService');
const AppError = require('../utils/AppError');
const { isValidDateString, buildSlotAvailability } = require('../utils/slotUtils');

function normalizeCustomerPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return '9999999999';
}

function createPaymentService({
  cashfreeConfig = config.cashfree,
  UserModel = User,
  DoctorModel = Doctor,
  AppointmentModel = Appointment,
  PaymentModel = Payment,
  appointmentService = defaultAppointmentService,
  fetchFn = fetch,
  logger = console,
} = {}) {
  function isConfigured() {
    return Boolean(cashfreeConfig?.appId && cashfreeConfig?.secretKey && cashfreeConfig?.apiUrl);
  }

  function getClientConfig() {
    return {
      enabled: isConfigured(),
      mode: cashfreeConfig.mode || 'sandbox',
    };
  }

  function getCashfreeHeaders() {
    return {
      'Content-Type': 'application/json',
      'x-api-version': cashfreeConfig.apiVersion || '2023-08-01',
      'x-client-id': cashfreeConfig.appId,
      'x-client-secret': cashfreeConfig.secretKey,
    };
  }

  async function createOrder(
    { patientId, doctorId, appointmentDate, timeSlot, reason, baseUrl },
    now = new Date()
  ) {
    if (!isConfigured()) {
      throw new AppError('Cashfree payment gateway is not configured on the server.', 503);
    }

    const parsedDoctorId = Number(doctorId);
    const cleanReason = typeof reason === 'string' ? reason.trim() : '';

    if (!Number.isInteger(parsedDoctorId) || parsedDoctorId <= 0) {
      throw new AppError('Please select a valid doctor.', 400);
    }
    if (!isValidDateString(appointmentDate)) {
      throw new AppError('Invalid appointment date. Expected YYYY-MM-DD.', 400);
    }
    if (typeof timeSlot !== 'string' || !/^\d{2}:\d{2}$/.test(timeSlot)) {
      throw new AppError('Invalid time slot format. Expected HH:MM.', 400);
    }
    if (cleanReason.length < 3 || cleanReason.length > 300) {
      throw new AppError('Please describe your visit reason (3 to 300 characters).', 400);
    }

    const [patient, doctor, bookedRows] = await Promise.all([
      UserModel.findByPk(patientId, { attributes: ['id', 'name', 'email', 'phone'] }),
      DoctorModel.findByPk(parsedDoctorId),
      AppointmentModel.findAll({
        attributes: ['time_slot'],
        where: {
          doctor_id: parsedDoctorId,
          appointment_date: appointmentDate,
          status: { [Op.ne]: 'cancelled' },
        },
        raw: true,
      }),
    ]);

    if (!patient) {
      throw new AppError('Patient account not found.', 404);
    }
    if (!doctor || !doctor.is_active) {
      throw new AppError('Doctor not found or currently unavailable.', 404);
    }

    const bookedSlots = bookedRows.map((r) => r.time_slot);
    const availability = buildSlotAvailability({
      doctor: doctor.get({ plain: true }),
      dateStr: appointmentDate,
      bookedSlots,
      now,
    });

    if (availability.isPastDate) {
      throw new AppError('Cannot book an appointment for a past date.', 400);
    }
    if (!availability.isWorkingDay) {
      throw new AppError(`Doctor does not consult on ${availability.dayOfWeek}.`, 400);
    }

    const matchedSlot = availability.slots.find((s) => s.time === timeSlot);
    if (!matchedSlot) {
      throw new AppError('Selected time slot is outside consultation hours.', 400);
    }
    if (!matchedSlot.available) {
      if (matchedSlot.reason === 'booked') {
        throw new AppError('This time slot is already booked. Please pick another slot.', 409);
      }
      throw new AppError('Selected time slot has already passed.', 400);
    }

    const amount = Number(Number(doctor.consultation_fee).toFixed(2));
    if (!Number.isFinite(amount) || amount < 1) {
      throw new AppError('Consultation fee must be at least INR 1 for online payment.', 400);
    }

    const orderId = `CS_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const cleanBaseUrl = String(baseUrl || 'http://localhost:3000').replace(/\/+$/, '');

    const requestBody = {
      order_id: orderId,
      order_amount: amount,
      order_currency: 'INR',
      customer_details: {
        customer_id: `patient_${patient.id}`,
        customer_name: patient.name,
        customer_email: patient.email,
        customer_phone: normalizeCustomerPhone(patient.phone),
      },
      order_meta: {
        return_url: `${cleanBaseUrl}/patient.html?order_id={order_id}`,
      },
      order_note: `Consultation with ${doctor.name} on ${appointmentDate} at ${timeSlot}`,
    };

    const response = await fetchFn(cashfreeConfig.apiUrl, {
      method: 'POST',
      headers: getCashfreeHeaders(),
      body: JSON.stringify(requestBody),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.payment_session_id) {
      logger.error('Cashfree create order failed:', data);
      throw new AppError(data.message || 'Unable to initiate payment with Cashfree.', 502);
    }

    await PaymentModel.create({
      order_id: data.order_id || orderId,
      payment_session_id: data.payment_session_id,
      patient_id: patient.id,
      doctor_id: doctor.id,
      appointment_date: appointmentDate,
      time_slot: timeSlot,
      reason: cleanReason,
      amount,
      currency: 'INR',
      status: 'PENDING',
    });

    return {
      orderId: data.order_id || orderId,
      paymentSessionId: data.payment_session_id,
      amount,
      currency: 'INR',
      mode: cashfreeConfig.mode || 'sandbox',
    };
  }

  async function verifyAndConfirmOrder({ orderId, patientId }, now = new Date()) {
    if (!isConfigured()) {
      throw new AppError('Cashfree payment gateway is not configured on the server.', 503);
    }

    const cleanOrderId = typeof orderId === 'string' ? orderId.trim() : '';
    if (!cleanOrderId) {
      throw new AppError('Order ID is required to verify payment.', 400);
    }

    const paymentRecord = await PaymentModel.findOne({ where: { order_id: cleanOrderId } });
    if (!paymentRecord) {
      throw new AppError('Payment order not found.', 404);
    }

    const payment = paymentRecord.get({ plain: true });
    if (payment.patient_id !== patientId) {
      throw new AppError('You do not have access to this payment order.', 403);
    }

    // Idempotent check if user refreshes the return URL after verification
    if (payment.status === 'PAID' && payment.appointment_id) {
      const existingAppointment = await appointmentService.getAppointmentById(payment.appointment_id);
      return {
        paid: true,
        alreadyVerified: true,
        status: 'PAID',
        payment,
        appointment: existingAppointment,
      };
    }

    const response = await fetchFn(
      `${cashfreeConfig.apiUrl}/${encodeURIComponent(cleanOrderId)}`,
      {
        method: 'GET',
        headers: getCashfreeHeaders(),
      }
    );

    const cfOrder = await response.json().catch(() => ({}));
    if (!response.ok) {
      logger.error('Cashfree fetch order failed:', cfOrder);
      throw new AppError(cfOrder.message || 'Unable to verify payment status with Cashfree.', 502);
    }

    const orderStatus = String(cfOrder.order_status || '').toUpperCase();
    if (orderStatus !== 'PAID') {
      if (['EXPIRED', 'TERMINATED', 'CANCELLED'].includes(orderStatus)) {
        await PaymentModel.update({ status: 'FAILED' }, { where: { order_id: cleanOrderId } });
      }
      return {
        paid: false,
        alreadyVerified: false,
        status: orderStatus || 'ACTIVE',
        payment,
        appointment: null,
      };
    }

    let appointment;
    try {
      appointment = await appointmentService.bookAppointment(
        {
          patientId: payment.patient_id,
          doctorId: payment.doctor_id,
          appointmentDate: payment.appointment_date,
          timeSlot: payment.time_slot,
          reason: payment.reason,
        },
        now
      );
    } catch (err) {
      if (err.statusCode === 409) {
        await PaymentModel.update({ status: 'PAID' }, { where: { order_id: cleanOrderId } });
        throw new AppError(
          `Payment received (Order ${cleanOrderId}), but that slot was just taken by another patient. Please contact the clinic for a refund or rescheduling.`,
          409
        );
      }
      throw err;
    }

    await PaymentModel.update(
      {
        status: 'PAID',
        appointment_id: appointment.id,
        cf_payment_id: cfOrder.cf_order_id ? String(cfOrder.cf_order_id) : null,
      },
      { where: { order_id: cleanOrderId } }
    );

    const updatedPaymentRecord = await PaymentModel.findOne({ where: { order_id: cleanOrderId } });
    return {
      paid: true,
      alreadyVerified: false,
      status: 'PAID',
      payment: updatedPaymentRecord ? updatedPaymentRecord.get({ plain: true }) : null,
      appointment,
    };
  }

  return {
    isConfigured,
    getClientConfig,
    createOrder,
    verifyAndConfirmOrder,
  };
}

const defaultService = createPaymentService();

module.exports = {
  ...defaultService,
  createPaymentService,
};
