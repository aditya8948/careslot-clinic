const { Op, Transaction } = require('sequelize');
const { sequelize, User, Doctor, Appointment, Payment } = require('../models');
const defaultEmailService = require('./emailService');
const AppError = require('../utils/AppError');
const {
  isValidDateString,
  getWeekdayShort,
  formatLocalDate,
  formatLocalTime,
  parseAvailableDays,
  generateTimeSlots,
} = require('../utils/slotUtils');

const VALID_FILTER_STATUSES = new Set(['all', 'pending', 'confirmed', 'completed', 'cancelled']);
const ADMIN_UPDATABLE_STATUSES = new Set(['confirmed', 'completed', 'cancelled']);

const PATIENT_INCLUDE = {
  model: User,
  as: 'patient',
  attributes: ['name', 'email', 'phone'],
};

const DOCTOR_INCLUDE = {
  model: Doctor,
  as: 'doctor',
  attributes: ['name', 'specialty', 'qualification', 'consultation_fee'],
};

const PAID_PAYMENT_INCLUDE = {
  model: Payment,
  as: 'payment',
  required: false,
  where: { status: 'PAID' },
  attributes: ['order_id', 'status', 'amount'],
};

function formatAppointment(row) {
  if (!row) return null;
  const plain = typeof row.get === 'function' ? row.get({ plain: true }) : row;

  const formatted = {
    id: plain.id,
    patient_id: plain.patient_id,
    doctor_id: plain.doctor_id,
    appointment_date: plain.appointment_date,
    time_slot: plain.time_slot,
    reason: plain.reason,
    status: plain.status,
    doctor_notes: plain.doctor_notes,
    created_at: plain.created_at,
    updated_at: plain.updated_at,
    payment_order_id: plain.payment ? plain.payment.order_id : null,
    payment_status: plain.payment ? plain.payment.status : null,
    paid_amount: plain.payment ? plain.payment.amount : null,
  };

  if (plain.patient) {
    formatted.patient_name = plain.patient.name;
    formatted.patient_email = plain.patient.email;
    formatted.patient_phone = plain.patient.phone;
  }

  if (plain.doctor) {
    formatted.doctor_name = plain.doctor.name;
    formatted.doctor_specialty = plain.doctor.specialty;
    formatted.doctor_qualification = plain.doctor.qualification;
    formatted.consultation_fee = plain.doctor.consultation_fee;
  }

  return formatted;
}

