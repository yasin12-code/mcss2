import CountUp from '../components/CountUp';
import PageHeading from '../components/PageHeading';
import BookingCard from '../components/BookingCard';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, formatShortDate, formatTime12h } from '../api';
import { useAuth } from '../context/AuthContext';
import TopBar from '../components/TopBar';
import ExcelTimetableGrid from '../components/ExcelTimetableGrid';
import CancelledList from '../components/CancelledList';
import Select from '../components/Select';
import { TIME_OPTIONS, endOptions, hasEnded, localDate, shiftEnd } from '../lib/schedule';
import useLiveData from '../lib/useLiveData';

const timeOption = (t) => ({ value: t, label: formatTime12h(t) });

export default function TeacherDashboardPage() {
  const { user } = useAuth();
  const { data: loaded, error, loading } = useLiveData(() => apiFetch('/api/schedules/teacher/me'));
  const data = loaded || { blocks: [], makeups: [], cancelled: [], courses: [], allCourses: [], sections: [], requests: [] };
  const makeups = data.makeups.filter((m) => !hasEnded(m));

  const tomorrow = localDate(1);
  const [courseCode, setCourseCode] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [preferredDate, setPreferredDate] = useState(tomorrow);
  const [startTime, setStartTime] = useState('11:30');
  const [endTime, setEndTime] = useState('13:00');
  const [notes, setNotes] = useState('');
  const [reqMsg, setReqMsg] = useState('');
  const [reqErr, setReqErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const courseOptions = data.courses.length ? data.courses : data.allCourses;
  useEffect(() => {
    if (!loaded) return;
    setCourseCode((current) => current || courseOptions[0]?.courseCode || '');
    setSectionId((current) => current || data.blocks[0]?.sectionId || data.sections[0]?.sectionId || '');
  }, [loaded]);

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
    } catch (err) {
      setReqErr(err.message || 'Failed to send request');
    } finally {
      setSubmitting(false);
    }
  };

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
      ) : error && !loaded ? (
        <div className="mcss-card text-danger">{error.message}</div>
      ) : (
        <>
          <div className="row g-3 mb-4 metric-row">
            <div className="col-md-4">
              <div className="mcss-card mb-0">
                <div className="small text-secondary">Weekly Sessions</div>
                <div className="fw-bold fs-3"><CountUp value={data.blocks.length} /></div>
              </div>
            </div>
            <div className="col-md-4">
              <div className="mcss-card mb-0">
                <div className="small text-secondary">Courses Assigned</div>
                <div className="fw-bold fs-3"><CountUp value={data.courses.length} /></div>
              </div>
            </div>
            <div className="col-md-4">
              <div className="mcss-card mb-0">
                <div className="small text-secondary">Upcoming Makeups</div>
                <div className="fw-bold fs-3" style={{ color: 'var(--mcss-green)' }}><CountUp value={makeups.length} /></div>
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
                      <Select label="Course" placeholder="Choose a course" value={courseCode} onChange={setCourseCode}
              options={courseOptions.map((c) => ({ value: c.courseCode, label: c.title, hint: c.courseCode }))} />
                    </div>
                    <div className="col-sm-6">
                      <label className="form-label small fw-semibold mb-1">Section</label>
                      <Select label="Section" placeholder="Choose a section" value={sectionId} onChange={setSectionId}
                        options={data.sections.map((x) => ({ value: x.sectionId, label: x.sectionId, hint: x.program }))} />
                    </div>
                  </div>

                  <div className="row g-2 mb-2">
                    <div className="col-sm-4">
                      <label className="form-label small fw-semibold mb-1">Preferred Date</label>
                      <input
                        type="date"
                        min={localDate()}
                        className="mcss-input mono"
                        value={preferredDate}
                        onChange={(e) => setPreferredDate(e.target.value)}
                        required
                      />
                    </div>
                    <div className="col-sm-4">
                      <label className="form-label small fw-semibold mb-1">Start</label>
                      <Select label="Start time" searchable={false} value={startTime}
                onChange={(t) => { setStartTime(t); setEndTime(shiftEnd(startTime, endTime, t)); }}
                options={TIME_OPTIONS.slice(0, -1).map(timeOption)} />
                    </div>
                    <div className="col-sm-4">
                      <label className="form-label small fw-semibold mb-1">End</label>
                      <Select label="End time" searchable={false} value={endTime} onChange={setEndTime}
                options={endOptions(startTime).map(timeOption)} />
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
                        <span className={`mcss-pill mcss-pill-${{ Booked: 'green', Cancelled: 'red' }[r.status] || 'amber'}`}>
                          {{ Booked: `Booked (#${r.bookingId})`, Cancelled: 'Cancelled' }[r.status] || 'Waiting for CR'}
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
            <ExcelTimetableGrid blocks={data.blocks} makeups={makeups} showSection />
          )}
          <CancelledList bookings={data.cancelled} showSection />
        </>
      )}
    </div>
  );
}
