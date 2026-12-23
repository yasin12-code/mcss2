const DAY_START = '08:30';
const DAY_END = '16:00';
const ALLOWED_HOURS_ERROR = 'Allowed hours (8:30 AM - 4:00 PM)';
const SLOT_DURATION_MINUTES = Number(process.env.SLOT_DURATION_MINUTES) || 30;
const CR_CANCEL_WINDOW_HOURS = Number(process.env.CR_CANCEL_WINDOW_HOURS) || 24;
const MAX_FAILED_LOGINS = 5;
const LOCK_DURATION_MINUTES = 15;
const BCRYPT_ROUNDS = 12;

const ROLES = {
  STUDENT: 'student',
  CR: 'cr',
  TEACHER: 'teacher',
  ADMIN: 'admin',
};

const DASHBOARD_ROUTES = {
  student: '/student-dashboard.html',
  cr: '/cr-my-bookings.html',
  teacher: '/teacher-dashboard.html',
  admin: '/admin-dashboard.html',
};

const BOOKING_STATUS = {
  PENDING: 'Pending',
  CONFIRMED: 'Confirmed',
  CANCELLED: 'Cancelled',
  REVOKED: 'Revoked',
};

const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

module.exports = {
  DAY_START,
  DAY_END,
  ALLOWED_HOURS_ERROR,
  SLOT_DURATION_MINUTES,
  CR_CANCEL_WINDOW_HOURS,
  MAX_FAILED_LOGINS,
  LOCK_DURATION_MINUTES,
  BCRYPT_ROUNDS,
  ROLES,
  DASHBOARD_ROUTES,
  BOOKING_STATUS,
  DAYS_OF_WEEK,
  WEEKDAYS,
};
