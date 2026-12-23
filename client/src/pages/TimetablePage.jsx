import PageHeading from '../components/PageHeading';
import BookingCard from '../components/BookingCard';
import React, { useEffect, useState } from 'react';
import { apiFetch, formatShortDate, formatTime12h } from '../api';
import { useAuth } from '../context/AuthContext';
import TopBar from '../components/TopBar';
import ExcelTimetableGrid from '../components/ExcelTimetableGrid';

const DAYS = [
  { short: 'Mon', full: 'Monday' },
  { short: 'Tue', full: 'Tuesday' },
  { short: 'Wed', full: 'Wednesday' },
  { short: 'Thu', full: 'Thursday' },
  { short: 'Fri', full: 'Friday' },
];

const JS_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function toMins(hhmm) {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  return h * 60 + m;
}

export default function TimetablePage() {
  const { user } = useAuth();
  const [viewMode, setViewMode] = useState(user?.preferences?.defaultScheduleView || 'grid');
  const [selectedDay, setSelectedDay] = useState(() => {
    const today = JS_WEEKDAYS[new Date().getDay()];
    return DAYS.some((d) => d.full === today) ? today : 'Monday';
  });
  const [nowMins, setNowMins] = useState(() => {
    const n = new Date();
    return n.getHours() * 60 + n.getMinutes();
  });
  const [blocks, setBlocks] = useState([]);
  const [sectionMeta, setSectionMeta] = useState(null);
  const [makeups, setMakeups] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setInterval(() => {
      const n = new Date();
      setNowMins(n.getHours() * 60 + n.getMinutes());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    Promise.all([apiFetch('/api/student/timetable'), apiFetch('/api/student/makeups')])
      .then(([tt, mk]) => {
        setBlocks(tt.blocks || []);
        setSectionMeta(tt.section || null);
        setMakeups(mk.makeups || []);
      })
      .catch((err) => {
        setError(err.message || 'Unable to load timetable. Try again later.');
      })
      .finally(() => setLoading(false));
  }, []);

  const getItemsForDay = (dayFull) => {
    const regular = blocks
      .filter((b) => b.dayOfWeek === dayFull)
      .map((b) => ({ ...b, kind: 'regular' }));
    const mk = makeups
      .filter((m) => {
        const [y, mo, d] = m.date.split('-').map(Number);
        return JS_WEEKDAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()] === dayFull;
      })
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
          <span className="mcss-pill" style={{ background: 'var(--mcss-surface)', border: '1px solid var(--mcss-border)' }}>
            <i className="bi bi-lock" /> Read-only
          </span>
          <button
            type="button"
            className="mcss-btn-soft py-1 px-3"
            style={{ fontSize: '0.82rem' }}
            onClick={() => window.print()}
          >
            <i className="bi bi-printer" /> Print / PDF
          </button>
        </div>
      </PageHeading>

      {error ? (
        <div className="mcss-card text-danger">{error}</div>
      ) : loading ? (
        <div className="mcss-card text-secondary">Loading timetable...</div>
      ) : blocks.length === 0 && makeups.length === 0 ? (
        <div className="mcss-card text-secondary">No timetable available for your section ({user?.sectionId}).</div>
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
                const todayName = JS_WEEKDAYS[new Date().getDay()];
                const isLive =
                  selectedDay === todayName &&
                  nowMins >= toMins(item.startTime) &&
                  nowMins < toMins(item.endTime);
                return (
                <BookingCard booking={item.kind === 'makeup' ? item : null}
                  key={idx}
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
                      <span className="mcss-pill mcss-pill-confirmed">
                        MAKEUP · {formatShortDate(item.date)}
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
