import BookingCard from '../components/BookingCard';
import React, { useEffect, useState } from 'react';
import { formatShortDate, formatTime12h } from '../api';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const JS_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// 15 half-hour slots from 08:30 to 16:00 (matches CS_Timetable_Fall_2026-V3.xlsx orientation)
const TIME_SLOTS = [
  { start: '08:30', end: '09:00', label: '8:30 - 9:00' },
  { start: '09:00', end: '09:30', label: '9:00 - 9:30' },
  { start: '09:30', end: '10:00', label: '9:30 - 10:00' },
  { start: '10:00', end: '10:30', label: '10:00 - 10:30' },
  { start: '10:30', end: '11:00', label: '10:30 - 11:00' },
  { start: '11:00', end: '11:30', label: '11:00 - 11:30' },
  { start: '11:30', end: '12:00', label: '11:30 - 12:00' },
  { start: '12:00', end: '12:30', label: '12:00 - 12:30' },
  { start: '12:30', end: '13:00', label: '12:30 - 1:00' },
  { start: '13:00', end: '13:30', label: '1:00 - 1:30' },
  { start: '13:30', end: '14:00', label: '1:30 - 2:00' },
  { start: '14:00', end: '14:30', label: '2:00 - 2:30' },
  { start: '14:30', end: '15:00', label: '2:30 - 3:00' },
  { start: '15:00', end: '15:30', label: '3:00 - 3:30' },
  { start: '15:30', end: '16:00', label: '3:30 - 4:00' },
];

function toMins(hhmm) {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  return h * 60 + m;
}

const EXCEL_COURSE_COLORS = {
  'CS-101': '#DEEBF7',
  'CS-101L': '#00B0F0',
  'CS-102': '#FFC000',
  'CS-102L': '#E6D5F3',
  'HUM-101': '#F8CBAD',
  'HUM-102': '#DBDBDB',
  'MTH-101': '#A9D18E',
  'MTH-100': '#F4B183',
};

const EXCEL_PALETTE = [
  '#DEEBF7', // Ice Blue
  '#E6D5F3', // Lavender
  '#F8CBAD', // Peach
  '#A9D18E', // Sage Green
  '#FFF2CC', // Soft Yellow
  '#FCE4D6', // Apricot
  '#E2EFDA', // Mint Green
  '#D9E1F2', // Periwinkle
  '#F4B183', // Warm Orange
  '#DBDBDB', // Light Gray
  '#FFC000', // Gold
  '#BDD7EE', // Sky Blue
];

function getExcelCellColor(item) {
  if (item.kind === 'makeup') return '#C6EFCE'; // Excel green fill for confirmed makeup
  const code = String(item.courseCode || '').toUpperCase();
  if (EXCEL_COURSE_COLORS[code]) return EXCEL_COURSE_COLORS[code];
  let hash = 0;
  for (let i = 0; i < code.length; i += 1) {
    hash = (hash * 31 + code.charCodeAt(i)) >>> 0;
  }
  return EXCEL_PALETTE[hash % EXCEL_PALETTE.length];
}

function getNowContext() {
  const now = new Date();
  const dayName = JS_WEEKDAYS[now.getDay()];
  const mins = now.getHours() * 60 + now.getMinutes();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return { dayName, mins, todayStr };
}

