import PageHeading from '../components/PageHeading';
import React, { useRef, useState } from 'react';
import { apiFetch, formatTime12h } from '../api';
import TopBar from '../components/TopBar';
import Modal from '../components/Modal';
import Select from '../components/Select';
import { TIME_OPTIONS, endOptions, shiftEnd } from '../lib/schedule';
import useLiveData from '../lib/useLiveData';

const timeOption = (t) => ({ value: t, label: formatTime12h(t) });

export default function AdminTimetablePage() {
  const [sectionFilter, setSectionFilter] = useState('');
  const [viewTab, setViewTab] = useState('entries');
  const [search, setSearch] = useState('');
  const [roomId, setRoomId] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState('Monday');
  const [startTime, setStartTime] = useState('11:30');
  const [endTime, setEndTime] = useState('13:00');
  const [editing, setEditing] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Bulk upload modal state
  const [showBulk, setShowBulk] = useState(false);
  const [bulkFile, setBulkFile] = useState(null);
  const [bulkReport, setBulkReport] = useState(null);

  const { data: timetable, error: loadError } = useLiveData(
    () => apiFetch(`/api/admin/timetable?${new URLSearchParams({ search, sectionId: sectionFilter })}`),
    [search, sectionFilter]
  );
  const { data: catalog } = useLiveData(() =>
    Promise.all(['sections', 'courses', 'rooms'].map((name) => apiFetch(`/api/admin/${name}`).then((d) => d[name])))
  );
  const blocks = timetable?.blocks || [];
  const [sections = [], courses = [], rooms = []] = catalog || [];
  const formCard = useRef(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const startEdit = (blk) => {
    setRoomId(blk.roomId);
    setCourseCode(blk.courseCode);
    setSectionId(blk.sectionId);
    setDayOfWeek(blk.dayOfWeek);
    setStartTime(blk.startTime);
    setEndTime(blk.endTime);
    setEditing(blk);
    setStatusMsg('');
    setErrorMsg('');
    formCard.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    try {
      const data = await apiFetch(editing ? '/api/admin/timetable/block' : '/api/admin/timetable', {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify({
          original: editing || undefined,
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
    } catch (err) {
      setErrorMsg(err.message || 'Update failed. Contact support.');
    }
  };

  const handleDelete = async (blk) => {
    setErrorMsg('');
    try {
      const qs = new URLSearchParams({
        sectionId: blk.sectionId,
        dayOfWeek: blk.dayOfWeek,
        roomId: blk.roomId,
        courseCode: blk.courseCode,
        startTime: blk.startTime,
        endTime: blk.endTime,
      }).toString();
      await apiFetch(`/api/admin/timetable/block?${qs}`, { method: 'DELETE' });
      setStatusMsg('Class deleted');
      if (editing === blk) setEditing(null);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setDeleteTarget(null);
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
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <div className="col-md-5">
          <Select
            label="Filter by section"
            value={sectionFilter}
            onChange={setSectionFilter}
            options={[
              { value: '', label: `All sections (${sections.length})` },
              ...sections.map((x) => ({ value: x.sectionId, label: x.sectionId, hint: x.program })),
            ]}
          />
        </div>
      </div>

      {statusMsg && <div className="mcss-banner-green small fw-semibold">{statusMsg}</div>}
      {(errorMsg || loadError) && <div className="mcss-banner-red small" role="alert">{errorMsg || loadError.message}</div>}

      <div className="mcss-card" ref={formCard}>
        <div className="fw-bold mb-3" style={{ fontSize: '1.1rem' }}>
          {editing ? `Edit ${editing.courseCode} for ${editing.sectionId}` : 'Add a class'}
        </div>
        <form onSubmit={handleSave}>
          <div className="row g-2 mb-2">
            <div className="col-6">
              <label className="form-label small fw-semibold">Room</label>
              <Select label="Room" placeholder="Choose a room" value={roomId} onChange={setRoomId}
                options={rooms.map((r) => ({ value: r.roomId, label: r.name, hint: `${r.capacity} seats` }))} />
            </div>
            <div className="col-6">
              <label className="form-label small fw-semibold">Course</label>
              <Select label="Course" placeholder="Choose a course" value={courseCode} onChange={setCourseCode}
                options={courses.map((c) => ({ value: c.courseCode, label: c.title, hint: c.courseCode }))} />
            </div>
          </div>

          <div className="row g-2 mb-2">
            <div className="col-6">
              <label className="form-label small fw-semibold">Section</label>
              <Select label="Section" placeholder="Choose a section" value={sectionId} onChange={setSectionId}
                options={sections.map((x) => ({ value: x.sectionId, label: x.sectionId, hint: x.program }))} />
            </div>
            <div className="col-6">
              <label className="form-label small fw-semibold">Day</label>
              <Select label="Day" value={dayOfWeek} onChange={setDayOfWeek}
                options={['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']} />
            </div>
          </div>

          <div className="row g-2 mb-3">
            <div className="col-6">
              <label className="form-label small fw-semibold">Start</label>
              <Select label="Start time" searchable={false} value={startTime}
                onChange={(t) => { setStartTime(t); setEndTime(shiftEnd(startTime, endTime, t)); }}
                options={TIME_OPTIONS.slice(0, -1).map(timeOption)} />
            </div>
            <div className="col-6">
              <label className="form-label small fw-semibold">End</label>
              <Select label="End time" searchable={false} value={endTime} onChange={setEndTime}
                options={endOptions(startTime).map(timeOption)} />
            </div>
          </div>

          <div className="d-flex gap-2">
            {editing && (
              <button type="button" className="mcss-btn-soft" onClick={() => setEditing(null)}>Stop editing</button>
            )}
            <button type="submit" className="mcss-btn-primary" disabled={!roomId || !courseCode || !sectionId}>
              {editing ? 'Save changes' : 'Add class'}
            </button>
          </div>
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
        blocks.map((blk) => (
          <div key={[blk.sectionId, blk.dayOfWeek, blk.roomId, blk.startTime].join()} className="mcss-card d-flex justify-content-between align-items-center py-3">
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
                onClick={() => startEdit(blk)}
                aria-label="Edit entry"
              >
                <i className="bi bi-pencil" />
              </button>
              <button
                type="button"
                className="btn btn-sm btn-light text-danger rounded-circle"
                onClick={() => setDeleteTarget(blk)}
                aria-label="Delete entry"
              >
                <i className="bi bi-trash" />
              </button>
            </div>
          </div>
        ))
      )}

      <Modal open={showBulk} onClose={() => setShowBulk(false)} title="Import timetable">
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
      </Modal>

      <Modal open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title="Delete this class?">
        <p className="text-secondary">
          {deleteTarget?.courseCode} for {deleteTarget?.sectionId}, {deleteTarget?.dayOfWeek}{' '}
          {formatTime12h(deleteTarget?.startTime)} in Room {deleteTarget?.roomId}. This removes it from the weekly timetable.
        </p>
        <div className="d-flex gap-2">
          <button type="button" className="mcss-btn-soft flex-fill" onClick={() => setDeleteTarget(null)}>Keep class</button>
          <button type="button" className="mcss-btn-danger flex-fill" onClick={() => handleDelete(deleteTarget)}>Delete class</button>
        </div>
      </Modal>
    </div>
  );
}
