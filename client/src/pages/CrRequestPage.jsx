import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch, formatShortDate, formatTime12h } from '../api';
import { useAuth } from '../context/AuthContext';
import TopBar from '../components/TopBar';

const TIME_OPTIONS = [
  '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00',
];

export default function CrRequestPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [courses, setCourses] = useState([]);
  const [section, setSection] = useState(null);
  const [step, setStep] = useState(1);

  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const [courseCode, setCourseCode] = useState('');
  const [date, setDate] = useState(tomorrow);
  const [startTime, setStartTime] = useState('11:30');
  const [endTime, setEndTime] = useState('13:00');
  const [expectedAttendance, setExpectedAttendance] = useState(42);
  const [notes, setNotes] = useState('');

  const [teacherRequestId, setTeacherRequestId] = useState(null);
  const [lookupResult, setLookupResult] = useState(null);
  const [error, setError] = useState('');
  const [allowDraft, setAllowDraft] = useState(false);
  const [draftSaved, setDraftSaved] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let prefill = null;
    try {
      prefill = JSON.parse(sessionStorage.getItem('mcss_teacher_req_prefill') || 'null');
      if (prefill) sessionStorage.removeItem('mcss_teacher_req_prefill');
    } catch {
      prefill = null;
    }

    apiFetch('/api/cr/bookings')
      .then((d) => {
        setCourses(d.courses || []);
        setSection(d.section || null);
        if (prefill) {
          setCourseCode(prefill.courseCode || d.courses?.[0]?.courseCode || '');
          setDate(prefill.preferredDate || tomorrow);
          setStartTime(prefill.startTime || '11:30');
          setEndTime(prefill.endTime || '13:00');
          setNotes(prefill.notes || `Requested by ${prefill.teacherName}`);
          setTeacherRequestId(prefill.requestId || null);
        } else if (d.courses?.length) {
          setCourseCode(d.courses[0].courseCode);
        }
        if (d.section?.studentCount) setExpectedAttendance(d.section.studentCount);
      })
      .catch(() => {});
  }, []);

  const handleLookup = async (e) => {
    e.preventDefault();
    setError('');
    setAllowDraft(false);
    setDraftSaved('');
    setLoading(true);
    try {
      const idemKey = `req-${user?.userId}-${courseCode}-${date}-${startTime}-${endTime}`;
      const data = await apiFetch('/api/cr/requests', {
        method: 'POST',
        headers: { 'Idempotency-Key': idemKey },
        body: JSON.stringify({
          courseCode,
          sectionId: user?.sectionId,
          date,
          startTime,
          endTime,
          expectedAttendance: Number(expectedAttendance) || 30,
          notes,
        }),
      });
      setLookupResult(data);
      setStep(2);
    } catch (err) {
      setError(err.message || 'Lookup failed');
      if (err.data?.allowDraft) setAllowDraft(true);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveDraft = async () => {
    try {
      await apiFetch('/api/cr/requests/draft', {
        method: 'POST',
        body: JSON.stringify({
          courseCode,
          date,
          startTime,
          endTime,
          expectedAttendance,
          notes,
          errorReason: error,
        }),
      });
      setDraftSaved('Request saved as draft.');
    } catch (err) {
      setError(err.message);
    }
  };

  const proceedToConfirm = (room, overrideDate, overrideStart, overrideEnd) => {
    const draftBooking = {
      courseCode: lookupResult.courseCode,
      courseTitle: lookupResult.courseTitle,
      sectionId: lookupResult.sectionId,
      sectionName: section?.name || lookupResult.sectionId,
      studentCount: section?.studentCount || expectedAttendance,
      date: overrideDate || lookupResult.date,
      startTime: overrideStart || lookupResult.startTime,
      endTime: overrideEnd || lookupResult.endTime,
      expectedAttendance: lookupResult.expectedAttendance,
      notes,
      room,
      teacherRequestId,
    };
    sessionStorage.setItem('mcss_pending_booking', JSON.stringify(draftBooking));
    navigate('/cr-booking-confirm.html');
  };

  if (step === 2 && lookupResult) {
    return (
      <div className="mcss-shell">
        <div className="mcss-orb" />
        <TopBar
          backTo="/cr-my-bookings.html"
          titleOverride="Available Rooms"
          subtitleOverride="Step 2 of 2 · Select a room to book"
        />

        <div className="mcss-card d-flex justify-content-between align-items-center">
          <div>
            <div className="mono fw-semibold" style={{ color: 'var(--mcss-navy)', fontSize: '0.86rem' }}>
              {lookupResult.courseCode} · {(lookupResult.sectionId || '').replace('-', ' ')} ·{' '}
              {lookupResult.expectedAttendance} seats
            </div>
            <div className="text-secondary mt-1" style={{ fontSize: '0.88rem' }}>
              {formatShortDate(lookupResult.date)} · {formatTime12h(lookupResult.startTime)} –{' '}
              {formatTime12h(lookupResult.endTime)}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-link fw-semibold text-decoration-none p-0"
            style={{ color: 'var(--mcss-navy)' }}
            onClick={() => setStep(1)}
          >
            Edit
          </button>
        </div>

        <div className="d-flex justify-content-between align-items-center mb-2">
          <div className="fw-bold" style={{ fontSize: '1.15rem' }}>
            {lookupResult.availableRooms.length} Matching Rooms
          </div>
          <div className="text-secondary small">By capacity</div>
        </div>

        {lookupResult.availableRooms.length === 0 ? (
          <div className="mcss-card">
            <div className="fw-bold text-danger mb-1">No Available Rooms</div>
            <div className="text-secondary small">
              All rooms matching {lookupResult.expectedAttendance} seats are occupied for this slot.
            </div>
          </div>
        ) : (
          lookupResult.availableRooms.map((room) => (
            <div key={room.roomId} className="mcss-card">
              <div className="d-flex justify-content-between align-items-start mb-1">
                <div className="fw-bold" style={{ fontSize: '1.05rem' }}>
                  {room.name} ({room.building})
                </div>
                <span className="mcss-pill mcss-pill-green">Available</span>
              </div>
              <div className="text-secondary mb-2" style={{ fontSize: '0.88rem' }}>
                {room.capacity} seats · {(room.features || []).join(' & ') || 'Standard'}
              </div>
              <div className="d-flex justify-content-between align-items-center mt-2">
                <span className="mono fw-semibold" style={{ fontSize: '0.84rem' }}>
                  {room.spareSeats} spare seats
                </span>
                <button
                  type="button"
                  className="mcss-btn-primary w-auto px-4 py-2"
                  style={{ fontSize: '0.9rem' }}
                  onClick={() => proceedToConfirm(room)}
                >
                  Select & Book
                </button>
              </div>
            </div>
          ))
        )}

        {lookupResult.suggestions?.length > 0 && (
          <>
            <div className="fw-bold mt-3 mb-2">Nearby Alternatives</div>
            {lookupResult.suggestions.map((sug, idx) => (
              <div key={idx} className="mcss-card">
                <div className="d-flex justify-content-between align-items-start mb-1">
                  <div className="fw-bold">{sug.room.name}</div>
                  <span className="mcss-pill mcss-pill-amber">Alt Time</span>
                </div>
                <div className="text-secondary small mb-2">
                  {sug.room.capacity} seats · {(sug.room.features || []).join(' & ')}
                </div>
                <div className="d-flex justify-content-between align-items-center">
                  <span className="mono small text-secondary">
                    {formatShortDate(sug.date)} · {formatTime12h(sug.startTime)} – {formatTime12h(sug.endTime)}
                  </span>
                  <button
                    type="button"
                    className="mcss-btn-soft py-1 px-3"
                    style={{ fontSize: '0.85rem' }}
                    onClick={() => proceedToConfirm(sug.room, sug.date, sug.startTime, sug.endTime)}
                  >
                    Select Alt
                  </button>
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="mcss-shell">
      <div className="mcss-orb" />
      <TopBar
        backTo="/cr-my-bookings.html"
        titleOverride="Request Makeup Class"
        subtitleOverride="Step 1 of 2 · Enter class details"
      />

      <div className="mcss-card d-flex align-items-center gap-3 py-3">
        <i className="bi bi-info-circle fs-5" style={{ color: 'var(--mcss-navy)' }} />
        <div className="text-secondary" style={{ fontSize: '0.88rem' }}>
          Future dates only
          <br />
          8:30 AM – 4:00 PM
        </div>
      </div>

      <div className="mcss-card">
        <form onSubmit={handleLookup}>
          {error && (
            <div className="alert alert-danger py-2 px-3 rounded-4 mb-3">
              {error}
              {allowDraft && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger ms-2"
                  onClick={handleSaveDraft}
                >
                  Save as Draft
                </button>
              )}
            </div>
          )}
          {draftSaved && <div className="mcss-banner-green small">{draftSaved}</div>}

          <div className="mb-3">
            <label className="form-label fw-semibold">Course</label>
            <select
              className="mcss-input"
              value={courseCode}
              onChange={(e) => setCourseCode(e.target.value)}
            >
              <option value="">-- Select Course --</option>
              {courses.map((c) => (
                <option key={c.courseCode} value={c.courseCode}>
                  {c.courseCode} — {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="mb-3">
            <label className="form-label fw-semibold">Section</label>
            <input
              type="text"
              className="mcss-input mono"
              value={section?.name || user?.sectionId || ''}
              readOnly
            />
            <div className="text-secondary mt-1" style={{ fontSize: '0.8rem' }}>
              Your authorized CR section
            </div>
          </div>

          <div className="mb-3">
            <label className="form-label fw-semibold">Preferred Date</label>
            <input
              type="date"
              className="mcss-input mono"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div className="row g-2 mb-3">
            <div className="col-6">
              <label className="form-label fw-semibold">Start Time</label>
              <select
                className="mcss-input mono"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              >
                {TIME_OPTIONS.slice(0, -1).map((t) => (
                  <option key={t} value={t}>
                    {formatTime12h(t)}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-6">
              <label className="form-label fw-semibold">End Time</label>
              <select
                className="mcss-input mono"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              >
                {TIME_OPTIONS.slice(1).map((t) => (
                  <option key={t} value={t}>
                    {formatTime12h(t)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mb-3">
            <label className="form-label fw-semibold">Attendees (optional)</label>
            <input
              type="number"
              className="mcss-input mono"
              min="1"
              value={expectedAttendance}
              onChange={(e) => setExpectedAttendance(e.target.value)}
            />
            <div className="text-secondary mt-1" style={{ fontSize: '0.8rem' }}>
              Filters rooms by seating capacity
            </div>
          </div>

          <div className="mb-4">
            <label className="form-label fw-semibold">Notes (optional)</label>
            <input
              type="text"
              className="mcss-input"
              placeholder="e.g. Projector required"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <button type="submit" className="mcss-btn-primary" disabled={loading}>
            {loading ? 'Checking availability...' : 'Find Available Rooms'}
          </button>
        </form>
      </div>
    </div>
  );
}
