import PageHeading from '../components/PageHeading';
import BookingCard from '../components/BookingCard';
import React, { useEffect, useState } from 'react';
import { apiFetch, formatDatePretty, formatTime12h } from '../api';
import { useAuth } from '../context/AuthContext';
import TopBar from '../components/TopBar';

export default function MakeupsPage() {
  const { user } = useAuth();
  const [makeups, setMakeups] = useState([]);

  const [loading, setLoading] = useState(true);
  const [reminderToast, setReminderToast] = useState('');

  useEffect(() => {
    apiFetch('/api/student/makeups')
      .then((d) => setMakeups(d.makeups || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleSetReminder = (bk, e) => {
    e.stopPropagation();
    const dtStart = `${bk.date.replace(/-/g, '')}T${bk.startTime.replace(':', '')}00`;
    const dtEnd = `${bk.date.replace(/-/g, '')}T${bk.endTime.replace(':', '')}00`;
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      `SUMMARY:${bk.courseCode} Makeup Class (${bk.sectionId})`,
      `LOCATION:Room ${bk.roomId}`,
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `DESCRIPTION:Booking #${bk.bookingId}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bk.bookingId}-reminder.ics`;
    a.click();
    URL.revokeObjectURL(url);

    if ('Notification' in window && Notification.permission !== 'denied') {
      Notification.requestPermission();
    }
    setReminderToast(`Calendar reminder downloaded for ${bk.courseCode} (#${bk.bookingId})`);
    setTimeout(() => setReminderToast(''), 4000);
  };

  return (
    <div className="mcss-shell">
      <div className="mcss-orb" />
      <TopBar />

      <PageHeading title="Makeup classes" subtitle={'Confirmed bookings for ' + (user?.sectionId || 'your section')} />

      {reminderToast && <div className="mcss-banner-green small fw-semibold">{reminderToast}</div>}


      {loading ? (
        <div className="mcss-card text-secondary">Loading makeup schedule...</div>
      ) : makeups.length === 0 ? (
        <div className="mcss-card text-secondary">No makeup classes scheduled.</div>
      ) : (
        makeups.map((bk) => (
          <BookingCard key={bk.bookingId} booking={bk}>
            <div className="d-flex justify-content-between align-items-center mb-1">
              <span className="mono fw-semibold" style={{ color: 'var(--mcss-navy)', fontSize: '0.86rem' }}>
                {bk.courseCode} · #{bk.bookingId}
              </span>
              <span className="mcss-pill mcss-pill-green">
                <i className="bi bi-check-circle" /> Confirmed
              </span>
            </div>

            <div className="fw-bold mb-2" style={{ fontSize: '1.1rem' }}>
              {bk.courseTitle || bk.courseCode}
            </div>

            <div className="row g-2 text-secondary mb-3" style={{ fontSize: '0.88rem' }}>
              <div className="col-6">
                <i className="bi bi-calendar3 me-1" /> {formatDatePretty(bk.date)}
              </div>
              <div className="col-6">
                <i className="bi bi-building me-1" /> Room {bk.roomId}
              </div>
              <div className="col-12 mono" style={{ fontSize: '0.84rem' }}>
                <i className="bi bi-clock me-1" /> {formatTime12h(bk.startTime)} – {formatTime12h(bk.endTime)}
              </div>
            </div>

            <div className="d-flex flex-wrap gap-3 align-items-center pt-2 border-top">
              <span className="text-secondary small">{(bk.crName || bk.crId) && 'CR: ' + (bk.crName || bk.crId)}</span>
              <button
                type="button"
                className="mcss-btn-soft py-1 px-3"
                style={{ fontSize: '0.85rem' }}
                onClick={(e) => handleSetReminder(bk, e)}
              >
                <i className="bi bi-alarm" /> Set Reminder
              </button>
            </div>
          </BookingCard>
        ))
      )}

    </div>
  );
}
