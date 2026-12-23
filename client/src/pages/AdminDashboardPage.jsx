import CountUp from '../components/CountUp';
import PageHeading from '../components/PageHeading';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';
import TopBar from '../components/TopBar';
import Modal from '../components/Modal';
import useLiveData from '../lib/useLiveData';

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const { data, error } = useLiveData(() =>
    Promise.all([
      apiFetch('/api/admin/overview'),
      apiFetch('/api/admin/notifications/failed'),
      apiFetch('/api/admin/signups/pending'),
    ])
  );
  const [overview = {}, failed, signups] = data || [];
  const failedList = failed?.failed || [];
  const pendingSignups = signups?.users || [];
  const [showFailedModal, setShowFailedModal] = useState(false);
  const [retry, setRetry] = useState({ id: null, error: '' });

  const handleRetry = async (id) => {
    setRetry({ id, error: '' });
    try {
      await apiFetch(`/api/admin/notifications/${id}/retry`, { method: 'POST' });
      setRetry({ id: null, error: '' });
    } catch (err) {
      setRetry({ id: null, error: err.message });
    }
  };

  return (
    <div className="mcss-shell">
      <div className="mcss-orb" />
      <TopBar />

      <PageHeading calendar title="Campus overview" subtitle={'Welcome, ' + (user?.name || 'Administrator')} />

      {error && !data && <div className="mcss-banner-red">{error.message}</div>}

      <div className="row g-3 mb-3 metric-row">
        <div className="col-6">
          <div className="mcss-card mb-0 h-100">
            <div className="text-secondary small mb-1">Pending Account Approvals</div>
            <div className="fw-bold" style={{ fontSize: '2rem', color: 'var(--mcss-teal)', lineHeight: 1.1 }}>
              <CountUp value={pendingSignups.length} />
            </div>
            <div className="small mt-1" style={{ color: 'var(--mcss-amber)' }}>
              Student · CR · Teacher signups
            </div>
          </div>
        </div>
        <div className="col-6">
          <div className="mcss-card mb-0 h-100">
            <div className="text-secondary small mb-1">Available Rooms</div>
            <div className="fw-bold" style={{ fontSize: '2rem', lineHeight: 1.1 }}>
              {overview.availableRoomsToday == null ? '–' : <CountUp value={overview.availableRoomsToday} />}
              {overview.totalRooms > 0 && <small className="text-secondary fs-6 ms-2" style={{ letterSpacing: 0 }}>of {overview.totalRooms}</small>}
            </div>
            <div className="text-secondary small mt-1">
              {overview.availableRoomsNow == null
                ? 'With a free slot left today, 8:30 AM to 4:00 PM'
                : `With a free slot left today · ${overview.availableRoomsNow} free right now`}
            </div>
          </div>
        </div>
      </div>

      {(overview.failedNotificationsCount > 0 || failedList.length > 0) && (
        <div
          className="mcss-banner-amber d-flex gap-3 align-items-start"
          role="button"
          tabIndex={0}
          onClick={() => setShowFailedModal(true)}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setShowFailedModal(true)}
        >
          <i className="bi bi-exclamation-triangle fs-5 mt-1" />
          <div>
            <div className="fw-bold">
              {failedList.length || overview.failedNotificationsCount} notification deliveries failed
            </div>
            <div className="small">
              Bookings remain confirmed. Tap to retry failed notifications.
            </div>
          </div>
        </div>
      )}

      <div className="fw-bold mb-2 mt-2" style={{ fontSize: '1.15rem' }}>
        Administration
      </div>

      <div className="admin-actions">
      <Link to="/admin-users.html" className="mcss-action-card">
        <div className="d-flex align-items-center gap-3">
          <span className="mcss-icon-squircle teal">
            <i className="bi bi-person-check" />
          </span>
          <div>
            <div className="fw-bold d-flex align-items-center gap-2">
              Account Approvals &amp; Users
              {pendingSignups.length > 0 && (
                <span className="badge rounded-pill bg-warning text-dark">{pendingSignups.length} pending</span>
              )}
            </div>
            <div className="text-secondary small">Approve Student, CR &amp; Teacher signups and send emails</div>
          </div>
        </div>
        <i className="bi bi-chevron-right text-secondary" />
      </Link>

      <Link to="/admin-bookings.html" className="mcss-action-card">
        <div className="d-flex align-items-center gap-3">
          <span className="mcss-icon-squircle teal">
            <i className="bi bi-calendar-check" />
          </span>
          <div>
            <div className="fw-bold">Makeup Bookings</div>
            <div className="text-secondary small">
              Next 7 days: {overview.confirmedThisWeek ?? 0} confirmed, {overview.cancelledThisWeek ?? 0} cancelled
            </div>
          </div>
        </div>
        <i className="bi bi-chevron-right text-secondary" />
      </Link>

      <Link to="/admin-timetable.html" className="mcss-action-card">
        <div className="d-flex align-items-center gap-3">
          <span className="mcss-icon-squircle teal">
            <i className="bi bi-calendar-range" />
          </span>
          <div>
            <div className="fw-bold">Update Timetable</div>
            <div className="text-secondary small">Add, edit or import Excel schedules</div>
          </div>
        </div>
        <i className="bi bi-chevron-right text-secondary" />
      </Link>

      <Link to="/admin-audit.html" className="mcss-action-card">
        <div className="d-flex align-items-center gap-3">
          <span className="mcss-icon-squircle teal">
            <i className="bi bi-journal-text" />
          </span>
          <div>
            <div className="fw-bold">Audit Logs</div>
            <div className="text-secondary small">Security &amp; account approval trail</div>
          </div>
        </div>
        <i className="bi bi-chevron-right text-secondary" />
      </Link>

      </div>
      <Modal open={showFailedModal} onClose={() => setShowFailedModal(false)} title="Failed notifications">
        {retry.error && <div className="mcss-banner-red small">{retry.error}</div>}
        {failedList.length === 0 ? (
          <p className="text-secondary">All notifications delivered.</p>
        ) : (
          failedList.map((f) => (
            <div key={f._id} className="p-3 rounded-3 mb-2" style={{ background: 'var(--mcss-surface-soft)' }}>
              <div className="d-flex justify-content-between align-items-center gap-2">
                <span className="mono small fw-bold">{f.userId} ({f.channel})</span>
                <button
                  type="button"
                  className="mcss-btn-soft py-1 px-3"
                  disabled={retry.id === f._id}
                  onClick={() => handleRetry(f._id)}
                >
                  {retry.id === f._id ? 'Retrying...' : 'Retry'}
                </button>
              </div>
              <div className="small text-secondary mt-1">{f.error}</div>
            </div>
          ))
        )}
        <button type="button" className="mcss-btn-soft w-100 mt-2" onClick={() => setShowFailedModal(false)}>
          Close
        </button>
      </Modal>
    </div>
  );
}
