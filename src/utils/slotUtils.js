const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Validates 'YYYY-MM-DD' format and ensures the calendar date actually exists.
 * @param {string} dateStr
 * @returns {boolean}
 */
function isValidDateString(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Returns the 3-letter weekday name ('Sun'..'Sat') for a 'YYYY-MM-DD' string.
 * @param {string} dateStr
 * @returns {string}
 */
function getWeekdayShort(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return WEEKDAYS[date.getUTCDay()];
}

/**
 * Converts 'HH:MM' into total minutes since midnight.
 * @param {string} timeStr
 * @returns {number}
 */
function parseTimeToMinutes(timeStr) {
  if (typeof timeStr !== 'string' || !/^\d{2}:\d{2}$/.test(timeStr)) {
    throw new Error(`Invalid time format: "${timeStr}". Expected HH:MM.`);
  }
  const [hours, minutes] = timeStr.split(':').map(Number);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    throw new Error(`Out-of-range time value: "${timeStr}".`);
  }
  return hours * 60 + minutes;
}

/**
 * Formats total minutes since midnight into 'HH:MM'.
 * @param {number} totalMinutes
 * @returns {string}
 */
function minutesToTime(totalMinutes) {
  const hours = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const minutes = String(totalMinutes % 60).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/**
 * Formats a Date into local 'YYYY-MM-DD'.
 * @param {Date} date
 * @returns {string}
 */
function formatLocalDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formats a Date into local 'HH:MM'.
 * @param {Date} date
 * @returns {string}
 */
function formatLocalTime(date = new Date()) {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/**
 * Parses comma-separated available days string into a clean array.
 * @param {string} availableDaysStr
 * @returns {string[]}
 */
function parseAvailableDays(availableDaysStr) {
  if (!availableDaysStr) return [];
  return String(availableDaysStr)
    .split(',')
    .map((day) => day.trim())
    .filter(Boolean);
}

/**
 * Generates discrete 'HH:MM' time slots between startTime and endTime.
 * @param {string} startTime
 * @param {string} endTime
 * @param {number} durationMins
 * @returns {string[]}
 */
function generateTimeSlots(startTime, endTime, durationMins = 30) {
  const start = parseTimeToMinutes(startTime);
  const end = parseTimeToMinutes(endTime);
  const step = Number(durationMins);

  if (!Number.isInteger(step) || step <= 0) {
    throw new Error('Slot duration must be a positive integer.');
  }
  if (start >= end) {
    return [];
  }

  const slots = [];
  for (let mins = start; mins + step <= end; mins += step) {
    slots.push(minutesToTime(mins));
  }
  return slots;
}

/**
 * Builds detailed availability state for every slot of a doctor on a given date.
 * @param {Object} params
 * @param {Object} params.doctor
 * @param {string} params.dateStr
 * @param {string[]} params.bookedSlots
 * @param {Date} [params.now]
 */
function buildSlotAvailability({ doctor, dateStr, bookedSlots = [], now = new Date() }) {
  const dayOfWeek = getWeekdayShort(dateStr);
  const availableDays = parseAvailableDays(doctor.available_days);
  const isWorkingDay = availableDays.includes(dayOfWeek);
  const todayStr = formatLocalDate(now);
  const currentTimeStr = formatLocalTime(now);
  const isPastDate = dateStr < todayStr;
  const isToday = dateStr === todayStr;

  const bookedSet = new Set(bookedSlots);
  const allTimes = generateTimeSlots(
    doctor.start_time,
    doctor.end_time,
    doctor.slot_duration_mins
  );

  const slots = allTimes.map((time) => {
    if (isPastDate) {
      return { time, available: false, reason: 'past_date' };
    }
    if (!isWorkingDay) {
      return { time, available: false, reason: 'non_working_day' };
    }
    if (isToday && time <= currentTimeStr) {
      return { time, available: false, reason: 'past_time' };
    }
    if (bookedSet.has(time)) {
      return { time, available: false, reason: 'booked' };
    }
    return { time, available: true, reason: null };
  });

  return {
    doctorId: doctor.id,
    date: dateStr,
    dayOfWeek,
    isWorkingDay,
    isPastDate,
    bookedSlots: Array.from(bookedSet),
    slots,
  };
}

module.exports = {
  WEEKDAYS,
  isValidDateString,
  getWeekdayShort,
  parseTimeToMinutes,
  minutesToTime,
  formatLocalDate,
  formatLocalTime,
  parseAvailableDays,
  generateTimeSlots,
  buildSlotAvailability,
};
