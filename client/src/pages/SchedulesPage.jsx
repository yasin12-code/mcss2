import PageHeading from '../components/PageHeading';
import BookingCard from '../components/BookingCard';
import React, { useState } from 'react';
import { apiFetch, formatTime12h, formatShortDate } from '../api';
import { useAuth } from '../context/AuthContext';
import TopBar from '../components/TopBar';
import ExcelTimetableGrid from '../components/ExcelTimetableGrid';
import CancelledList from '../components/CancelledList';
import Select from '../components/Select';
import { hasEnded, printPage } from '../lib/schedule';
import useLiveData from '../lib/useLiveData';

export default function SchedulesPage() {
  const { user } = useAuth();
  const [sectionId, setSectionId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [instructor, setInstructor] = useState('');

  const { data, error, loading } = useLiveData(() => {
    const filters = Object.entries({ sectionId, roomId, instructor }).filter(([, v]) => v);
    return apiFetch(`/api/schedules?${new URLSearchParams(filters)}`);
  }, [sectionId, roomId, instructor]);
  const { blocks = [], sections = [], rooms = [], instructors = [], cancelled = [] } = data || {};
  const makeups = (data?.makeups || []).filter((m) => !hasEnded(m));
  const filterText = [sectionId, roomId && `Room ${roomId}`, instructor].filter(Boolean).join(', ');

  return (
    <div className="mcss-shell">
      <div className="mcss-orb" />
      <TopBar />

      <PageHeading title="Class schedules" subtitle="Browse the weekly timetable and confirmed makeups.">
        <button
          type="button"
          className="mcss-btn-soft py-2 px-3 no-print"
          style={{ fontSize: '0.85rem' }}
          onClick={() => printPage(`MCSS schedule ${filterText}`.trim())}
        >
          <i className="bi bi-printer" /> Print / PDF
        </button>
      </PageHeading>
      <p className="print-only">
        {filterText || 'All sections'} · Printed {new Date().toLocaleDateString('en-GB', { dateStyle: 'long' })}
      </p>

      <div className="mcss-card mb-3 no-print">
        <div className="row g-2">
          <div className="col-md-4">
            <label className="form-label small fw-semibold mb-1">Section / Batch</label>
            <Select
              label="Section"
              value={sectionId}
              onChange={setSectionId}
              options={[
                { value: '', label: `All sections (${sections.length})` },
                ...sections.map((x) => ({ value: x.sectionId, label: x.sectionId, hint: x.program })),
              ]}
            />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold mb-1">Room / Lab</label>
            <Select
              label="Room"
              value={roomId}
              onChange={setRoomId}
              options={[
                { value: '', label: `All rooms (${rooms.length})` },
                ...rooms.map((r) => ({ value: r.roomId, label: r.name, hint: `${r.capacity} seats` })),
              ]}
            />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold mb-1">Instructor / Professor</label>
            <Select
              label="Instructor"
              value={instructor}
              onChange={setInstructor}
              options={[{ value: '', label: `All instructors (${instructors.length})` }, ...instructors]}
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="mcss-card text-secondary">Loading schedules...</div>
      ) : error && !data ? (
        <div className="mcss-card text-danger">{error.message}</div>
      ) : (
        <ExcelTimetableGrid
          blocks={blocks}
          makeups={makeups}
          showSection={!sectionId}
        />
      )}

      {makeups.length > 0 && (
        <div className="mt-4">
          <h2 className="section-title">Upcoming makeup classes</h2>
          <div className="row g-2">
            {makeups.map((m) => (
              <div key={m.bookingId} className="col-md-4">
                <BookingCard booking={m} className="mcss-card mb-0">
                  <div className="mono small fw-semibold" style={{ color: 'var(--mcss-green)' }}>
                    {formatShortDate(m.date)} · {formatTime12h(m.startTime)} – {formatTime12h(m.endTime)}
                  </div>
                  <div className="fw-bold mt-1">{m.courseTitle || m.courseCode}</div>
                  <div className="small text-secondary">
                    {m.sectionId} · Room {m.roomId} · {m.bookingId}
                  </div>
                </BookingCard>
              </div>
            ))}
          </div>
        </div>
      )}
      <CancelledList bookings={cancelled} showSection />
    </div>
  );
}
