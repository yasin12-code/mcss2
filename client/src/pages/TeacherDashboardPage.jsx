import PageHeading from '../components/PageHeading';
import BookingCard from '../components/BookingCard';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, formatShortDate, formatTime12h } from '../api';
import { useAuth } from '../context/AuthContext';
import TopBar from '../components/TopBar';
import ExcelTimetableGrid from '../components/ExcelTimetableGrid';

const TIME_OPTIONS = [
  '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00',
];

export default function TeacherDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState({
    blocks: [],
    makeups: [],
    courses: [],
    allCourses: [],
    sections: [],
    requests: [],
  });
  const [loading, setLoading] = useState(true);

  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const [courseCode, setCourseCode] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [preferredDate, setPreferredDate] = useState(tomorrow);
  const [startTime, setStartTime] = useState('11:30');
  const [endTime, setEndTime] = useState('13:00');
  const [notes, setNotes] = useState('');
  const [reqMsg, setReqMsg] = useState('');
  const [reqErr, setReqErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadTeacherData = () => {
    apiFetch('/api/schedules/teacher/me')
      .then((d) => {
        setData(d);
        if (!courseCode && (d.courses?.[0] || d.allCourses?.[0])) {
          setCourseCode((d.courses?.[0] || d.allCourses?.[0]).courseCode);
        }
        if (!sectionId && d.sections?.[0]) {
          setSectionId(d.sections[0].sectionId);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadTeacherData();
  }, []);

  const handleRequestCr = async (e) => {
    e.preventDefault();
    setReqMsg('');
    setReqErr('');
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/schedules/teacher/request-makeup', {
        method: 'POST',
        body: JSON.stringify({
          courseCode,
          sectionId,
          preferredDate,
          startTime,
          endTime,
          notes,
        }),
      });
      setReqMsg(res.message || 'Request sent to CR!');
      setNotes('');
      loadTeacherData();
    } catch (err) {
      setReqErr(err.message || 'Failed to send request');
    } finally {
      setSubmitting(false);
    }
  };

  const courseOptions = data.courses?.length ? data.courses : data.allCourses || [];

  return (
    <div className="mcss-shell">
      <div className="mcss-orb" />
      <TopBar />

      <PageHeading title={'Welcome, ' + (user?.name || 'Teacher')} subtitle={[user?.designation || 'Faculty', user?.department].filter(Boolean).join(' / ')}>
        <Link to="/schedules.html" className="mcss-btn-soft py-2 px-3 text-decoration-none">
          <i className="bi bi-calendar-week" /> View Schedule Grid
        </Link>
      </PageHeading>

      {loading ? (
        <div className="mcss-card text-secondary">Loading your teaching schedule...</div>
      ) : (
        <>
          <div className="row g-3 mb-4 metric-row">
            <div className="col-md-4">
              <div className="mcss-card mb-0">
                <div className="small text-secondary">Weekly Sessions</div>
                <div className="fw-bold fs-3">{data.blocks.length}</div>
              </div>
            </div>
            <div className="col-md-4">
              <div className="mcss-card mb-0">
                <div className="small text-secondary">Courses Assigned</div>
                <div className="fw-bold fs-3">{data.courses.length}</div>
              </div>
            </div>
            <div className="col-md-4">
              <div className="mcss-card mb-0">
                <div className="small text-secondary">Upcoming Makeups</div>
                <div className="fw-bold fs-3" style={{ color: 'var(--mcss-green)' }}>{data.makeups.length}</div>
              </div>
            </div>
          </div>

          <div className="row g-3 mb-4">
            <div className="col-lg-6">
              <div className="mcss-card mb-0 h-100">
                <div className="fw-bold mb-1" style={{ fontSize: '1.1rem' }}>
                  <i className="bi bi-send me-2" />
                  Request CR to Book Makeup Class
                </div>
                <div className="text-secondary small mb-3">
                  Send a makeup class request directly to the section&apos;s CR to reserve an available room.
                </div>

                {reqMsg && <div className="mcss-banner-green small fw-semibold">{reqMsg}</div>}
                {reqErr && <div className="alert alert-danger rounded-4 small py-2">{reqErr}</div>}

                <form onSubmit={handleRequestCr}>
                  <div className="row g-2 mb-2">
                    <div className="col-sm-6">
                      <label className="form-label small fw-semibold mb-1">Course</label>
                      <select
                        className="mcss-input"
                        value={courseCode}
                        onChange={(e) => setCourseCode(e.target.value)}
                        required
                      >
                        {courseOptions.map((c) => (
                          <option key={c.courseCode} value={c.courseCode}>
                            {c.courseCode} — {c.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-sm-6">
                      <label className="form-label small fw-semibold mb-1">Section</label>
                      <select
                        className="mcss-input"
                        value={sectionId}
                        onChange={(e) => setSectionId(e.target.value)}
                        required
                      >
                        {(data.sections || []).map((s) => (
                          <option key={s.sectionId} value={s.sectionId}>
                            {s.sectionId} — {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="row g-2 mb-2">
                    <div className="col-sm-4">
                      <label className="form-label small fw-semibold mb-1">Preferred Date</label>
                      <input
                        type="date"
                        className="mcss-input mono"
                        value={preferredDate}
                        onChange={(e) => setPreferredDate(e.target.value)}
                        required
                      />
                    </div>
                    <div className="col-sm-4">
                      <label className="form-label small fw-semibold mb-1">Start</label>
                      <select
                        className="mcss-input mono"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                      >
                        {TIME_OPTIONS.slice(0, -1).map((t) => (
                          <option key={t} value={t}>{formatTime12h(t)}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-sm-4">
                      <label className="form-label small fw-semibold mb-1">End</label>
                      <select
                        className="mcss-input mono"
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                      >
                        {TIME_OPTIONS.slice(1).map((t) => (
                          <option key={t} value={t}>{formatTime12h(t)}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold mb-1">Notes for CR</label>
                    <input
                      type="text"
                      className="mcss-input"
                      placeholder="e.g. Lab required, quiz makeup..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </div>

                  <button type="submit" disabled={submitting} className="mcss-btn-primary">
                    {submitting ? 'Sending to CR...' : 'Send Makeup Request to CR'}
                  </button>
                </form>
              </div>
            </div>

            <div className="col-lg-6">
              <div className="mcss-card mb-0 h-100">
                <div className="fw-bold mb-2" style={{ fontSize: '1.1rem' }}>
                  My Requests Sent to CR ({(data.requests || []).length})
                </div>
                {(data.requests || []).length === 0 ? (
                  <div className="text-secondary small">No makeup requests sent to CR yet.</div>
                ) : (
                  <div style={{ maxHeight: '290px', overflowY: 'auto' }}>
                    {(data.requests || []).map((r) => (
                      <BookingCard key={r.requestId}
                        booking={r.status === 'Booked' && data.makeups.find(m => m.bookingId === r.bookingId)}
                        className="py-2 border-bottom d-flex flex-wrap justify-content-between align-items-center">
                        <div>
                          <div className="fw-semibold">
                            {r.courseCode} · {r.sectionId}
                          </div>
                          <div className="small text-secondary">
                            {formatShortDate(r.preferredDate)} · {formatTime12h(r.startTime)} – {formatTime12h(r.endTime)}
                          </div>
                        </div>
                        <span className={`mcss-pill ${r.status === 'Booked' ? 'mcss-pill-green' : 'mcss-pill-amber'}`}>
                          {r.status === 'Booked' ? `Booked (#${r.bookingId})` : 'Pending CR'}
                        </span>
                      </BookingCard>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="fw-bold mb-2" style={{ fontSize: '1.1rem' }}>
            Weekly teaching schedule
          </div>
          {data.blocks.length === 0 ? (
            <div className="mcss-card text-secondary">
              No direct classes matched your name yet.
            </div>
          ) : (
            <ExcelTimetableGrid blocks={data.blocks} makeups={data.makeups} showSection />
          )}
        </>
      )}
    </div>
  );
}
