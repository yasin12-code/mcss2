import PageHeading from '../components/PageHeading';
import BookingCard from '../components/BookingCard';
import React, { useEffect, useState } from 'react';
import { apiFetch, formatTime12h, formatShortDate } from '../api';
import { useAuth } from '../context/AuthContext';
import TopBar from '../components/TopBar';
import ExcelTimetableGrid from '../components/ExcelTimetableGrid';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

export default function SchedulesPage() {
  const { user } = useAuth();
  const [blocks, setBlocks] = useState([]);
  const [makeups, setMakeups] = useState([]);
  const [sections, setSections] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [instructors, setInstructors] = useState([]);

  const [sectionId, setSectionId] = useState(user?.sectionId || '');
  const [roomId, setRoomId] = useState('');
  const [instructor, setInstructor] = useState('');
  const [loading, setLoading] = useState(true);

  const loadSchedules = (sec = sectionId, rm = roomId, inst = instructor) => {
    setLoading(true);
    const params = new URLSearchParams();
    if (sec) params.set('sectionId', sec);
    if (rm) params.set('roomId', rm);
    if (inst) params.set('instructor', inst);
    const qs = params.toString() ? `?${params.toString()}` : '';
    apiFetch(`/api/schedules${qs}`)
      .then((d) => {
        setBlocks(d.blocks || []);
        setMakeups(d.makeups || []);
        if (d.sections?.length) setSections(d.sections);
        if (d.rooms?.length) setRooms(d.rooms);
        if (d.instructors?.length) setInstructors(d.instructors);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadSchedules(user?.sectionId || '', '', '');
  }, []);

  return (
    <div className="mcss-shell">
      <div className="mcss-orb" />
      <TopBar />

      <PageHeading title="Class schedules" subtitle="Browse the weekly timetable and confirmed makeups.">
        <button
          type="button"
          className="mcss-btn-soft py-2 px-3 no-print"
          style={{ fontSize: '0.85rem' }}
          onClick={() => window.print()}
        >
          <i className="bi bi-printer" /> Print Schedule
        </button>
      </PageHeading>

      <div className="mcss-card mb-3 no-print">
        <div className="row g-2">
          <div className="col-md-4">
            <label className="form-label small fw-semibold mb-1">Section / Batch</label>
            {user?.role === 'admin' ? (
              <select
                className="mcss-input"
                value={sectionId}
                onChange={(e) => {
                  setSectionId(e.target.value);
                  loadSchedules(e.target.value, roomId, instructor);
                }}
              >
                <option value="">All Sections ({sections.length})</option>
                {sections.map((s) => (
                  <option key={s.sectionId} value={s.sectionId}>
                    {s.sectionId} — {s.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                className="mcss-input mono"
                value={user?.sectionId || 'Assigned Courses'}
                disabled
              />
            )}
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold mb-1">Room / Lab</label>
            <select
              className="mcss-input"
              value={roomId}
              onChange={(e) => {
                setRoomId(e.target.value);
                loadSchedules(sectionId, e.target.value, instructor);
              }}
            >
              <option value="">All Rooms ({rooms.length})</option>
              {rooms.map((r) => (
                <option key={r.roomId} value={r.roomId}>
                  {r.roomId} — {r.name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold mb-1">Instructor / Professor</label>
            <select
              className="mcss-input"
              value={instructor}
              onChange={(e) => {
                setInstructor(e.target.value);
                loadSchedules(sectionId, roomId, e.target.value);
              }}
            >
              <option value="">All Instructors ({instructors.length})</option>
              {instructors.map((inst) => (
                <option key={inst} value={inst}>
                  {inst}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="mcss-card text-secondary">Loading schedules...</div>
      ) : (
        <ExcelTimetableGrid
          blocks={blocks}
          makeups={makeups}
          showSection={user?.role === 'admin' && !sectionId}
        />
      )}

      {makeups.length > 0 && (
        <div className="mt-4">
          <div className="fw-bold mb-2" style={{ fontSize: '1.1rem' }}>
            Upcoming Confirmed Makeup Classes
          </div>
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
    </div>
  );
}
