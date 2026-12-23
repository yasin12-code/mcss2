import PageHeading from '../components/PageHeading';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';
import TopBar from '../components/TopBar';

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState({
    makeupsThisWeek: 0,
    confirmedThisWeek: 0,
    availableRoomsToday: 0,
    failedNotificationsCount: 0,
  });
  const [failedList, setFailedList] = useState([]);
  const [pendingSignups, setPendingSignups] = useState([]);
  const [showFailedModal, setShowFailedModal] = useState(false);

  const loadData = () => {
    apiFetch('/api/admin/overview').then(setOverview).catch(() => {});
    apiFetch('/api/admin/notifications/failed').then((d) => setFailedList(d.failed || [])).catch(() => {});
    apiFetch('/api/admin/signups/pending').then((d) => setPendingSignups(d.users || [])).catch(() => {});
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRetry = async (id) => {
    try {
      await apiFetch(`/api/admin/notifications/${id}/retry`, { method: 'POST' });
      loadData();
    } catch {
      // ignore
    }
  };

  return (
    <div className="mcss-shell">
      <div className="mcss-orb" />
      <TopBar />

      <PageHeading calendar title="Campus overview" subtitle={'Welcome, ' + (user?.name || 'Administrator')} />

      <div className="row g-3 mb-3 metric-row">
        <div className="col-6">
          <div className="mcss-card mb-0 h-100">
            <div className="text-secondary small mb-1">Pending Account Approvals</div>
            <div className="fw-bold" style={{ fontSize: '2rem', color: 'var(--mcss-teal)', lineHeight: 1.1 }}>
              {pendingSignups.length}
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
              {overview.availableRoomsToday}
            </div>
            <div className="text-secondary small mt-1">Today 8:30–4:00</div>
          </div>
        </div>
      </div>

      {(overview.failedNotificationsCount > 0 || failedList.length > 0) && (
        <div
          className="mcss-banner-amber d-flex gap-3 align-items-start"
          style={{ cursor: 'pointer' }}
          onClick={() => setShowFailedModal(true)}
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
      {showFailedModal && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: 'rgba(15,23,42,0.45)', zIndex: 100 }}
          onClick={() => setShowFailedModal(false)}
        >
          <div className="mcss-card w-100" style={{ maxWidth: '460px' }} onClick={(e) => e.stopPropagation()}>
            <h5 className="fw-bold mb-3">Failed Notifications Queue</h5>
            {failedList.length === 0 ? (
              <div className="text-secondary small">All notifications delivered.</div>
            ) : (
              failedList.map((f) => (
                <div key={f._id} className="p-2 rounded-3 mb-2" style={{ background: 'var(--mcss-surface-soft)' }}>
                  <div className="d-flex justify-content-between align-items-center">
                    <span className="mono small fw-bold">{f.userId} ({f.channel})</span>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary rounded-pill"
                      onClick={() => handleRetry(f._id)}
                    >
                      Retry
                    </button>
                  </div>
                  <div className="small text-secondary mt-1">{f.error}</div>
                </div>
              ))
            )}
            <button type="button" className="mcss-btn-soft w-100 mt-2" onClick={() => setShowFailedModal(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
