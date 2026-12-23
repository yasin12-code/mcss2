export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const TIME_OPTIONS = [
  '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00',
];

export function toMins(hhmm) {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  return h * 60 + m;
}

/** Local calendar date. toISOString() would give yesterday's date before 5 AM in Pakistan. */
export function localDate(offsetDays = 0, from = new Date()) {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function weekdayOf(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

export const isCancelled = (b) => b.status === 'Cancelled' || b.status === 'Revoked';

export function hasEnded(b, now = new Date()) {
  const today = localDate(0, now);
  return b.date < today || (b.date === today && toMins(b.endTime) <= now.getHours() * 60 + now.getMinutes());
}

/** One wording for a booking's state, whoever cancelled it and whichever page shows it. */
export function bookingStatus(b) {
  if (isCancelled(b)) return { label: 'Cancelled', tone: 'red', icon: 'bi-x-circle' };
  if (b.status === 'Pending') return { label: 'Pending', tone: 'amber', icon: 'bi-hourglass-split' };
  if (hasEnded(b)) return { label: 'Completed', tone: 'blue', icon: 'bi-check2-all' };
  return { label: 'Confirmed', tone: 'green', icon: 'bi-check-circle' };
}

/** Regular classes and confirmed makeups for one date, in time order. */
export function classesOn(dateStr, blocks = [], makeups = []) {
  const weekday = weekdayOf(dateStr);
  return [
    ...blocks.filter((b) => b.dayOfWeek === weekday).map((b) => ({ ...b, kind: 'regular' })),
    ...makeups.filter((m) => m.date === dateStr).map((m) => ({ ...m, kind: 'makeup' })),
  ].sort((a, b) => a.startTime.localeCompare(b.startTime));
}

/** End options after `start`, and the end that keeps the current class length. */
export const endOptions = (start) => TIME_OPTIONS.filter((t) => t > start);
export function shiftEnd(prevStart, prevEnd, nextStart) {
  const target = toMins(nextStart) + Math.max(30, toMins(prevEnd) - toMins(prevStart));
  const options = endOptions(nextStart);
  return options.find((t) => toMins(t) >= target) || options[options.length - 1];
}

/** Print with a clear file name, then restore the page title. */
export function printPage(name) {
  const title = document.title;
  document.title = name;
  window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
  window.print();
}
