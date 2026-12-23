import PageHeading from '../components/PageHeading';
import BookingCard from '../components/BookingCard';
import React from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, formatShortDate, formatTime12h } from '../api';
import { useAuth } from '../context/AuthContext';
import TopBar from '../components/TopBar';
import { classesOn, hasEnded, localDate, toMins } from '../lib/schedule';
import useLiveData from '../lib/useLiveData';
import useNow from '../lib/useNow';

function UpNextToday({ blocks, makeups, now }) {
  const today = localDate(0, now);
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const remaining = classesOn(today, blocks, makeups).filter((c) => toMins(c.endTime) > nowMins);

  if (remaining.length === 0) {
    // Nothing left today: point to the next class in the coming week instead.
    let next = null;
    for (let day = 1; day <= 7 && !next; day += 1) {
      const date = localDate(day, now);
      const [first] = classesOn(date, blocks, makeups);
      if (first) next = { ...first, date };
    }
    return (
      <div className="mcss-card">
        <div className="fw-bold">No more classes today</div>
        {next && (
          <div className="text-secondary mt-1">
            Next: {next.courseTitle || next.courseCode}, {formatShortDate(next.date)} at {formatTime12h(next.startTime)} in Room {next.roomId}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mcss-card today-list">
      {remaining.map((c, i) => {
        const live = toMins(c.startTime) <= nowMins;
        return (
          <div key={[c.kind, c.courseCode, c.startTime, c.roomId].join()} className={`today-row ${i === 0 ? 'first' : ''}`}>
            <div className="today-time">
              <strong>{formatTime12h(c.startTime)}</strong>
              <span>to {formatTime12h(c.endTime)}</span>
            </div>
            <div className="today-info">
              <strong>{c.courseTitle || c.courseCode}</strong>
              <span>{[c.courseCode, `Room ${c.roomId}`, c.instructor || c.instructorName].filter(Boolean).join(' · ')}</span>
            </div>
            <div className="d-flex flex-wrap gap-1 justify-content-end">
              {c.kind === 'makeup' && <span className="mcss-pill mcss-pill-green">Makeup</span>}
              {live ? (
                <span className="mcss-pill mcss-pill-red">Now</span>
              ) : (
                i === 0 && <span className="mcss-pill mcss-pill-blue">Next</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const now = useNow();
  const { data, error, loading } = useLiveData(() => apiFetch('/api/student/dashboard'));
  const { data: notifs } = useLiveData(() => apiFetch('/api/notifications'));
  const meta = data || {};
  const latestNotif = notifs?.notifications?.[0];
  const upcoming = (meta.upcomingMakeups || []).filter((m) => !hasEnded(m, now));
  const cancelled = (meta.cancelledMakeups || []).filter((m) => !hasEnded(m, now));

  return (
    <div className="mcss-shell">
      <div className="mcss-orb" />
      <TopBar />

      <PageHeading calendar title={'Welcome, ' + (user?.name?.split(' ')[0] || 'Student')} subtitle={[user?.program, user?.semester && 'Semester ' + user.semester, meta.section?.name || user?.sectionId].filter(Boolean).join(' / ')} />

      {upcoming.length > 0 ? (
        <BookingCard booking={upcoming[0]} className="mcss-banner-green d-flex gap-3 align-items-start flex-wrap">
          <i className="bi bi-bell-fill fs-5 mt-1" />
          <div>
            <div className="fw-bold" style={{ fontSize: '0.98rem' }}>
              Next makeup class
            </div>
            <div style={{ fontSize: '0.88rem' }}>
              {upcoming[0].courseTitle || upcoming[0].courseCode} · {formatShortDate(upcoming[0].date)}
            </div>
            <div style={{ fontSize: '0.88rem' }}>
              {formatTime12h(upcoming[0].startTime)} · Room {upcoming[0].roomId}
            </div>
          </div>
        </BookingCard>
      ) : (
        latestNotif && (
          <div className="mcss-banner-green d-flex gap-3 align-items-start">
            <i className="bi bi-bell-fill fs-5 mt-1" />
            <div>
              <div className="fw-bold">{latestNotif.title}</div>
              <div style={{ fontSize: '0.88rem' }}>{latestNotif.message}</div>
            </div>
          </div>
        )
      )}

      {cancelled.map((c) => (
        <div key={c.bookingId} className="mcss-banner-red d-flex gap-3 align-items-start" role="status">
          <i className="bi bi-x-circle-fill fs-5 mt-1" />
          <div>
            <div className="fw-bold">Makeup class cancelled</div>
            <div style={{ fontSize: '0.88rem' }}>
              {c.courseTitle || c.courseCode} · {formatShortDate(c.date)} at {formatTime12h(c.startTime)} · Room {c.roomId}
            </div>
            {c.reason && <div style={{ fontSize: '0.88rem' }}>Reason: {c.reason}</div>}
          </div>
        </div>
      ))}

      <h2 className="section-title">Your schedule</h2>

      <div className="row g-3 mb-2 student-actions">
        <div className="col-md-6">
          <Link to="/timetable.html" className="mcss-action-card h-100 mb-0">
            <div className="d-flex align-items-center gap-3">
              <span
                className="mcss-icon-squircle"
                style={{ background: 'var(--mcss-blue-soft)', color: 'var(--mcss-navy)', border: 'none' }}
              >
                <i className="bi bi-calendar3" />
              </span>
              <div>
                <div className="fw-bold">View timetable</div>
                <div className="text-secondary" style={{ fontSize: '0.85rem' }}>
                  Weekly grid and daily view
                </div>
              </div>
            </div>
            <i className="bi bi-chevron-right text-secondary" />
          </Link>
        </div>

        <div className="col-md-6">
          <Link to="/makeups.html" className="mcss-action-card h-100 mb-0">
            <div className="d-flex align-items-center gap-3">
              <span
                className="mcss-icon-squircle"
                style={{ background: 'var(--mcss-green-soft)', color: 'var(--mcss-green)', border: 'none' }}
              >
                <i className="bi bi-calendar-check" />
              </span>
              <div>
                <div className="fw-bold d-flex align-items-center gap-2">
                  Makeup classes
                </div>
                <div className="text-secondary" style={{ fontSize: '0.85rem' }}>
                  {upcoming.length} confirmed{cancelled.length > 0 && ` · ${cancelled.length} cancelled`}
                </div>
              </div>
            </div>
            <i className="bi bi-chevron-right text-secondary" />
          </Link>
        </div>
      </div>

      <h2 className="section-title mt-4">Up Next Today</h2>
      {loading ? (
        <div className="mcss-card text-secondary">Loading today&apos;s classes...</div>
      ) : error && !data ? (
        <div className="mcss-card text-danger">{error.message}</div>
      ) : (
        <UpNextToday blocks={meta.timetableBlocks} makeups={meta.upcomingMakeups} now={now} />
      )}
    </div>
  );
}
