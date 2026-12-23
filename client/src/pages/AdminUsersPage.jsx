import React, { useState } from 'react';
import { apiFetch, formatTime12h } from '../api';
import TopBar from '../components/TopBar';
import PasswordInput from '../components/PasswordInput';
import Select from '../components/Select';
import { useAuth } from '../context/AuthContext';
import useLiveData from '../lib/useLiveData';

export default function AdminUsersPage() {
  const { user: me } = useAuth();
  const { data, error: loadError } = useLiveData(() =>
    Promise.all(['admin/users', 'admin/signups/pending', 'mail/logs', 'admin/sections'].map((p) => apiFetch(`/api/${p}`)))
  );
  const [users = [], pendingSignups = [], emailLogs = [], sections = []] = data
    ? [data[0].users, data[1].users, data[2].logs, data[3].sections]
    : [];
  const [userSearch, setUserSearch] = useState('');
  const shownUsers = users.filter((u) =>
    `${u.name} ${u.userId} ${u.role} ${u.sectionId || ''}`.toLowerCase().includes(userSearch.trim().toLowerCase())
  );
  const [userId, setUserId] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('student');
  const [sectionId, setSectionId] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Student timetable lookup (TC-C8)
  const [lookupId, setLookupId] = useState('');
  const [studentTt, setStudentTt] = useState(null);

  // Admin MFA setup
  const [mfaData, setMfaData] = useState(null);
  const [mfaCode, setMfaCode] = useState('');

  const handleApproveSignup = async (uid) => {
    setErr('');
    try {
      const res = await apiFetch(`/api/admin/signups/${uid}/approve`, { method: 'POST' });
      setMsg(res.message || `Approved ${uid} and queued automatic email.`);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const handleRejectSignup = async (uid) => {
    setErr('');
    try {
      const res = await apiFetch(`/api/admin/signups/${uid}/reject`, { method: 'POST' });
      setMsg(res.message || `Rejected ${uid}.`);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    if (!sectionId) {
      setErr('Please choose a section for the new account');
      return;
    }
    try {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({ userId, name, email, password, role, sectionId }),
      });
      setMsg(`User ${userId} created.`);
      setUserId('');
      setName('');
      setEmail('');
      setPassword('');
      setSectionId('');
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const updateUser = async (request, done) => {
    setMsg('');
    setErr('');
    try {
      await request();
      setMsg(done);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const handleToggleActive = (u) =>
    updateUser(
      () => apiFetch(`/api/admin/users/${u.userId}/status`, { method: 'PATCH', body: JSON.stringify({ active: !u.active }) }),
      `${u.name} is now ${u.active ? 'disabled' : 'enabled'}.`
    );

  const handlePromoteCr = (u) =>
    updateUser(
      () => apiFetch(`/api/admin/users/${u.userId}/assign-cr`, { method: 'POST', body: JSON.stringify({ sectionId: u.sectionId }) }),
      `${u.name} is now the CR for ${u.sectionId}.`
    );

  const handleLookupTimetable = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const data = await apiFetch(`/api/admin/students/${lookupId}/timetable`);
      setStudentTt(data);
    } catch (e2) {
      setErr(e2.message);
      setStudentTt(null);
    }
  };

  const handleSetupMfa = async () => {
    setErr('');
    try {
      setMfaData(await apiFetch('/api/auth/mfa/setup', { method: 'POST' }));
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const handleVerifyMfa = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/mfa/verify', {
        method: 'POST',
        body: JSON.stringify({ code: mfaCode }),
      });
      setMsg('Admin MFA enabled and verified.');
      setMfaData(null);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  return (
    <div className="mcss-shell">
      <div className="mcss-orb" />
      <TopBar backTo="/admin-dashboard.html" titleOverride="Users & Schedules" subtitleOverride="Manage users, CRs & MFA" />

      {msg && <div className="mcss-banner-green small fw-semibold">{msg}</div>}
      {(err || loadError) && <div className="mcss-banner-red small" role="alert">{err || loadError.message}</div>}

      {/* Pending Signup Requests (Student / CR / Teacher) */}
      <div className="mcss-card">
        <div className="d-flex justify-content-between align-items-center mb-2">
          <div className="fw-bold" style={{ fontSize: '1.08rem' }}>
            <i className="bi bi-person-check me-2" />
            Pending Signup Approvals ({pendingSignups.length})
          </div>
          <span className="small text-secondary">Approving grants login & sends automatic email</span>
        </div>
        {pendingSignups.length === 0 ? (
          <div className="text-secondary small">No pending signup requests right now.</div>
        ) : (
          pendingSignups.map((u) => (
            <div key={u.userId} className="d-flex flex-wrap justify-content-between align-items-center gap-2 py-2 border-bottom">
              <div>
                <div className="fw-semibold">
                  {u.name} <span className="mono small text-secondary">({u.userId})</span>
                </div>
                <div className="small text-secondary">
                  Role: <strong>{u.role.toUpperCase()}</strong>
                  {u.sectionId ? ` · Section ${u.sectionId}` : u.department ? ` · ${u.department}` : ''} · {u.email}
                </div>
              </div>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className="btn btn-sm btn-success rounded-pill px-3"
                  onClick={() => handleApproveSignup(u.userId)}
                >
                  <i className="bi bi-check-lg me-1" /> Approve & Email
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger rounded-pill px-3"
                  onClick={() => handleRejectSignup(u.userId)}
                >
                  Reject
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Automatic Email API Log */}
      <div className="mcss-card">
        <div className="fw-bold mb-2" style={{ fontSize: '1.05rem' }}>
          <i className="bi bi-envelope-check me-2" />
          Recent emails ({emailLogs.length})
        </div>
        {emailLogs.length === 0 ? (
          <div className="text-secondary small">No automatic emails dispatched yet.</div>
        ) : (
          <div style={{ maxHeight: '180px', overflowY: 'auto' }}>
            {emailLogs.slice(0, 10).map((log) => (
              <div key={log._id} className="d-flex justify-content-between align-items-center py-1 border-bottom small">
                <div>
                  <span className="fw-semibold">{log.to}</span> — {log.subject}
                </div>
                <span className={`mcss-pill ${log.status === 'failed' ? 'mcss-pill-red' : 'mcss-pill-green'}`}>
                  {log.status} ({log.latencyMs}ms)
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mcss-card">
        <div className="fw-bold mb-2">View Student Timetable</div>
        <form onSubmit={handleLookupTimetable} className="d-flex gap-2 mb-2">
          <input
            type="text"
            className="mcss-input mono"
            placeholder="Student ID"
            aria-label="Student ID"
            required
            value={lookupId}
            onChange={(e) => setLookupId(e.target.value)}
          />
          <button type="submit" className="mcss-btn-primary w-auto px-4">
            View
          </button>
        </form>
        {studentTt && (
          <div className="mt-2 pt-2 border-top small">
            <div className="fw-bold mb-1">
              {studentTt.student?.name} ({studentTt.sectionId})
            </div>
            {(studentTt.blocks || []).map((b, i) => (
              <div key={i} className="mono text-secondary">
                {b.dayOfWeek}: {b.courseCode} · {formatTime12h(b.startTime)} · Room {b.roomId}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mcss-card">
        <div className="d-flex justify-content-between align-items-center">
          <div>
            <div className="fw-bold">Admin MFA (TOTP)</div>
            <div className="small text-secondary">Enroll authenticator app for Admin login</div>
          </div>
          <button type="button" className="mcss-btn-soft py-1 px-3" onClick={handleSetupMfa}>
            Setup MFA
          </button>
        </div>
        {mfaData && (
          <div className="mt-3 pt-3 border-top">
            <img src={mfaData.qrCodeDataUrl} alt="MFA QR Code" className="d-block mx-auto mb-2" style={{ width: '160px' }} />
            <div className="mono small text-center mb-2">Secret: {mfaData.secret}</div>
            <form onSubmit={handleVerifyMfa} className="d-flex gap-2">
              <input
                type="text"
                className="mcss-input mono"
                placeholder="Enter 6-digit code"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
              />
              <button type="submit" className="mcss-btn-primary w-auto px-3">
                Enable
              </button>
            </form>
          </div>
        )}
      </div>

      <div className="mcss-card">
        <div className="fw-bold mb-2">Create User</div>
        <form onSubmit={handleCreateUser}>
          <div className="row g-2 mb-2">
            <div className="col-6">
              <input className="mcss-input mono" placeholder="User ID" value={userId} onChange={(e) => setUserId(e.target.value)} required />
            </div>
            <div className="col-6">
              <input className="mcss-input" placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
          </div>
          <div className="row g-2 mb-2">
            <div className="col-6">
              <input className="mcss-input" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="col-6">
              <PasswordInput placeholder="Password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
          </div>
          <div className="row g-2 mb-3">
            <div className="col-6">
              <Select label="Role" value={role} onChange={setRole}
                options={[{ value: 'student', label: 'Student' }, { value: 'cr', label: 'CR' }]} />
            </div>
            <div className="col-6">
              <Select label="Section" placeholder="Choose a section" value={sectionId} onChange={setSectionId}
                options={sections.map((x) => ({ value: x.sectionId, label: x.sectionId, hint: x.program }))} />
            </div>
          </div>
          <button type="submit" className="mcss-btn-primary">
            Create Account
          </button>
        </form>
      </div>

      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h2 className="section-title m-0">All accounts ({users.length})</h2>
        <input className="mcss-input" style={{ maxWidth: 300 }} placeholder="Search name, ID, role or section"
          aria-label="Search accounts" value={userSearch} onChange={(e) => setUserSearch(e.target.value)} />
      </div>
      {shownUsers.length === 0 && <div className="mcss-card text-secondary">No accounts found.</div>}
      {shownUsers.map((u) => (
        <div key={u.userId} className="mcss-card py-3 d-flex justify-content-between align-items-center">
          <div>
            <div className="fw-bold">
              {u.name} <span className="mono small text-secondary">({u.userId})</span>
            </div>
            <div className="small text-secondary">
              {u.role.toUpperCase()} {u.sectionId ? `· ${u.sectionId}` : ''} · {u.approvalStatus === 'Pending' ? 'Waiting for approval' : u.approvalStatus === 'Rejected' ? 'Rejected' : u.active ? 'Active' : 'Disabled'}
            </div>
          </div>
          <div className="d-flex gap-2">
            {u.role === 'student' && u.active && (
              <button type="button" className="btn btn-sm btn-outline-primary rounded-pill" onClick={() => handlePromoteCr(u)}>
                Make CR
              </button>
            )}
            {u.userId !== me?.userId && (!u.approvalStatus || u.approvalStatus === 'Approved') && (
              <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill" onClick={() => handleToggleActive(u)}>
                {u.active ? 'Disable' : 'Enable'}
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
