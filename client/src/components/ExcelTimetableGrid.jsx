import BookingCard from '../components/BookingCard';
import React from 'react';
import { formatShortDate, formatTime12h } from '../api';
import { WEEKDAYS, localDate, toMins, weekdayOf } from '../lib/schedule';
import useNow from '../lib/useNow';

const DAYS = WEEKDAYS.slice(1, 6);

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

const DAY_START = toMins(TIME_SLOTS[0].start);

/**
 * Place a day's classes into rows. Classes that overlap (a makeup booked
 * during a lab, for example) get a row each, so none of them is hidden.
 */
function layoutDay(items) {
  const rows = [];
  for (const item of items) {
    const from = Math.max(0, Math.floor((toMins(item.startTime) - DAY_START) / 30));
    const to = Math.min(TIME_SLOTS.length, Math.max(from + 1, Math.ceil((toMins(item.endTime) - DAY_START) / 30)));
    if (from >= TIME_SLOTS.length) continue;
    let row = rows.find((cells) => cells.every((c) => to <= c.from || from >= c.to));
    if (!row) rows.push((row = []));
    row.push({ item, from, to });
  }
  rows.forEach((cells) => cells.sort((a, b) => a.from - b.from));
  return rows.length ? rows : [[]];
}

export default function ExcelTimetableGrid({ blocks = [], makeups = [], showSection = false }) {
  const now = useNow();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const todayName = WEEKDAYS[now.getDay()];

  const isLive = (item, day) =>
    day === todayName &&
    (!item.date || item.date === localDate(0, now)) &&
    nowMins >= toMins(item.startTime) &&
    nowMins < toMins(item.endTime);

  const itemsFor = (day) => {
    const byStart = (a, b) => a.startTime.localeCompare(b.startTime);
    return [
      ...blocks.filter((b) => b.dayOfWeek === day).map((b) => ({ ...b, kind: 'regular' })).sort(byStart),
      ...makeups.filter((m) => weekdayOf(m.date) === day).map((m) => ({ ...m, kind: 'makeup' })).sort(byStart),
    ];
  };

  const renderCell = ({ item, from, to }, day) => {
    const live = isLive(item, day);
    const makeup = item.kind === 'makeup';
    const compact = to - from === 1;
    return (
      <td
        key={from}
        colSpan={to - from}
        className={['mcss-excel-cell', makeup && 'makeup ticket-cell', compact && 'compact', live && 'live-now'].filter(Boolean).join(' ')}
        style={{ '--course-color': getExcelCellColor(item) }}
      >
        <BookingCard booking={makeup ? item : null} className="" compact={compact}>
          {live && (
            <span className="mcss-live-badge mb-1">
              <span className="mcss-live-dot" /> {compact ? 'Now' : 'Ongoing'}
            </span>
          )}
          <div className="grid-title">{item.courseTitle || item.courseCode}</div>
          <div className="grid-meta mono fw-semibold">
            {item.courseCode}{compact ? <br /> : ' · '}{item.roomId.startsWith('CL') ? item.roomId : `Room ${item.roomId}`}
          </div>
          <div className="grid-meta">
            {!compact && (item.instructor || item.instructorName || 'TBA')}
            {showSection && item.sectionId && `${compact ? '' : ' · '}${item.sectionId}`}
          </div>
          <div className="grid-meta mono">
            {formatTime12h(item.startTime)} – {formatTime12h(item.endTime)}
          </div>
          {makeup && <span className="mcss-pill mcss-pill-green">{compact ? '' : 'Makeup · '}{formatShortDate(item.date)}</span>}
        </BookingCard>
      </td>
    );
  };

  const renderRow = (cells, day) => {
    const out = [];
    let col = 0;
    for (const cell of cells) {
      while (col < cell.from) out.push(<td key={col++} className="mcss-excel-empty" />);
      out.push(renderCell(cell, day));
      col = cell.to;
    }
    while (col < TIME_SLOTS.length) out.push(<td key={col++} className="mcss-excel-empty" />);
    return out;
  };

  return (
    <div className="mcss-card timetable-card p-0 overflow-hidden">
      <div className="table-responsive">
        <table className="mcss-excel-table">
          <thead>
            <tr>
              <th className="mcss-excel-corner">Day / Time</th>
              {TIME_SLOTS.map((s) => {
                const [from, to] = s.label.split(' - ');
                const live = nowMins >= toMins(s.start) && nowMins < toMins(s.end);
                return (
                  <th key={s.start} className={`mcss-excel-time-th ${live ? 'live-col' : ''}`}>
                    <div>{from}</div>
                    <div className="text-secondary">{to}</div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {DAYS.map((day) => {
              const rows = layoutDay(itemsFor(day));
              return rows.map((cells, i) => (
                <tr key={`${day}-${i}`}>
                  {i === 0 && (
                    <th rowSpan={rows.length} className={`mcss-excel-day-th ${day === todayName ? 'live-day' : ''}`}>
                      {day}
                    </th>
                  )}
                  {renderRow(cells, day)}
                </tr>
              ));
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
