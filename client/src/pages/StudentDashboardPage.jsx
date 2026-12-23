import PageHeading from '../components/PageHeading';
import BookingCard from '../components/BookingCard';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, formatShortDate, formatTime12h } from '../api';
import { useAuth } from '../context/AuthContext';
import TopBar from '../components/TopBar';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const [meta, setMeta] = useState({ section: null, timetableBlocks: [], upcomingMakeups: [] });
  const [latestNotif, setLatestNotif] = useState(null);

  useEffect(() => {
    apiFetch('/api/student/dashboard')
      .then(setMeta)
      .catch(() => {});
    apiFetch('/api/notifications')
      .then((d) => {
        if (d.notifications && d.notifications.length > 0) {
          setLatestNotif(d.notifications[0]);
        }
      })
      .catch(() => {});
  }, []);

  const todayName = WEEKDAYS[new Date().getDay()];
  const todayClasses = (meta.timetableBlocks || []).filter((b) => b.dayOfWeek === todayName);
  const nextClass = todayClasses[0] || (meta.timetableBlocks || [])[0] || null;

  return (
    <div className="mcss-shell">
      <div className="mcss-orb" />
      <TopBar />

      <PageHeading calendar title={'Welcome, ' + (user?.name?.split(' ')[0] || 'Student')} subtitle={[user?.program, user?.semester && 'Semester ' + user.semester, meta.section?.name || user?.sectionId].filter(Boolean).join(' / ')} />

      {meta.upcomingMakeups?.length > 0 ? (
        <BookingCard booking={meta.upcomingMakeups[0]} className="mcss-banner-green d-flex gap-3 align-items-start flex-wrap">
          <i className="bi bi-bell-fill fs-5 mt-1" />
          <div>
            <div className="fw-bold" style={{ fontSize: '0.98rem' }}>
              New makeup class confirmed
            </div>
            <div style={{ fontSize: '0.88rem' }}>
              {meta.upcomingMakeups[0].courseCode} · {formatShortDate(meta.upcomingMakeups[0].date)}
            </div>
            <div style={{ fontSize: '0.88rem' }}>
              {formatTime12h(meta.upcomingMakeups[0].startTime)} · Room {meta.upcomingMakeups[0].roomId}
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

      <div className="fw-bold mb-2" style={{ fontSize: '1.15rem' }}>
        Your schedule
      </div>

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
                  {meta.upcomingMakeups?.length || 0} confirmed {meta.upcomingMakeups?.length === 1 ? 'class' : 'classes'}
                </div>
              </div>
            </div>
            <i className="bi bi-chevron-right text-secondary" />
          </Link>
        </div>
      </div>

      <div className="fw-bold mt-4 mb-2" style={{ fontSize: '1.15rem' }}>
        Up Next Today
      </div>

      {nextClass ? (
        <div className="mcss-card">
          <div className="d-flex justify-content-between align-items-center mb-1">
            <span className="mono fw-semibold" style={{ color: 'var(--mcss-navy)', fontSize: '0.85rem' }}>
              {nextClass.courseCode} · REGULAR
            </span>
            <span className="mcss-pill mcss-pill-blue">• {nextClass.dayOfWeek}</span>
          </div>
          <div className="fw-bold mb-2" style={{ fontSize: '1.08rem' }}>
            {nextClass.courseTitle || nextClass.courseCode}
          </div>
          <div className="d-flex flex-wrap gap-3 text-secondary" style={{ fontSize: '0.88rem' }}>
            <span>
              <i className="bi bi-clock me-1" />
              {formatTime12h(nextClass.startTime)} – {formatTime12h(nextClass.endTime)}
            </span>
            <span>
              <i className="bi bi-building me-1" />
              Room {nextClass.roomId}
            </span>
          </div>
        </div>
      ) : (
        <div className="mcss-card text-secondary">No upcoming classes scheduled today.</div>
      )}
    </div>
  );
}
