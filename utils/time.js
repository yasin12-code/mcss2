const { DAY_START, DAY_END, ALLOWED_HOURS_ERROR, DAYS_OF_WEEK } = require('../config/constants');

function timeToMinutes(timeStr) {
  if (typeof timeStr !== 'string') return null;
  const trimmed = timeStr.trim();

  // Support 24-hour HH:MM
  const match24 = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(trimmed);
  if (match24) {
    return parseInt(match24[1], 10) * 60 + parseInt(match24[2], 10);
  }

  // Support 12-hour HH:MM AM/PM
  const match12 = /^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i.exec(trimmed);
  if (match12) {
    let hours = parseInt(match12[1], 10);
    const minutes = parseInt(match12[2], 10);
    const period = match12[3].toUpperCase();
    if (period === 'AM' && hours === 12) hours = 0;
    if (period === 'PM' && hours !== 12) hours += 12;
    return hours * 60 + minutes;
  }

  return null;
}

function normalizeTo24h(timeStr) {
  const mins = timeToMinutes(timeStr);
  if (mins === null) return null;
  const h = String(Math.floor(mins / 60)).padStart(2, '0');
  const m = String(mins % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function formatTime12h(time24) {
  const mins = timeToMinutes(time24);
  if (mins === null) return time24;
  let h = Math.floor(mins / 60);
  const m = String(mins % 60).padStart(2, '0');
  const period = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${m} ${period}`;
}

function validateTimeRange(startTime, endTime) {
  const startMins = timeToMinutes(startTime);
  const endMins = timeToMinutes(endTime);
  if (startMins === null || endMins === null) {
    return { valid: false, error: 'Invalid Time Format' };
  }
  if (endMins <= startMins) {
    return { valid: false, error: 'Invalid Time Format' };
  }
  const dayStartMins = timeToMinutes(DAY_START);
  const dayEndMins = timeToMinutes(DAY_END);
  if (startMins < dayStartMins || endMins > dayEndMins) {
    return { valid: false, error: ALLOWED_HOURS_ERROR };
  }
  return {
    valid: true,
    start24: normalizeTo24h(startTime),
    end24: normalizeTo24h(endTime),
    startMins,
    endMins,
  };
}

function isValidDateString(dateStr) {
  if (typeof dateStr !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isPastDate(dateStr) {
  if (!isValidDateString(dateStr)) return true;
  return dateStr < getTodayDateString();
}

function getDayOfWeekFromDate(dateStr) {
  if (!isValidDateString(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  // getUTCDay(): 0 = Sunday .. 6 = Saturday
  const jsDay = dt.getUTCDay();
  const map = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const name = map[jsDay];
  return DAYS_OF_WEEK.includes(name) ? name : null;
}

function addDaysToDate(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

module.exports = {
  timeToMinutes,
  normalizeTo24h,
  formatTime12h,
  validateTimeRange,
  isValidDateString,
  getTodayDateString,
  isPastDate,
  getDayOfWeekFromDate,
  addDaysToDate,
};
