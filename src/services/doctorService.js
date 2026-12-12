const { Op, fn, col } = require('sequelize');
const { Doctor, Appointment } = require('../models');
const AppError = require('../utils/AppError');
const {
  WEEKDAYS,
  isValidDateString,
  parseTimeToMinutes,
  parseAvailableDays,
  buildSlotAvailability,
} = require('../utils/slotUtils');

function normalizeAvailableDays(daysInput) {
  const days = Array.isArray(daysInput) ? daysInput : parseAvailableDays(daysInput);
  const validDays = days.filter((d) => WEEKDAYS.includes(d));
  if (validDays.length === 0) {
    throw new AppError('Please provide at least one valid working day (Mon..Sun).', 400);
  }
  return Array.from(new Set(validDays)).join(',');
}

function validateSchedule(startTime, endTime, slotDurationMins) {
  let startMins;
  let endMins;
  try {
    startMins = parseTimeToMinutes(startTime);
    endMins = parseTimeToMinutes(endTime);
  } catch (err) {
    throw new AppError(err.message, 400);
  }

  if (startMins >= endMins) {
    throw new AppError('End time must be after start time.', 400);
  }

  const duration = Number(slotDurationMins);
  if (!Number.isInteger(duration) || duration < 10 || duration > 120) {
    throw new AppError('Slot duration must be between 10 and 120 minutes.', 400);
  }
}