export default function ExcelTimetableGrid({ blocks = [], makeups = [], showSection = false }) {
  const [nowCtx, setNowCtx] = useState(getNowContext);

  useEffect(() => {
    const timer = setInterval(() => setNowCtx(getNowContext()), 30000);
    return () => clearInterval(timer);
  }, []);

  const isItemLive = (item, dayName) => {
    if (dayName !== nowCtx.dayName) return false;
    if (item.kind === 'makeup' && item.date && item.date !== nowCtx.todayStr) return false;
    return nowCtx.mins >= toMins(item.startTime) && nowCtx.mins < toMins(item.endTime);
  };

  const slotStarts = TIME_SLOTS.map((s) => toMins(s.start));

  const getItemsForDay = (dayName) => {
    const regular = blocks
      .filter((b) => b.dayOfWeek === dayName)
      .map((b) => ({ ...b, kind: 'regular' }));
    const mk = makeups
      .filter((m) => {
        const [y, mo, d] = m.date.split('-').map(Number);
        return JS_WEEKDAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()] === dayName;
      })
      .map((m) => ({ ...m, kind: 'makeup' }));
    return [...regular, ...mk].sort((a, b) => a.startTime.localeCompare(b.startTime));
  };

  return (
    <div className="mcss-card p-0 overflow-hidden">
      <div className="table-responsive">
        <table className="mcss-excel-table">
          <thead>
            <tr>
              <th className="mcss-excel-corner">
                Time &rarr;
                <br />
                Day &darr;
              </th>
              {TIME_SLOTS.map((s) => {
                const [from, to] = s.label.split(' - ');
                const isLiveCol = nowCtx.mins >= toMins(s.start) && nowCtx.mins < toMins(s.end);
                return (
                  <th key={s.start} className={`mcss-excel-time-th ${isLiveCol ? 'live-col' : ''}`}>
                    <div>{from}</div>
                    <div className="text-secondary" style={{ fontSize: '0.66rem', fontWeight: 600 }}>
                      {to}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {WEEKDAYS.map((day) => {
              const items = getItemsForDay(day);
              const cells = [];
              let idx = 0;

              while (idx < TIME_SLOTS.length) {
                const slotStartMin = slotStarts[idx];
                const matching = items.filter((item) => {
                  const sMin = toMins(item.startTime);
                  return sMin >= slotStartMin && sMin < slotStartMin + 30;
                });

                if (matching.length === 0) {
                  cells.push(<td key={`${day}-${idx}`} className="mcss-excel-empty" />);
                  idx += 1;
                } else {
                  const primary = matching[0];
                  const cellLive = matching.some((m) => isItemLive(m, day));
                  const endMin = Math.min(toMins(primary.endTime), 16 * 60);
                  const span = Math.max(
                    1,
                    Math.min(TIME_SLOTS.length - idx, Math.ceil((endMin - slotStartMin) / 30))
                  );
                  cells.push(
                    <td
                      key={`${day}-${idx}`}
                      colSpan={span}
                      className={`mcss-excel-cell ${primary.kind === 'makeup' ? 'makeup' : ''} ${cellLive ? 'live-now' : ''}`}
                      style={{ '--course-color': getExcelCellColor(primary) }}
                    >
                      {matching.map((item, mIdx) => {
                        const live = isItemLive(item, day);
                        return (
                          <BookingCard booking={item.kind === 'makeup' ? item : null} key={mIdx} className={mIdx > 0 ? 'mt-2 pt-2 border-top border-dark-subtle' : ''}>
                            {live && (
                              <div className="mb-1">
                                <span className="mcss-live-badge">
                                  <span className="mcss-live-dot" /> ONGOING
                                </span>
                              </div>
                            )}
                            <div className="fw-bold" style={{ fontSize: '0.82rem', lineHeight: 1.25, color: 'var(--mcss-text)' }}>
                              {item.courseTitle || item.courseCode}
                            </div>
                            <div className="mono mt-1 fw-semibold" style={{ fontSize: '0.73rem', color: 'var(--mcss-text)' }}>
                              {item.courseCode} · Room {item.roomId}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--mcss-text)' }}>
                              {item.instructor || item.instructorName || 'TBA'}
                              {showSection && item.sectionId ? ` · ${item.sectionId}` : ''}
                            </div>
                            <div className="mono" style={{ fontSize: '0.7rem', color: 'var(--mcss-text)' }}>
                              {formatTime12h(item.startTime)}–{formatTime12h(item.endTime)}
                            </div>
                            {item.kind === 'makeup' && (
                              <span className="mcss-pill mcss-pill-confirmed mt-1" style={{ fontSize: '0.68rem' }}>
                                MAKEUP · {formatShortDate(item.date)}
                              </span>
                            )}
                          </BookingCard>
                        );
                      })}
                    </td>
                  );
                  idx += span;
                }
              }

              return (
                <tr key={day}>
                  <th className={`mcss-excel-day-th ${day === nowCtx.dayName ? 'live-day' : ''}`}>{day}</th>
                  {cells}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
