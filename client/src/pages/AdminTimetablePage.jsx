import PageHeading from '../components/PageHeading';
import React, { useEffect, useState } from 'react';
import { apiFetch, formatTime12h } from '../api';
import TopBar from '../components/TopBar';

export default function AdminTimetablePage() {
  const [blocks, setBlocks] = useState([]);
  const [sections, setSections] = useState([]);
  const [courses, setCourses] = useState([]);
  const [sectionFilter, setSectionFilter] = useState('');
  const [viewTab, setViewTab] = useState('entries');
  const [search, setSearch] = useState('');
  const [roomId, setRoomId] = useState('C-204');
  const [courseCode, setCourseCode] = useState('CS-301');
  const [sectionId, setSectionId] = useState('SEC-B');
  const [dayOfWeek, setDayOfWeek] = useState('Thursday');
  const [startTime, setStartTime] = useState('11:30');
  const [endTime, setEndTime] = useState('13:00');
  const [editing, setEditing] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Bulk upload modal state
  const [showBulk, setShowBulk] = useState(false);
  const [bulkFile, setBulkFile] = useState(null);
  const [bulkReport, setBulkReport] = useState(null);

  const loadTimetable = (q = search, sec = sectionFilter) => {
    const params = new URLSearchParams();
    if (q) params.set('search', q);
    if (sec) params.set('sectionId', sec);
    const qs = params.toString() ? `?${params.toString()}` : '';
    apiFetch(`/api/admin/timetable${qs}`)
      .then((d) => setBlocks(d.blocks || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadTimetable('', '');
    apiFetch('/api/admin/sections')
      .then((d) => setSections(d.sections || []))
      .catch(() => {});
    apiFetch('/api/admin/courses')
      .then((d) => setCourses(d.courses || []))
      .catch(() => {});
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    try {
      const data = await apiFetch('/api/admin/timetable', {
        method: 'POST',
        body: JSON.stringify({
          roomId,
          courseCode,
          sectionId,
          dayOfWeek,
          startTime,
          endTime,
        }),
      });
      setStatusMsg(data.message || 'Changes Successful');
      setEditing(null);
      loadTimetable();
    } catch (err) {
      setErrorMsg(err.message || 'Update failed. Contact support.');
    }
  };

  const handleDelete = async (blk) => {
    if (!window.confirm(`Delete ${blk.courseCode} (${blk.sectionId}) in ${blk.roomId}?`)) return;
    try {
      const qs = new URLSearchParams({
        sectionId: blk.sectionId,
        dayOfWeek: blk.dayOfWeek,
        roomId: blk.roomId,
        startTime: blk.startTime,
      }).toString();
      await apiFetch(`/api/admin/timetable/block?${qs}`, { method: 'DELETE' });
      setStatusMsg('Changes Successful');
      loadTimetable();
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleBulkPreview = async (confirm = false) => {
    if (!bulkFile) return;
    setErrorMsg('');
    const fd = new FormData();
    fd.append('file', bulkFile);
    fd.append('confirm', String(confirm));
    try {
      const res = await apiFetch('/api/admin/timetable/bulk', {
        method: 'POST',
        body: fd,
      });
      setBulkReport(res);
      if (confirm) {
        loadTimetable();
        setStatusMsg(res.message || 'Changes Successful');
      }
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  return (
    <div className="mcss-shell">
      <div className="mcss-orb" />
      <TopBar />

      <PageHeading title="Edit timetable" subtitle="Update individual classes or import a CSV file.">
        <button
          type="button"
          className="mcss-btn-soft py-2 px-3"
          style={{ color: 'var(--mcss-teal)', fontSize: '0.88rem' }}
          onClick={() => {
            setBulkReport(null);
            setShowBulk(true);
          }}
        >
          <i className="bi bi-file-earmark-arrow-up" /> Bulk CSV
        </button>
      </PageHeading>

      <div className="row g-2 mb-3">
        <div className="col-md-7">
          <div className="mcss-input-wrap">
            <i className="bi bi-search left-icon" />
            <input
              type="text"
              className="mcss-input has-left"
              style={{ background: 'var(--mcss-surface)' }}
              placeholder="Search Room, Course, Instructor, or Section..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                loadTimetable(e.target.value, sectionFilter);
              }}
            />
          </div>
        </div>
        <div className="col-md-5">
          <select
            className="mcss-input"
            style={{ background: 'var(--mcss-surface)' }}
            value={sectionFilter}
            onChange={(e) => {
              setSectionFilter(e.target.value);
              loadTimetable(search, e.target.value);
            }}
          >
            <option value="">All Sections ({sections.length})</option>
            {sections.map((s) => (
              <option key={s.sectionId} value={s.sectionId}>
                {s.sectionId} — {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {statusMsg && <div className="mcss-banner-green small fw-semibold">{statusMsg}</div>}
      {errorMsg && <div className="alert alert-danger rounded-4 small">{errorMsg}</div>}

      <div className="mcss-card">
        <div className="fw-bold mb-3" style={{ fontSize: '1.1rem' }}>
          {editing ? 'Edit Schedule Entry' : 'Schedule Entry'}
        </div>
        <form onSubmit={handleSave}>
          <div className="row g-2 mb-2">
            <div className="col-6">
              <label className="form-label small fw-semibold">Room ID</label>
              <input
                type="text"
                className="mcss-input mono"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
              />
            </div>
            <div className="col-6">
              <label className="form-label small fw-semibold">Course Code</label>
              <input
                type="text"
                className="mcss-input mono"
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
              />
            </div>
          </div>

          <div className="row g-2 mb-2">
            <div className="col-6">
              <label className="form-label small fw-semibold">Section ID</label>
              <input
                type="text"
                className="mcss-input mono"
                value={sectionId}
                onChange={(e) => setSectionId(e.target.value)}
              />
            </div>
            <div className="col-6">
              <label className="form-label small fw-semibold">Day</label>
              <select
                className="mcss-input"
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(e.target.value)}
              >
                {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="row g-2 mb-3">
            <div className="col-6">
              <label className="form-label small fw-semibold">Start (24h)</label>
              <input
                type="text"
                className="mcss-input mono"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
            <div className="col-6">
              <label className="form-label small fw-semibold">End (24h)</label>
              <input
                type="text"
                className="mcss-input mono"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          </div>

          <button type="submit" className="mcss-btn-primary">
            Validate & Save Changes
          </button>
        </form>
      </div>

      <div className="d-flex justify-content-between align-items-center mb-3">
        <div className="mcss-segmented" style={{ maxWidth: 420 }}>
          <button
            type="button"
            className={viewTab === 'entries' ? 'active' : ''}
            onClick={() => setViewTab('entries')}
          >
            Active Entries ({blocks.length})
          </button>
          <button
            type="button"
            className={viewTab === 'courses' ? 'active' : ''}
            onClick={() => setViewTab('courses')}
          >
            Courses & Instructors ({courses.length})
          </button>
        </div>
      </div>

      {viewTab === 'courses' ? (
        courses.filter((c) => {
          if (!search) return true;
          const q = search.toLowerCase();
          return (
            c.courseCode.toLowerCase().includes(q) ||
            c.title.toLowerCase().includes(q) ||
            c.instructorName.toLowerCase().includes(q)
          );
        }).length === 0 ? (
          <div className="mcss-card text-secondary">No courses or instructors found.</div>
        ) : (
          courses
            .filter((c) => {
              if (!search) return true;
              const q = search.toLowerCase();
              return (
                c.courseCode.toLowerCase().includes(q) ||
                c.title.toLowerCase().includes(q) ||
                c.instructorName.toLowerCase().includes(q)
              );
            })
            .map((c) => (
              <div key={c.courseCode} className="mcss-card d-flex justify-content-between align-items-center py-3">
                <div>
                  <div className="mono fw-semibold" style={{ color: 'var(--mcss-teal)', fontSize: '0.84rem' }}>
                    {c.courseCode}
                  </div>
                  <div className="fw-semibold mt-1">{c.title}</div>
                  <div className="small text-secondary mt-1">
                    <i className="bi bi-person-badge me-1" />
                    {c.instructorName} · {c.instructorEmail}
                  </div>
                </div>
              </div>
            ))
        )
      ) : blocks.length === 0 ? (
        <div className="mcss-card text-secondary">No timetable entries found.</div>
      ) : (
        blocks.map((blk, i) => (
          <div key={i} className="mcss-card d-flex justify-content-between align-items-center py-3">
            <div>
              <div className="mono fw-semibold" style={{ color: 'var(--mcss-teal)', fontSize: '0.84rem' }}>
                {blk.roomId} · {blk.dayOfWeek} · {formatTime12h(blk.startTime)} – {formatTime12h(blk.endTime)}
              </div>
              <div className="fw-semibold mt-1">
                {blk.courseCode} ({blk.sectionId}) · {blk.instructor}
              </div>
            </div>
            <div className="d-flex gap-2">
              <button
                type="button"
                className="btn btn-sm btn-light rounded-circle"
                onClick={() => {
                  setRoomId(blk.roomId);
                  setCourseCode(blk.courseCode);
                  setSectionId(blk.sectionId);
                  setDayOfWeek(blk.dayOfWeek);
                  setStartTime(blk.startTime);
                  setEndTime(blk.endTime);
                  setEditing(blk);
                }}
                aria-label="Edit entry"
              >
                <i className="bi bi-pencil" />
              </button>
              <button
                type="button"
                className="btn btn-sm btn-light text-danger rounded-circle"
                onClick={() => handleDelete(blk)}
                aria-label="Delete entry"
              >
                <i className="bi bi-trash" />
              </button>
            </div>
          </div>
        ))
      )}

      {showBulk && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ background: 'rgba(15,23,42,0.45)', zIndex: 100 }}
          onClick={() => setShowBulk(false)}
        >
          <div className="mcss-card w-100" style={{ maxWidth: '460px' }} onClick={(e) => e.stopPropagation()}>
            <h5 className="fw-bold mb-2">Bulk CSV / Excel Upload</h5>
            <p className="small text-secondary mb-3">
              Columns: <code>roomId, dayOfWeek, startTime, endTime, courseCode, sectionId</code>
            </p>
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              className="form-control mb-3"
              onChange={(e) => setBulkFile(e.target.files?.[0] || null)}
            />
            {bulkReport && (
              <div className="p-3 rounded-4 mb-3" style={{ background: 'var(--mcss-surface-soft)', fontSize: '0.86rem' }}>
                <div>
                  Total: <strong>{bulkReport.totalRows}</strong> | Valid:{' '}
                  <strong className="text-success">{bulkReport.succeededCount}</strong> | Failed:{' '}
                  <strong className="text-danger">{bulkReport.failedCount}</strong>
                </div>
                {bulkReport.errors?.length > 0 && (
                  <ul className="mt-2 mb-0 ps-3 text-danger">
                    {bulkReport.errors.slice(0, 5).map((er, idx) => (
                      <li key={idx}>
                        Row {er.row}: {er.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <div className="d-flex gap-2">
              <button
                type="button"
                className="mcss-btn-soft flex-fill"
                onClick={() => handleBulkPreview(false)}
              >
                Validate
              </button>
              <button
                type="button"
                className="mcss-btn-primary flex-fill"
                disabled={!bulkReport || bulkReport.succeededCount === 0}
                onClick={() => handleBulkPreview(true)}
              >
                Confirm Import
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
