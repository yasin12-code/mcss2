import PageHeading from '../components/PageHeading';
import BookingCard from '../components/BookingCard';
import React, { useState } from 'react';
import { apiFetch, formatShortDate, formatTime12h } from '../api';
import { useAuth } from '../context/AuthContext';
import TopBar from '../components/TopBar';
import ExcelTimetableGrid from '../components/ExcelTimetableGrid';
import { WEEKDAYS, hasEnded, localDate, printPage, toMins, weekdayOf } from '../lib/schedule';
import useLiveData from '../lib/useLiveData';
import useNow from '../lib/useNow';

const DAYS = [
  { short: 'Mon', full: 'Monday' },
  { short: 'Tue', full: 'Tuesday' },
  { short: 'Wed', full: 'Wednesday' },
  { short: 'Thu', full: 'Thursday' },
  { short: 'Fri', full: 'Friday' },
];

export default function TimetablePage() {
  const { user } = useAuth();
  const [viewMode, setViewMode] = useState(user?.preferences?.defaultScheduleView || 'grid');
  const now = useNow();
  const todayName = WEEKDAYS[now.getDay()];
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const [selectedDay, setSelectedDay] = useState(() =>
    DAYS.some((d) => d.full === todayName) ? todayName : 'Monday'
  );
  const { data, error, loading } = useLiveData(() =>
    Promise.all([apiFetch('/api/student/timetable'), apiFetch('/api/student/makeups?upcoming=true')])
  );
  const [timetable, makeupData] = data || [];
  const blocks = timetable?.blocks || [];
  const sectionMeta = timetable?.section;
  const makeups = (makeupData?.makeups || []).filter((m) => !hasEnded(m, now));

  const getItemsForDay = (dayFull) => {
    const regular = blocks
      .filter((b) => b.dayOfWeek === dayFull)
      .map((b) => ({ ...b, kind: 'regular' }));
    const mk = makeups
      .filter((m) => weekdayOf(m.date) === dayFull)
      .map((m) => ({ ...m, kind: 'makeup' }));
    return [...regular, ...mk].sort((a, b) => a.startTime.localeCompare(b.startTime));
  };

  const dayItems = getItemsForDay(selectedDay);

  return (
    <div className="mcss-shell">
      <div className="mcss-orb" />
      <TopBar />

      <PageHeading title="My timetable" subtitle={[user?.sectionId, sectionMeta?.program, sectionMeta?.semester && 'Semester ' + sectionMeta.semester].filter(Boolean).join(' / ')}>
        <div className="d-flex flex-wrap gap-2 align-items-center no-print">
          <div className="mcss-segmented" style={{ padding: '3px' }}>
            <button
              type="button"
              className={viewMode === 'grid' ? 'active' : ''}
              onClick={() => setViewMode('grid')}
              style={{ padding: '6px 14px', fontSize: '0.82rem' }}
            >
              <i className="bi bi-grid-3x2 me-1" /> Week Grid
            </button>
            <button
              type="button"
              className={viewMode === 'day' ? 'active' : ''}
              onClick={() => setViewMode('day')}
              style={{ padding: '6px 14px', fontSize: '0.82rem' }}
            >
              <i className="bi bi-list-ul me-1" /> Day View
            </button>
          </div>
          <button
            type="button"
            className="mcss-btn-soft py-1 px-3"
            style={{ fontSize: '0.82rem' }}
            onClick={() => printPage(`MCSS timetable ${user?.sectionId || ''}`.trim())}
          >
            <i className="bi bi-printer" /> Print / PDF
          </button>
        </div>
      </PageHeading>
      <p className="print-only">Printed {now.toLocaleDateString('en-GB', { dateStyle: 'long' })}</p>

      {error && !data ? (
        <div className="mcss-card text-danger">{error.message}</div>
      ) : loading ? (
        <div className="mcss-card text-secondary">Loading timetable...</div>
      ) : blocks.length === 0 && makeups.length === 0 ? (
        <div className="mcss-card text-secondary">No timetable is available for {user?.sectionId} yet.</div>
      ) : viewMode === 'grid' ? (
        <ExcelTimetableGrid blocks={blocks} makeups={makeups} />
      ) : (
        <>
          <div className="mcss-segmented mb-3 no-print" style={{ maxWidth: '520px' }}>
            {DAYS.map((d) => (
              <button
                key={d.full}
                type="button"
                className={selectedDay === d.full ? 'active' : ''}
                onClick={() => setSelectedDay(d.full)}
              >
                {d.short}
              </button>
            ))}
          </div>

          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="fw-bold" style={{ fontSize: '1.1rem' }}>
              {selectedDay}
            </span>
            <span className="text-secondary small">{dayItems.length} sessions</span>
          </div>

          {dayItems.length === 0 ? (
            <div className="mcss-card text-secondary">No classes scheduled on {selectedDay}.</div>
          ) : (
            <div className="mcss-day-list">
              {dayItems.map((item, idx) => {
                const isLive =
                  selectedDay === todayName &&
                  (!item.date || item.date === localDate(0, now)) &&
                  nowMins >= toMins(item.startTime) &&
                  nowMins < toMins(item.endTime);
                return (
                <BookingCard booking={item.kind === 'makeup' ? item : null}
                  key={item.bookingId || idx}
                  className={`mcss-day-list-item ${item.kind === 'makeup' ? 'makeup' : ''} ${isLive ? 'live-now' : ''}`}
                >
                  <div className="d-flex align-items-center gap-3">
                    <div
                      className="mono fw-semibold px-3 py-2 rounded-3"
                      style={{
                        minWidth: '175px',
                        textAlign: 'center',
                        fontSize: '0.84rem',
                        background: isLive
                          ? 'var(--mcss-red-soft)'
                          : item.kind === 'makeup'
                            ? 'var(--mcss-green-soft)'
                            : 'var(--mcss-surface-soft)',
                        color: isLive
                          ? 'var(--mcss-red)'
                          : item.kind === 'makeup'
                            ? 'var(--mcss-green)'
                            : 'var(--mcss-navy)',
                      }}
                    >
                      {formatTime12h(item.startTime)} – {formatTime12h(item.endTime)}
                    </div>
                    <div>
                      <div className="fw-bold d-flex align-items-center gap-2" style={{ fontSize: '1rem' }}>
                        {item.courseTitle || item.courseCode}
                        {isLive && (
                          <span className="mcss-live-badge">
                            <span className="mcss-live-dot" /> ONGOING
                          </span>
                        )}
                      </div>
                      <div className="text-secondary small">
                        <span className="mono">{item.courseCode}</span> · Room {item.roomId} · {item.instructor || item.instructorName || 'TBA'}
                      </div>
                    </div>
                  </div>
                  <div>
                    {item.kind === 'makeup' ? (
                      <span className="mcss-pill mcss-pill-green">
                        Makeup · {formatShortDate(item.date)}
                      </span>
                    ) : (
                      <span className="mcss-pill" style={{ background: 'var(--mcss-blue-soft)', color: 'var(--mcss-navy)' }}>
                        Regular
                      </span>
                    )}
                  </div>
                </BookingCard>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
