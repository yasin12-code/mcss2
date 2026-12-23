import PageHeading from '../components/PageHeading';
import BookingCard from '../components/BookingCard';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch, formatShortDate, formatTime12h } from '../api';
import { useAuth } from '../context/AuthContext';
import TopBar from '../components/TopBar';
import Modal from '../components/Modal';
import StatusPill from '../components/StatusPill';
import { bookingStatus, isCancelled } from '../lib/schedule';
import useLiveData from '../lib/useLiveData';

export default function CrMyBookingsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: loaded, error, loading } = useLiveData(() => apiFetch('/api/cr/bookings'));
  const data = loaded || { bookings: [], teacherRequests: [], section: null };
  const [msg, setMsg] = useState(null); // { ok, text }
  const [target, setTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const handleCancel = async () => {
    setCancelling(true);
    try {
      await apiFetch(`/api/cr/bookings/${target.bookingId}`, { method: 'DELETE' });
      setMsg({ ok: true, text: `${target.courseTitle} on ${formatShortDate(target.date)} is cancelled. The class has been notified.` });
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setCancelling(false);
      setTarget(null);
    }
  };

  const activeBookings = data.bookings.filter((b) => bookingStatus(b).label === 'Confirmed');
  const pendingTeacherRequests = (data.teacherRequests || []).filter((r) => r.status === 'Pending');

  const handleBookFromTeacherRequest = (req) => {
    sessionStorage.setItem('mcss_teacher_req_prefill', JSON.stringify(req));
    navigate('/cr-request.html');
  };

  return (
    <div className="mcss-shell">
      <div className="mcss-orb" />
      <TopBar />

      <PageHeading calendar title="My bookings" subtitle={[user?.name, data.section?.name || user?.sectionId, data.section?.studentCount && data.section.studentCount + ' students'].filter(Boolean).join(' / ')} />

      {msg && <div role="status" className={`${msg.ok ? 'mcss-banner-green' : 'mcss-banner-red'} small fw-semibold`}>{msg.text}</div>}

      <div className="mcss-card booking-cta">
        <div className="d-flex justify-content-between align-items-start mb-3">
          <div>
            <h2 className="fw-bold mb-1" style={{ fontSize: '1.2rem' }}>
              Arrange a Makeup Class
            </h2>
            <div className="text-secondary" style={{ fontSize: '0.88rem' }}>
              Find a room and notify {(user?.sectionId || '').replace('-', ' ')}.
              <br />
              8:30 AM – 4:00 PM
            </div>
          </div>

        </div>

        <Link to="/cr-request.html" className="mcss-btn-primary text-decoration-none">
          <i className="bi bi-calendar-plus" /> Book Makeup Class
        </Link>
      </div>

      {pendingTeacherRequests.length > 0 && (
        <div className="mcss-card" style={{ borderLeft: '4px solid var(--mcss-navy)' }}>
          <div className="d-flex justify-content-between align-items-center mb-2">
            <div className="fw-bold" style={{ fontSize: '1.08rem' }}>
              <i className="bi bi-envelope-paper me-2" />
              Teacher Makeup Requests ({pendingTeacherRequests.length})
            </div>
            <span className="mcss-pill mcss-pill-amber">Action Needed</span>
          </div>
          {pendingTeacherRequests.map((tr) => (
            <div
              key={tr.requestId}
              className="d-flex flex-wrap justify-content-between align-items-center gap-2 py-2 border-bottom"
            >
              <div>
                <div className="fw-semibold">
                  {tr.teacherName} · {tr.courseCode}
                </div>
                <div className="small text-secondary">
                  {formatShortDate(tr.preferredDate)} · {formatTime12h(tr.startTime)} – {formatTime12h(tr.endTime)}
                  {tr.notes ? ` · ${tr.notes}` : ''}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-primary rounded-pill px-3"
                onClick={() => handleBookFromTeacherRequest(tr)}
              >
                <i className="bi bi-calendar-plus me-1" /> Book Room
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="d-flex justify-content-between align-items-center mb-2 mt-3">
        <div className="fw-bold" style={{ fontSize: '1.15rem' }}>
          {(user?.sectionId || '').replace('-', ' ')} Bookings
        </div>
        <div className="text-secondary small">{activeBookings.length} active</div>
      </div>

      {loading ? (
        <div className="mcss-card text-secondary">Loading bookings...</div>
      ) : error && !loaded ? (
        <div className="mcss-card text-danger">{error.message}</div>
      ) : data.bookings.length === 0 ? (
        <div className="mcss-card text-secondary">No bookings found.</div>
      ) : (
        data.bookings.map((bk) => (
          <BookingCard key={bk.bookingId} booking={bk} className={`mcss-card ${isCancelled(bk) ? 'cancelled-card' : ''}`}>
            <div className="d-flex justify-content-between align-items-center mb-1">
              <span className="mono fw-semibold" style={{ color: 'var(--mcss-navy)', fontSize: '0.86rem' }}>
                {bk.courseCode} · #{bk.bookingId}
              </span>
              <StatusPill booking={bk} />
            </div>

            <div className={`fw-bold mb-2 ${isCancelled(bk) ? 'cancelled-title' : ''}`} style={{ fontSize: '1.08rem' }}>
              {bk.courseTitle || bk.courseCode}
            </div>

            <div className="d-flex justify-content-between align-items-center text-secondary mb-2" style={{ fontSize: '0.88rem' }}>
              <span className="mono" style={{ fontSize: '0.82rem' }}>
                {formatShortDate(bk.date)} · {formatTime12h(bk.startTime)} – {formatTime12h(bk.endTime)}
              </span>
              <span className="fw-semibold text-reset">Room {bk.roomId}</span>
            </div>

            <div className="d-flex justify-content-between align-items-center pt-2 border-top">
              <span className="text-secondary" style={{ fontSize: '0.82rem' }}>
                {isCancelled(bk)
                  ? bk.reason && `Reason: ${bk.reason}`
                  : bk.totalRecipients > 0
                    ? `${bk.notifiedCount} of ${bk.totalRecipients} people notified`
                    : 'No registered classmates to notify yet'}
                {activeBookings.includes(bk) && !bk.canCancel &&
                  ` · The ${data.cancelWindowHours}-hour cancellation window has passed. Ask Admin to cancel.`}
              </span>
              {bk.canCancel && (
                <button
                  type="button"
                  className="mcss-btn-danger-soft py-1 px-3"
                  style={{ fontSize: '0.8rem' }}
                  onClick={() => setTarget(bk)}
                >
                  Cancel
                </button>
              )}
            </div>
          </BookingCard>
        ))
      )}

      <Modal open={Boolean(target)} onClose={() => !cancelling && setTarget(null)} title="Cancel this class?">
        <p className="text-secondary">
          {target?.courseTitle}, {formatShortDate(target?.date)} at {formatTime12h(target?.startTime)}. This frees
          Room {target?.roomId} and notifies the class.
        </p>
        <div className="d-flex gap-2">
          <button type="button" className="mcss-btn-soft flex-fill" disabled={cancelling} onClick={() => setTarget(null)}>
            Keep class
          </button>
          <button type="button" className="mcss-btn-danger flex-fill" disabled={cancelling} onClick={handleCancel}>
            {cancelling ? 'Cancelling...' : 'Cancel class'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
