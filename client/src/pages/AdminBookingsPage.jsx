import PageHeading from '../components/PageHeading';
import BookingCard from '../components/BookingCard';
import React, { useEffect, useState } from 'react';
import { apiFetch, formatDatePretty, formatTime12h, getStoredToken } from '../api';
import TopBar from '../components/TopBar';

export default function AdminBookingsPage() {
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterDate, setFilterDate] = useState('');
  const [data, setData] = useState({ bookings: [], total: 0, confirmedCount: 0, cancelledCount: 0 });
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [msg, setMsg] = useState('');

  const loadBookings = () => {
    const params = new URLSearchParams();
    if (filterStatus === 'Pending') params.set('status', 'Pending');
    if (filterStatus === 'Confirmed') params.set('status', 'Confirmed');
    if (filterStatus === 'Cancelled') params.set('status', 'Revoked');
    if (filterDate) params.set('date', filterDate);

    apiFetch(`/api/admin/bookings?${params.toString()}`)
      .then(setData)
      .catch(() => {});
  };

  useEffect(() => {
    loadBookings();
  }, [filterStatus, filterDate]);

  const handleApproveBooking = async (bookingId) => {
    try {
      const res = await apiFetch(`/api/admin/bookings/${bookingId}/approve`, { method: 'POST' });
      setMsg(res.message || `Booking #${bookingId} approved.`);
      loadBookings();
    } catch (err) {
      setMsg(err.message);
    }
  };

  const handleRejectBooking = async (bookingId) => {
    try {
      const res = await apiFetch(`/api/admin/bookings/${bookingId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Rejected by Admin' }),
      });
      setMsg(res.message || `Booking #${bookingId} rejected.`);
      loadBookings();
    } catch (err) {
      setMsg(err.message);
    }
  };

  const handleRevoke = async (e) => {
    e.preventDefault();
    if (!revokeTarget) return;
    try {
      await apiFetch(`/api/admin/bookings/${revokeTarget.bookingId}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason: revokeReason }),
      });
      setMsg(`Booking #${revokeTarget.bookingId} revoked.`);
      setRevokeTarget(null);
      setRevokeReason('');
      loadBookings();
    } catch (err) {
      setMsg(err.message);
    }
  };

  const handleFlag = async (bookingId) => {
    try {
      await apiFetch(`/api/admin/bookings/${bookingId}/flag`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Flagged for coordinator review' }),
      });
      setMsg(`Booking #${bookingId} flagged.`);
      loadBookings();
    } catch (err) {
      setMsg(err.message);
    }
  };

  const handleExport = async (format) => {
    const token = getStoredToken();
    const res = await fetch(`/api/admin/reports?format=${format}`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mcss-bookings-report.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mcss-shell">
      <div className="mcss-orb" />
      <TopBar />

      <PageHeading title="Class bookings" subtitle="Review requests and manage confirmed classes.">
        <div className="d-flex gap-2">
          <button
            type="button"
            className="mcss-btn-soft py-2 px-3"
            style={{ color: 'var(--mcss-teal)', fontSize: '0.85rem' }}
            onClick={() => handleExport('csv')}
          >
            <i className="bi bi-download" /> Export CSV
          </button>
          <button
            type="button"
            className="mcss-btn-soft py-2 px-3"
            style={{ fontSize: '0.85rem' }}
            onClick={() => handleExport('pdf')}
          >
            PDF
          </button>
        </div>
      </PageHeading>

      <div className="mcss-segmented admin-mode mb-3">
        {['All', 'Pending', 'Confirmed', 'Cancelled'].map((tab) => (
          <button
            key={tab}
            type="button"
            className={filterStatus === tab ? 'active' : ''}
            onClick={() => setFilterStatus(tab)}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="d-flex justify-content-between align-items-center mb-3 gap-2">
        <div className="text-secondary small">
          {data.total} bookings · {data.confirmedCount} confirmed · {data.cancelledCount} cancelled
        </div>
        <input
          type="date"
          className="mcss-input mono py-1 px-2"
          style={{ width: 'auto', fontSize: '0.82rem' }}
          value={filterDate}
          onChange={(e) => setFilterDate(e.target.value)}
        />
      </div>

      {msg && <div className="mcss-banner-green small fw-semibold">{msg}</div>}

      {data.bookings.length === 0 ? (
        <div className="mcss-card text-secondary">No bookings found.</div>
      ) : (
        data.bookings.map((bk) => {
          const isCancelled = bk.status === 'Cancelled' || bk.status === 'Revoked';
          return (
            <BookingCard key={bk.bookingId} booking={bk}>
              <div className="d-flex justify-content-between align-items-center mb-1">
                <span className="mono fw-semibold" style={{ color: 'var(--mcss-teal)', fontSize: '0.84rem' }}>
                  #{bk.bookingId} · {bk.courseCode} ({bk.sectionId.replace('-', ' ')})
                </span>
                <span
                  className={`mcss-pill ${
                    isCancelled ? 'mcss-pill-red' : bk.status === 'Pending' ? 'mcss-pill-amber' : 'mcss-pill-green'
                  }`}
                >
                  {isCancelled ? 'Cancelled' : bk.status}
                </span>
              </div>

              <div className="fw-bold mb-2" style={{ fontSize: '1.08rem' }}>
                Room {bk.roomId} • {formatDatePretty(bk.date)}
              </div>

              <div className="d-flex justify-content-between align-items-center text-secondary mb-3" style={{ fontSize: '0.88rem' }}>
                <span>CR: {bk.crName || bk.crId}</span>
                <span className="mono" style={{ fontSize: '0.84rem' }}>
                  {formatTime12h(bk.startTime)} – {formatTime12h(bk.endTime)}
                </span>
              </div>

              {bk.flagged && (
                <div className="small text-warning fw-semibold mb-2">
                  <i className="bi bi-flag-fill me-1" /> {bk.flagReason}
                </div>
              )}

              {isCancelled ? (
                <div className="text-secondary small pt-2 border-top">
                  {bk.reason || 'Revoked by Batch Coordinator.'}
                </div>
              ) : bk.status === 'Pending' ? (
                <div className="d-flex justify-content-end gap-2 pt-2 border-top">
                  <button
                    type="button"
                    className="btn btn-sm btn-success rounded-pill px-3"
                    onClick={() => handleApproveBooking(bk.bookingId)}
                  >
                    <i className="bi bi-check-lg me-1" /> Accept & Notify CR
                  </button>
                  <button
                    type="button"
                    className="mcss-btn-danger-soft py-1 px-3"
                    style={{ fontSize: '0.85rem' }}
                    onClick={() => handleRejectBooking(bk.bookingId)}
                  >
                    Reject
                  </button>
                </div>
              ) : (
                <div className="d-flex justify-content-end gap-2 pt-2 border-top">
                  <button
                    type="button"
                    className="mcss-btn-soft py-1 px-3"
                    style={{ fontSize: '0.85rem' }}
                    onClick={() => handleFlag(bk.bookingId)}
                  >
                    Flag Issue
                  </button>
                  <button
                    type="button"
                    className="mcss-btn-danger-soft py-1 px-3"
                    style={{ fontSize: '0.85rem' }}
                    onClick={() => setRevokeTarget(bk)}
                  >
                    Cancel Booking
                  </button>
                </div>
              )}
            </BookingCard>
          );
        })
      )}

      {revokeTarget && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: 'rgba(15,23,42,0.45)', zIndex: 100 }}
          onClick={() => setRevokeTarget(null)}
        >
          <div className="mcss-card w-100" style={{ maxWidth: '420px' }} onClick={(e) => e.stopPropagation()}>
            <h5 className="fw-bold mb-2">Revoke Booking #{revokeTarget.bookingId}</h5>
            <p className="small text-secondary mb-3">
              Frees Room {revokeTarget.roomId} and notifies {revokeTarget.sectionId} students.
            </p>
            <form onSubmit={handleRevoke}>
              <input
                type="text"
                className="mcss-input mb-3"
                placeholder="Reason for revocation (required)"
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                required
              />
              <div className="d-flex gap-2">
                <button type="button" className="mcss-btn-soft flex-fill" onClick={() => setRevokeTarget(null)}>
                  Back
                </button>
                <button type="submit" className="mcss-btn-primary flex-fill bg-danger">
                  Confirm Revoke
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