function createAppointmentService({
  sequelizeClient = sequelize,
  DoctorModel = Doctor,
  AppointmentModel = Appointment,
  emailService = defaultEmailService,
  logger = console,
} = {}) {
  async function notifySafely(task, label) {
    try {
      await task();
    } catch (err) {
      logger.error(`Failed to send ${label}:`, err.message);
    }
  }

  async function getAppointmentById(id) {
    const row = await AppointmentModel.findByPk(id, {
      include: [PATIENT_INCLUDE, DOCTOR_INCLUDE, PAID_PAYMENT_INCLUDE],
    });
    return formatAppointment(row);
  }

  async function bookAppointment(
    { patientId, doctorId, appointmentDate, timeSlot, reason },
    now = new Date()
  ) {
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

    const todayStr = formatLocalDate(now);
    const currentTimeStr = formatLocalTime(now);
    if (appointmentDate < todayStr) {
      throw new AppError('Cannot book an appointment for a past date.', 400);
    }

    const created = await sequelizeClient.transaction(async (transaction) => {
      // Lock the doctor row to prevent concurrent bookings for the same slot.
      const doctor = await DoctorModel.findOne({
        where: { id: parsedDoctorId, is_active: true },
        transaction,
        lock: Transaction.LOCK.UPDATE,
      });

      if (!doctor) {
        throw new AppError('Doctor not found or currently unavailable.', 404);
      }

      const weekday = getWeekdayShort(appointmentDate);
      const allowedDays = parseAvailableDays(doctor.available_days);
      if (!allowedDays.includes(weekday)) {
        throw new AppError(`Doctor does not consult on ${weekday}.`, 400);
      }

      const validSlots = generateTimeSlots(
        doctor.start_time,
        doctor.end_time,
        doctor.slot_duration_mins
      );
      if (!validSlots.includes(timeSlot)) {
        throw new AppError('Selected time slot is outside consultation hours.', 400);
      }

      if (appointmentDate === todayStr && timeSlot <= currentTimeStr) {
        throw new AppError('Selected time slot has already passed.', 400);
      }

      const collision = await AppointmentModel.findOne({
        attributes: ['id'],
        where: {
          doctor_id: doctor.id,
          appointment_date: appointmentDate,
          time_slot: timeSlot,
          status: { [Op.ne]: 'cancelled' },
        },
        transaction,
        lock: Transaction.LOCK.UPDATE,
      });

      if (collision) {
        throw new AppError('This time slot is already booked. Please pick another slot.', 409);
      }

      return AppointmentModel.create(
        {
          patient_id: patientId,
          doctor_id: doctor.id,
          appointment_date: appointmentDate,
          time_slot: timeSlot,
          reason: cleanReason,
          status: 'pending',
        },
        { transaction }
      );
    });

    const createdAppointment = await getAppointmentById(created.id);
    await notifySafely(
      () => emailService.sendAppointmentBookedEmail(createdAppointment),
      'appointment booked email'
    );
    return createdAppointment;
  }

  async function getPatientAppointments(patientId, { status = 'all' } = {}) {
    if (!VALID_FILTER_STATUSES.has(status)) {
      throw new AppError('Invalid appointment status filter.', 400);
    }

    const where = { patient_id: patientId };
    if (status && status !== 'all') {
      where.status = status;
    }

    const rows = await AppointmentModel.findAll({
      where,
      include: [DOCTOR_INCLUDE, PAID_PAYMENT_INCLUDE],
      order: [
        ['appointment_date', 'DESC'],
        ['time_slot', 'DESC'],
      ],
    });

    return rows.map(formatAppointment);
  }

  async function getAdminAppointments({ status = 'all', doctorId, date, search } = {}) {
    if (!VALID_FILTER_STATUSES.has(status)) {
      throw new AppError('Invalid appointment status filter.', 400);
    }
    if (date && !isValidDateString(date)) {
      throw new AppError('Invalid date filter. Expected YYYY-MM-DD.', 400);
    }
    if (doctorId && (!Number.isInteger(Number(doctorId)) || Number(doctorId) <= 0)) {
      throw new AppError('Invalid doctor filter.', 400);
    }

    const where = {};
    if (status && status !== 'all') {
      where.status = status;
    }
    if (doctorId) {
      where.doctor_id = Number(doctorId);
    }
    if (date) {
      where.appointment_date = date;
    }
    const cleanSearch = typeof search === 'string' ? search.trim() : '';
    if (cleanSearch) {
      const pattern = `%${cleanSearch}%`;
      where[Op.or] = [
        { reason: { [Op.like]: pattern } },
        { '$patient.name$': { [Op.like]: pattern } },
        { '$doctor.name$': { [Op.like]: pattern } },
      ];
    }

    const rows = await AppointmentModel.findAll({
      where,
      include: [PATIENT_INCLUDE, DOCTOR_INCLUDE, PAID_PAYMENT_INCLUDE],
      subQuery: false,
      order: [
        ['appointment_date', 'DESC'],
        ['time_slot', 'ASC'],
      ],
    });

    return rows.map(formatAppointment);
  }

  async function getAdminStats(now = new Date()) {
    const todayStr = formatLocalDate(now);
    const [
      totalAppointments,
      todayAppointments,
      pendingAppointments,
      confirmedAppointments,
      completedAppointments,
      activeDoctors,
    ] = await Promise.all([
      AppointmentModel.count(),
      AppointmentModel.count({
        where: {
          appointment_date: todayStr,
          status: { [Op.ne]: 'cancelled' },
        },
      }),
      AppointmentModel.count({ where: { status: 'pending' } }),
      AppointmentModel.count({ where: { status: 'confirmed' } }),
      AppointmentModel.count({ where: { status: 'completed' } }),
      DoctorModel.count({ where: { is_active: true } }),
    ]);

    return {
      totalAppointments,
      todayAppointments,
      pendingAppointments,
      confirmedAppointments,
      completedAppointments,
      activeDoctors,
    };
  }

  async function cancelAppointmentByPatient({ appointmentId, patientId }) {
    const parsedId = Number(appointmentId);
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      throw new AppError('Invalid appointment ID.', 400);
    }

    const appointment = await getAppointmentById(parsedId);
    if (!appointment) {
      throw new AppError('Appointment not found.', 404);
    }
    if (appointment.patient_id !== patientId) {
      throw new AppError('You are only allowed to cancel your own appointments.', 403);
    }
    if (!['pending', 'confirmed'].includes(appointment.status)) {
      throw new AppError(`Cannot cancel an appointment that is already ${appointment.status}.`, 400);
    }

    await AppointmentModel.update({ status: 'cancelled' }, { where: { id: appointment.id } });
    return getAppointmentById(appointment.id);
  }

  async function updateAppointmentStatusByAdmin({ appointmentId, status, doctorNotes }) {
    const parsedId = Number(appointmentId);
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      throw new AppError('Invalid appointment ID.', 400);
    }
    if (!ADMIN_UPDATABLE_STATUSES.has(status)) {
      throw new AppError('Status must be confirmed, completed, or cancelled.', 400);
    }

    const appointment = await getAppointmentById(parsedId);
    if (!appointment) {
      throw new AppError('Appointment not found.', 404);
    }
    if (appointment.status === 'cancelled') {
      throw new AppError('Cancelled appointments cannot be modified.', 400);
    }
    if (appointment.status === 'completed' && status !== 'completed') {
      throw new AppError('Completed appointments cannot be changed back.', 400);
    }

    const cleanNotes =
      doctorNotes !== undefined
        ? String(doctorNotes).trim() || null
        : undefined;

    const payload = cleanNotes !== undefined ? { status, doctor_notes: cleanNotes } : { status };
    await AppointmentModel.update(payload, { where: { id: appointment.id } });

    const updatedAppointment = await getAppointmentById(appointment.id);

    if (status === 'cancelled') {
      await notifySafely(
        () => emailService.sendAppointmentCancelledByAdminEmail(updatedAppointment),
        'admin cancellation email'
      );
    }

    return updatedAppointment;
  }

  return {
    getAppointmentById,
    bookAppointment,
    getPatientAppointments,
    getAdminAppointments,
    getAdminStats,
    cancelAppointmentByPatient,
    updateAppointmentStatusByAdmin,
  };
}

const defaultService = createAppointmentService();

module.exports = {
  ...defaultService,
  createAppointmentService,
};
