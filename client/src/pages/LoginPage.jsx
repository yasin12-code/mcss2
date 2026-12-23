import { X } from 'lucide-react';
import CampusHero from '../components/CampusHero';
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch, setStoredToken } from '../api';
import PasswordInput from '../components/PasswordInput';
import Select from '../components/Select';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const [mode, setMode] = useState('login'); // 'login' | 'signup'
  const [role, setRole] = useState('student');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');

  // Sign-up fields
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [department, setDepartment] = useState('Computer Science');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [catalog, setCatalog] = useState({ sections: [], instructors: [] });
  const [catalogState, setCatalogState] = useState('loading'); // 'loading' | 'ready' | 'failed'
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const { setUser } = useAuth();
  const navigate = useNavigate();

  const loadCatalog = () => {
    setCatalogState('loading');
    apiFetch('/api/auth/catalog')
      .then((d) => {
        setCatalog({ sections: d.sections || [], instructors: d.instructors || [] });
        setCatalogState('ready');
      })
      .catch(() => setCatalogState('failed'));
  };
  useEffect(loadCatalog, []);

  const roleConfig = {
    student: { label: 'Student ID or Username' },
    cr: { label: 'CR ID or Username' },
    teacher: { label: 'Teacher ID or Username' },
    admin: { label: 'Admin ID or Username' },
  };

  const dialog = React.useRef(null);
  const pendingRequest = React.useRef(null);

  function closePortal() {
    pendingRequest.current?.abort();
    pendingRequest.current = null;
    setLoading(false);
    dialog.current.close();
    setChallenge(null);
    clearCredentials();
  }

  function handleBackdropClick(event) {
    if (event.target !== event.currentTarget) return;
    // Native dialogs also receive clicks on their own padding and scrollbar.
    const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    if (x < left || x >= right || y < top || y >= bottom) closePortal();
  }
  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState('');
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!challenge) return;
    const timer = setInterval(() => setSeconds(Math.max(0, Math.ceil((challenge.deadline - Date.now()) / 1000))), 250);
    return () => clearInterval(timer);
  }, [challenge]);

  const [formId, setFormId] = useState(0);
  function clearCredentials() {
    setFormId(n => n + 1);
    setUserId('');
    setUsername('');
    setPassword('');
    setConfirmPassword('');
    setCode('');
    setError('');
    setSuccessMsg('');
  }

  function clearForm() {
    clearCredentials();
    setName('');
    setEmail('');
    setPhone('');
    setSectionId('');
    setDepartment('Computer Science');
  }

  function openPortal(e) {
    if (dialog.current.open) return;
    const target = e.target.closest('a')?.hash?.slice(1);
    if (!['signup', 'login', ...Object.keys(roleConfig)].includes(target)) return;
    e.preventDefault();
    clearForm();
    if (catalogState === 'failed') loadCatalog();
    setMode(target === 'signup' ? 'signup' : 'login');
    setRole(roleConfig[target] ? target : 'student');
    dialog.current.showModal();
  }

  const handleLogin = async (e, resend = false) => {
    e.preventDefault();
    setError('');
    const controller = new AbortController();
    pendingRequest.current = controller;
    setLoading(true);
    try {
      const verify = challenge && !resend;
      const data = await apiFetch(verify ? '/api/auth/verify-email' : '/api/auth/login', {
        method: 'POST',
        signal: controller.signal,
        body: JSON.stringify(verify ? { challengeId: challenge.challengeId, code } : { userId, password, role }),
      });

      if (controller.signal.aborted) return;
      if (data.otpRequired) {
        setCode('');
        setSeconds(Math.ceil(data.remainingMs / 1000));
        setChallenge({ ...data, deadline: Date.now() + data.remainingMs });
        return;
      }
      if (data.mfaRequired) {
        sessionStorage.setItem('mcss_mfa_temp', data.tempToken);
        navigate('/mfa.html');
        return;
      }

      if (data.token) {
        setStoredToken(data.token);
      }
      setUser(data.user);
      navigate(data.redirectTo || '/student-dashboard.html');
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(err.message || 'Invalid credentials');
    } finally {
      if (pendingRequest.current === controller) {
        pendingRequest.current = null;
        setLoading(false);
      }
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (role === 'teacher' ? !name : !sectionId) {
      setError(role === 'teacher' ? 'Please choose or type your name' : 'Please choose your section');
      return;
    }
    const controller = new AbortController();
    pendingRequest.current = controller;
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/register', {
        method: 'POST',
        signal: controller.signal,
        body: JSON.stringify({
          name,
          userId: username,
          username,
          email,
          phone,
          password,
          role: role === 'admin' ? 'student' : role,
          sectionId: role === 'teacher' ? undefined : sectionId,
          department: role === 'teacher' ? department : undefined,
        }),
      });
      if (controller.signal.aborted) return;
      if (data.pendingApproval) {
        clearForm();
        setMode('login');
        setSuccessMsg(
          data.message ||
            'Registration request sent to Admin! You will receive an email once your login is granted.'
        );
        return;
      }
      if (data.token) {
        setStoredToken(data.token);
      }
      clearForm();
      setUser(data.user);
      navigate(data.redirectTo || '/student-dashboard.html');
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(err.message || 'Sign up failed');
    } finally {
      if (pendingRequest.current === controller) {
        pendingRequest.current = null;
        setLoading(false);
      }
    }
  };

  const cfg = roleConfig[role] || roleConfig.student;

  return (
    <>
      <main className="campus-hero" onClick={openPortal}><CampusHero /></main>
      <dialog ref={dialog} className="portal-modal" aria-label="MCSS account"
        onClick={handleBackdropClick}
        onCancel={event => { event.preventDefault(); closePortal(); }}>
        <button type="button" className="portal-close" aria-label="Close" onClick={closePortal}>
          <X size={21} strokeWidth={2.5} aria-hidden="true" />
        </button>
        <div className="portal-brand">MCSS / CAMPUS PORTAL</div>
        {challenge ? (
          <form onSubmit={handleLogin}>
            <h2 className="fw-bold">Check your email</h2>
            <p>Enter the six-digit code sent to <strong>{challenge.destination}</strong>.</p>
            <input className="mcss-input otp-input" aria-label="Email code" autoFocus required inputMode="numeric"
              autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code}
              onChange={e => setCode(e.target.value.replace(/[^0-9]/g, ''))} />
            <p className="my-3 text-center">{seconds ? 'Code expires in ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : 'Code expired. Request a new one.'}</p>
            {error && <p role="alert" className="text-danger">{error}</p>}
            <button className="mcss-btn-primary" disabled={loading || !seconds || code.length !== 6}>Verify and sign in</button>
            <div className="d-flex justify-content-between mt-3">
              <button type="button" disabled={loading} className="btn btn-link" onClick={() => { setChallenge(null); clearCredentials(); }}>Back</button>
              <button type="button" disabled={loading || seconds > 90} className="btn btn-link" onClick={e => handleLogin(e, true)}>Send new code</button>
            </div>
          </form>
        ) : (
          <fieldset disabled={loading}>
          <div className="mcss-segmented mb-3">
            <button
              type="button"
              className={mode === 'login' ? 'active' : ''}
              onClick={() => {
                clearCredentials();
                setMode('login');
                setError('');
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={mode === 'signup' ? 'active' : ''}
              onClick={() => {
                clearCredentials();
                setMode('signup');
                if (role === 'admin') setRole('student');
                setError('');
              }}
            >
              Sign Up
            </button>
          </div>

          <div className="text-secondary mb-2 small fw-semibold">
            {mode === 'login' ? 'Select portal role' : 'Register as'}
          </div>
          <div className={`mcss-segmented mb-3 ${role === 'admin' ? 'admin-mode' : ''}`}>
            {(mode === 'login' ? ['student', 'cr', 'teacher', 'admin'] : ['student', 'cr', 'teacher']).map((r) => (
              <button
                key={r}
                type="button"
                className={role === r ? 'active' : ''}
                onClick={() => {
                  clearCredentials();
                  setRole(r);
                }}
              >
                {r === 'cr' ? 'CR' : r.charAt(0).toUpperCase() + r.slice(1)}
              </button>
            ))}
          </div>

          {successMsg && (
            <div className="mcss-banner-green small fw-semibold mb-3" role="status">
              {successMsg}
            </div>
          )}

          {error && (
            <div className="alert alert-danger py-2 px-3 rounded-4 mb-3" role="alert" style={{ fontSize: '0.88rem' }}>
              {error}
            </div>
          )}

          {mode === 'login' ? (
            <form key={formId} autoComplete="off" onSubmit={handleLogin}>
              <div className="mb-3">
                <label className="form-label fw-semibold mb-1">{cfg.label}</label>
                <div className="mcss-input-wrap">
                  <i className="bi bi-person-vcard left-icon" />
                  <input
                    type="text"
                    className="mcss-input has-left mono"
                    aria-label={cfg.label} required
                    value={userId}
                    onChange={(e) => setUserId(e.target.value)}
                    autoComplete="off"
                  />
                </div>
              </div>

              <div className="mb-4">
                <label className="form-label fw-semibold mb-1">Password</label>
                <PasswordInput
                  icon="bi-lock"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className={role === 'admin' ? 'mcss-btn-primary teal' : 'mcss-btn-primary'}
              >
                {loading ? 'Sending code...' : 'Email me a code'}
              </button>
            </form>
          ) : (
            <form key={formId} autoComplete="off" onSubmit={handleSignup}>
              <div className="row g-2 mb-2">
                <div className="col-sm-6">
                  <label className="form-label fw-semibold small mb-1">Full Name</label>
                  {role === 'teacher' ? (
                    <Select
                      label="Full name"
                      placeholder="Choose your name"
                      searchable
                      allowCustom
                      value={name}
                      onChange={setName}
                      options={catalog.instructors}
                    />
                  ) : (
                    <input
                      type="text"
                      className="mcss-input"
                      aria-label="Full name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  )}
                </div>
                <div className="col-sm-6">
                  <label className="form-label fw-semibold small mb-1">Username / User ID</label>
                  <input
                    type="text"
                    className="mcss-input mono"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="row g-2 mb-2">
                <div className="col-sm-6">
                  <label className="form-label fw-semibold small mb-1">University Email</label>
                  <input
                    type="email"
                    className="mcss-input"
                    autoComplete="off"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="col-sm-6">
                  <label className="form-label fw-semibold small mb-1">WhatsApp Number</label>
                  <input
                    type="tel"
                    className="mcss-input mono"
                    autoComplete="off"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>

              {role === 'teacher' ? (
                <div className="mb-2">
                  <label className="form-label fw-semibold small mb-1">Department</label>
                  <input
                    type="text"
                    className="mcss-input"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    required
                  />
                </div>
              ) : (
                <div className="mb-2">
                  <label className="form-label fw-semibold small mb-1">Section</label>
                  <Select
                    label="Section"
                    placeholder={catalogState === 'loading' ? 'Loading sections...' : 'Choose your section'}
                    emptyText="No sections available"
                    disabled={catalogState !== 'ready'}
                    value={sectionId}
                    onChange={setSectionId}
                    options={catalog.sections.map((sec) => ({
                      value: sec.sectionId,
                      label: sec.sectionId,
                      hint: `${sec.program} · Semester ${sec.semester} · ${sec.batch}`,
                    }))}
                  />
                  {catalogState === 'failed' && (
                    <div className="small text-danger mt-1" role="alert">
                      Could not load sections.{' '}
                      <button type="button" className="btn btn-link btn-sm p-0" onClick={loadCatalog}>Try again</button>
                    </div>
                  )}
                </div>
              )}

              <div className="row g-2 mb-3">
                <div className="col-sm-6">
                  <label className="form-label fw-semibold small mb-1">Password</label>
                  <PasswordInput
                    autoComplete="new-password"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
                <div className="col-sm-6">
                  <label className="form-label fw-semibold small mb-1">Confirm Password</label>
                  <PasswordInput
                    label="Confirm password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>
              </div>

              <button type="submit" disabled={loading} className="mcss-btn-primary">
                {loading ? 'Creating Account...' : `Create ${role === 'cr' ? 'CR' : role.charAt(0).toUpperCase() + role.slice(1)} Account`}
              </button>
            </form>
          )}
          </fieldset>
        )}
      </dialog>
    </>
  );
}
