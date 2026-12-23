import PageHeading from '../components/PageHeading';
import BookingCard from '../components/BookingCard';
import React, { useState } from 'react';
import { apiFetch, formatDatePretty, formatTime12h, getStoredToken } from '../api';
import TopBar from '../components/TopBar';
import Modal from '../components/Modal';
import StatusPill from '../components/StatusPill';
import { hasEnded, isCancelled as checkCancelled } from '../lib/schedule';
import useLiveData from '../lib/useLiveData';

export default function AdminBookingsPage() {
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterDate, setFilterDate] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [msg, setMsg] = useState(null); // { ok, text }

  const filters = new URLSearchParams();
  if (filterStatus !== 'All') filters.set('status', filterStatus);
  if (filterDate) filters.set('date', filterDate);
  const { data: loaded, error, loading } = useLiveData(
    () => apiFetch(`/api/admin/bookings?${filters}&page=${page}`),
    [filterStatus, filterDate, page]
  );
  const data = loaded || { bookings: [], allCount: 0, confirmedCount: 0, cancelledCount: 0, totalPages: 1 };

  const act = async (bookingId, action, reason, done) => {
    setBusy(true);
    try {
      await apiFetch(`/api/admin/bookings/${bookingId}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      setMsg({ ok: true, text: `Booking #${bookingId} ${done}.` });
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  };
  const handleRevoke = async (e) => {
    e.preventDefault();
    await act(revokeTarget.bookingId, 'revoke', revokeReason, 'cancelled and its class notified');
    setRevokeTarget(null);
    setRevokeReason('');
  };

  const handleExport = async (format) => {
    const token = getStoredToken();
    const res = await fetch(`/api/admin/reports?format=${format}&${filters}`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      setMsg({ ok: false, text: 'Could not create the report. Please try again.' });
      return;
    }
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
            <i className="bi bi-file-earmark-pdf" /> Export PDF
          </button>
        </div>
      </PageHeading>

      <div className="mcss-segmented admin-mode mb-3">
        {['All', 'Pending', 'Confirmed', 'Cancelled'].map((tab) => (
          <button
            key={tab}
            type="button"
            className={filterStatus === tab ? 'active' : ''}
            onClick={() => { setFilterStatus(tab); setPage(1); }}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="d-flex justify-content-between align-items-center mb-3 gap-2">
        <div className="text-secondary small">
          {data.allCount} bookings · {data.confirmedCount} confirmed · {data.cancelledCount} cancelled
        </div>
        <input
          type="date"
          className="mcss-input mono py-1 px-2"
          style={{ width: 'auto', fontSize: '0.82rem' }}
          value={filterDate}
          aria-label="Filter by date"
          onChange={(e) => { setFilterDate(e.target.value); setPage(1); }}
        />
      </div>

      {msg && <div role="status" className={`${msg.ok ? 'mcss-banner-green' : 'mcss-banner-red'} small fw-semibold`}>{msg.text}</div>}

      {loading ? (
        <div className="mcss-card text-secondary">Loading bookings...</div>
      ) : error && !loaded ? (
        <div className="mcss-card text-danger">{error.message}</div>
      ) : data.bookings.length === 0 ? (
        <div className="mcss-card text-secondary">No bookings found.</div>
      ) : (
        data.bookings.map((bk) => {
          const isCancelled = checkCancelled(bk);
          return (
            <BookingCard key={bk.bookingId} booking={bk} className={`mcss-card ${isCancelled ? 'cancelled-card' : ''}`}>
              <div className="d-flex justify-content-between align-items-center mb-1">
                <span className="mono fw-semibold" style={{ color: 'var(--mcss-teal)', fontSize: '0.84rem' }}>
                  #{bk.bookingId} · {bk.courseCode} ({bk.sectionId})
                </span>
                <StatusPill booking={bk} />
              </div>

              <div className={`fw-bold ${isCancelled ? 'cancelled-title' : ''}`} style={{ fontSize: '1.08rem' }}>
                {bk.courseTitle}
              </div>
              <div className="mb-2">Room {bk.roomId} · {formatDatePretty(bk.date)}</div>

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
                  {bk.status === 'Revoked' ? 'Cancelled by Admin' : 'Cancelled by the CR'}
                  {bk.reason && bk.reason !== 'Cancelled by CR' && `. Reason: ${bk.reason}`}
                </div>
              ) : bk.status === 'Pending' ? (
                <div className="d-flex justify-content-end gap-2 pt-2 border-top">
                  <button
                    type="button"
                    className="btn btn-sm btn-success rounded-pill px-3"
                    disabled={busy}
                    onClick={() => act(bk.bookingId, 'approve', undefined, 'approved')}
                  >
                    <i className="bi bi-check-lg me-1" /> Accept & Notify CR
                  </button>
                  <button
                    type="button"
                    className="mcss-btn-danger-soft py-1 px-3"
                    style={{ fontSize: '0.85rem' }}
                    disabled={busy}
                    onClick={() => act(bk.bookingId, 'reject', 'Rejected by Admin', 'rejected')}
                  >
                    Reject
                  </button>
                </div>
              ) : !hasEnded(bk) && (
                <div className="d-flex justify-content-end gap-2 pt-2 border-top">
                  <button
                    type="button"
                    className="mcss-btn-soft py-1 px-3"
                    style={{ fontSize: '0.85rem' }}
                    disabled={busy || bk.flagged}
                    onClick={() => act(bk.bookingId, 'flag', 'Flagged for coordinator review', 'flagged')}
                  >
                    {bk.flagged ? 'Flagged' : 'Flag Issue'}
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

      {data.totalPages > 1 && (
        <div className="d-flex justify-content-center align-items-center gap-3 mt-3">
          <button type="button" className="mcss-btn-soft" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="small text-secondary">Page {page} of {data.totalPages}</span>
          <button type="button" className="mcss-btn-soft" disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}

      <Modal open={Boolean(revokeTarget)} onClose={() => !busy && setRevokeTarget(null)} title="Cancel this class?">
        <p className="text-secondary">
          {revokeTarget?.courseTitle}, {formatDatePretty(revokeTarget?.date)}. This frees Room {revokeTarget?.roomId} and
          notifies {revokeTarget?.sectionId}.
        </p>
        <form onSubmit={handleRevoke}>
          <input
            type="text"
            className="mcss-input mb-3"
            placeholder="Reason shown to the class"
            aria-label="Reason for cancelling"
            value={revokeReason}
            onChange={(e) => setRevokeReason(e.target.value)}
            required
          />
          <div className="d-flex gap-2">
            <button type="button" className="mcss-btn-soft flex-fill" disabled={busy} onClick={() => setRevokeTarget(null)}>
              Keep class
            </button>
            <button type="submit" className="mcss-btn-danger flex-fill" disabled={busy}>
              {busy ? 'Cancelling...' : 'Cancel class'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
