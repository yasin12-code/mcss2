import PageHeading from '../components/PageHeading';
import BookingCard from '../components/BookingCard';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch, formatShortDate, formatTime12h } from '../api';
import { useAuth } from '../context/AuthContext';
import TopBar from '../components/TopBar';

export default function CrMyBookingsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState({ bookings: [], teacherRequests: [], section: null });
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  const loadBookings = () => {
    setLoading(true);
    apiFetch('/api/cr/bookings')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadBookings();
  }, []);

  const handleCancel = async (bookingId) => {
    if (!window.confirm(`Cancel booking #${bookingId}?`)) return;
    try {
      await apiFetch(`/api/cr/bookings/${bookingId}`, { method: 'DELETE' });
      setMsg(`Booking #${bookingId} cancelled.`);
      loadBookings();
    } catch (err) {
      setMsg(err.message);
    }
  };

  const activeBookings = (data.bookings || []).filter((b) => b.status === 'Confirmed');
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

      {msg && <div className="mcss-banner-green small fw-semibold">{msg}</div>}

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
      ) : data.bookings.length === 0 ? (
        <div className="mcss-card text-secondary">No bookings found.</div>
      ) : (
        data.bookings.map((bk) => (
          <BookingCard key={bk.bookingId} booking={bk}>
            <div className="d-flex justify-content-between align-items-center mb-1">
              <span className="mono fw-semibold" style={{ color: 'var(--mcss-navy)', fontSize: '0.86rem' }}>
                {bk.courseCode} · #{bk.bookingId}
              </span>
              <span
                className={`mcss-pill ${
                  bk.status === 'Confirmed' ? 'mcss-pill-green' : 'mcss-pill-red'
                }`}
              >
                {bk.status}
              </span>
            </div>

            <div className="fw-bold mb-2" style={{ fontSize: '1.08rem' }}>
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
                {bk.totalRecipients || data.section?.studentCount || 42}/
                {bk.totalRecipients || data.section?.studentCount || 42} notified · App & email
              </span>
              {bk.status === 'Confirmed' && (
                <button
                  type="button"
                  className="mcss-btn-danger-soft py-1 px-3"
                  style={{ fontSize: '0.8rem' }}
                  onClick={() => handleCancel(bk.bookingId)}
                >
                  Cancel
                </button>
              )}
            </div>
          </BookingCard>
        ))
      )}
    </div>
  );
}