function createDoctorService({
  DoctorModel = Doctor,
  AppointmentModel = Appointment,
} = {}) {
  async function listDoctors({ specialty, search, includeInactive = false } = {}) {
    const cleanSpecialty = typeof specialty === 'string' ? specialty.trim() : '';
    const cleanSearch = typeof search === 'string' ? search.trim() : '';

    const where = {};
    if (!includeInactive) {
      where.is_active = true;
    }
    if (cleanSpecialty && cleanSpecialty !== 'all') {
      where.specialty = cleanSpecialty;
    }
    if (cleanSearch) {
      const pattern = `%${cleanSearch}%`;
      where[Op.or] = [
        { name: { [Op.like]: pattern } },
        { specialty: { [Op.like]: pattern } },
        { qualification: { [Op.like]: pattern } },
      ];
    }

    const [doctorRows, specialtyRows] = await Promise.all([
      DoctorModel.findAll({ where, order: [['id', 'ASC']] }),
      DoctorModel.findAll({
        attributes: [[fn('DISTINCT', col('specialty')), 'specialty']],
        where: { is_active: true },
        order: [['specialty', 'ASC']],
        raw: true,
      }),
    ]);

    return {
      doctors: doctorRows.map((d) => d.get({ plain: true })),
      specialties: specialtyRows.map((r) => r.specialty),
    };
  }

  async function getDoctorById(id) {
    const doctorId = Number(id);
    if (!Number.isInteger(doctorId) || doctorId <= 0) {
      throw new AppError('Invalid doctor ID.', 400);
    }

    const doctor = await DoctorModel.findByPk(doctorId);
    if (!doctor) {
      throw new AppError('Doctor not found.', 404);
    }
    return doctor.get({ plain: true });
  }

  async function getDoctorSlots(id, dateStr, now = new Date()) {
    const doctor = await getDoctorById(id);
    if (!doctor.is_active) {
      throw new AppError('This doctor is currently unavailable for booking.', 400);
    }
    if (!isValidDateString(dateStr)) {
      throw new AppError('Invalid date format. Expected YYYY-MM-DD.', 400);
    }

    const bookedRows = await AppointmentModel.findAll({
      attributes: ['time_slot'],
      where: {
        doctor_id: doctor.id,
        appointment_date: dateStr,
        status: { [Op.ne]: 'cancelled' },
      },
      order: [['time_slot', 'ASC']],
      raw: true,
    });

    const bookedSlots = bookedRows.map((r) => r.time_slot);
    return buildSlotAvailability({ doctor, dateStr, bookedSlots, now });
  }

  async function createDoctor(payload) {
    const name = typeof payload.name === 'string' ? payload.name.trim() : '';
    const specialty = typeof payload.specialty === 'string' ? payload.specialty.trim() : '';
    const qualification = typeof payload.qualification === 'string' ? payload.qualification.trim() : '';
    const experienceYears = Number(payload.experience_years ?? 1);
    const consultationFee = Number(payload.consultation_fee ?? 500);
    const startTime = payload.start_time || '09:00';
    const endTime = payload.end_time || '17:00';
    const slotDuration = Number(payload.slot_duration_mins ?? 30);

    if (name.length < 2 || specialty.length < 2 || qualification.length < 2) {
      throw new AppError('Name, specialty, and qualification are required.', 400);
    }
    if (!Number.isFinite(experienceYears) || experienceYears < 0) {
      throw new AppError('Experience years must be 0 or greater.', 400);
    }
    if (!Number.isFinite(consultationFee) || consultationFee < 0) {
      throw new AppError('Consultation fee must be 0 or greater.', 400);
    }

    validateSchedule(startTime, endTime, slotDuration);
    const availableDays = normalizeAvailableDays(payload.available_days || 'Mon,Tue,Wed,Thu,Fri');

    const created = await DoctorModel.create({
      name,
      specialty,
      qualification,
      experience_years: Math.floor(experienceYears),
      consultation_fee: consultationFee,
      bio: typeof payload.bio === 'string' ? payload.bio.trim() : null,
      available_days: availableDays,
      start_time: startTime,
      end_time: endTime,
      slot_duration_mins: slotDuration,
      is_active: payload.is_active !== undefined ? Boolean(payload.is_active) : true,
    });

    return created.get({ plain: true });
  }

  async function updateDoctor(id, payload) {
    const existing = await getDoctorById(id);
    const updates = {};

    if (payload.name !== undefined) {
      const name = String(payload.name).trim();
      if (name.length < 2) throw new AppError('Doctor name must be at least 2 characters.', 400);
      updates.name = name;
    }
    if (payload.specialty !== undefined) {
      const specialty = String(payload.specialty).trim();
      if (specialty.length < 2) throw new AppError('Specialty is required.', 400);
      updates.specialty = specialty;
    }
    if (payload.qualification !== undefined) {
      const qualification = String(payload.qualification).trim();
      if (qualification.length < 2) throw new AppError('Qualification is required.', 400);
      updates.qualification = qualification;
    }
    if (payload.experience_years !== undefined) {
      const exp = Number(payload.experience_years);
      if (!Number.isFinite(exp) || exp < 0) {
        throw new AppError('Experience years must be 0 or greater.', 400);
      }
      updates.experience_years = Math.floor(exp);
    }
    if (payload.consultation_fee !== undefined) {
      const fee = Number(payload.consultation_fee);
      if (!Number.isFinite(fee) || fee < 0) {
        throw new AppError('Consultation fee must be 0 or greater.', 400);
      }
      updates.consultation_fee = fee;
    }
    if (payload.bio !== undefined) {
      updates.bio = payload.bio ? String(payload.bio).trim() : null;
    }
    if (payload.available_days !== undefined) {
      updates.available_days = normalizeAvailableDays(payload.available_days);
    }
    if (payload.is_active !== undefined) {
      updates.is_active = Boolean(payload.is_active);
    }

    const nextStart = payload.start_time ?? existing.start_time;
    const nextEnd = payload.end_time ?? existing.end_time;
    const nextDuration = payload.slot_duration_mins ?? existing.slot_duration_mins;
    if (
      payload.start_time !== undefined ||
      payload.end_time !== undefined ||
      payload.slot_duration_mins !== undefined
    ) {
      validateSchedule(nextStart, nextEnd, nextDuration);
      updates.start_time = nextStart;
      updates.end_time = nextEnd;
      updates.slot_duration_mins = Number(nextDuration);
    }

    if (Object.keys(updates).length > 0) {
      await DoctorModel.update(updates, { where: { id: existing.id } });
    }

    return getDoctorById(existing.id);
  }

  return {
    listDoctors,
    getDoctorById,
    getDoctorSlots,
    createDoctor,
    updateDoctor,
  };
}

const defaultService = createDoctorService();

module.exports = {
  ...defaultService,
  createDoctorService,
};
