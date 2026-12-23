import BookingCard from '../components/BookingCard';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch, formatDatePretty, formatTime12h } from '../api';
import TopBar from '../components/TopBar';

export default function CrBookingConfirmPage() {
  const navigate = useNavigate();
  const [pending] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('mcss_pending_booking') || 'null');
    } catch {
      return null;
    }
  });
  const [notes, setNotes] = useState(pending?.notes || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState(null);

  if (!pending) {
    return (
      <div className="mcss-shell">
        <TopBar backTo="/cr-request.html" titleOverride="Confirm Makeup Booking" />
        <div className="mcss-card text-secondary">
          No pending room selection found.{' '}
          <button type="button" className="btn btn-link p-0" onClick={() => navigate('/cr-request.html')}>
            Start a new request
          </button>
        </div>
      </div>
    );
  }

  const handleConfirm = async () => {
    setError('');
    setLoading(true);
    try {
      const idemKey = `book-${pending.sectionId}-${pending.room.roomId}-${pending.date}-${pending.startTime}-${Date.now()}`;
      const data = await apiFetch('/api/cr/bookings', {
        method: 'POST',
        headers: { 'Idempotency-Key': idemKey },
        body: JSON.stringify({
          courseCode: pending.courseCode,
          sectionId: pending.sectionId,
          roomId: pending.room.roomId,
          date: pending.date,
          startTime: pending.startTime,
          endTime: pending.endTime,
          expectedAttendance: pending.expectedAttendance,
          notes,
          teacherRequestId: pending.teacherRequestId || undefined,
        }),
      });
      sessionStorage.removeItem('mcss_pending_booking');
      setConfirmed(data);
    } catch (err) {
      setError(err.message || 'Booking failed. Try again.');
    } finally {
      setLoading(false);
    }
  };

  if (confirmed) {
    return (
      <div className="mcss-shell">
        <div className="mcss-orb" />
        <TopBar backTo="/cr-my-bookings.html" titleOverride="Booking Confirmed" />

        <BookingCard booking={confirmed.booking} className="mcss-banner-green">
          <div className="fw-bold fs-5 mb-1">
            <i className="bi bi-check-circle-fill me-2" />
            Booking Successful
          </div>
          <div>
            Booking #{confirmed.booking.bookingId} is confirmed.{' '}
            {confirmed.notifications?.notifiedCount
              ? `${confirmed.notifications.notifiedCount} people in your section were notified.`
              : 'Nobody else in your section has an account to notify yet.'}
          </div>
        </BookingCard>

        <button
          type="button"
          className="mcss-btn-primary"
          onClick={() => navigate('/cr-my-bookings.html')}
        >
          Back to CR Portal
        </button>
      </div>
    );
  }

  return (
    <div className="mcss-shell">
      <div className="mcss-orb" />
      <TopBar backTo="/cr-request.html" titleOverride="Confirm Makeup Booking" />

      <div className="mcss-card">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <span className="mono fw-semibold" style={{ color: 'var(--mcss-navy)', fontSize: '0.82rem' }}>
            BOOKING SUMMARY
          </span>
          <span className="mcss-pill" style={{ background: 'var(--mcss-surface-soft)' }}>
            Ready to reserve
          </span>
        </div>

        <div className="text-secondary small">Course & Section</div>
        <div className="fw-bold mb-3" style={{ fontSize: '1.08rem' }}>
          {pending.courseCode} {pending.courseTitle} ({pending.sectionName || pending.sectionId})
        </div>

        <div className="row g-2 mb-3">
          <div className="col-6">
            <div className="text-secondary small">Date</div>
            <div className="mono fw-semibold">{formatDatePretty(pending.date)}</div>
          </div>
          <div className="col-6">
            <div className="text-secondary small">Room</div>
            <div className="mono fw-semibold">
              {pending.room.roomId} ({pending.room.capacity} seats, {pending.room.capacity - pending.expectedAttendance} left over)
            </div>
          </div>
        </div>

        <div className="text-secondary small">Time Slot</div>
        <div className="mono fw-semibold">
          {formatTime12h(pending.startTime)} – {formatTime12h(pending.endTime)}
        </div>
      </div>

      {error && <div className="alert alert-danger rounded-4">{error}</div>}

      <div className="mb-3">
        <label className="form-label fw-semibold">Setup notes (optional)</label>
        <input
          type="text"
          className="mcss-input"
          placeholder="Projector and whiteboard markers"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      <div className="mcss-card d-flex align-items-center gap-3 py-3">
        <i className="bi bi-megaphone fs-4" style={{ color: 'var(--mcss-navy)' }} />
        <div className="text-secondary" style={{ fontSize: '0.86rem' }}>
          Reserves Room {pending.room.roomId} for {pending.expectedAttendance} people and notifies {pending.sectionId}.
        </div>
      </div>

      <button type="button" className="mcss-btn-primary mb-2" onClick={handleConfirm} disabled={loading}>
        {loading ? 'Confirming...' : 'Confirm & Notify Class'}
      </button>

      <button
        type="button"
        className="mcss-btn-soft w-100"
        onClick={() => navigate('/cr-request.html')}
      >
        Choose Another Room
      </button>
    </div>
  );
}
