import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch, setStoredToken } from '../api';
import { useAuth } from '../context/AuthContext';
import TopBar from '../components/TopBar';

export default function MfaPage() {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { setUser } = useAuth();
  const navigate = useNavigate();

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const tempToken = sessionStorage.getItem('mcss_mfa_temp');
      const data = await apiFetch('/api/auth/mfa/verify', {
        method: 'POST',
        body: JSON.stringify({ code, tempToken }),
      });
      sessionStorage.removeItem('mcss_mfa_temp');
      if (data.token) setStoredToken(data.token);
      setUser(data.user);
      navigate(data.redirectTo || '/admin-dashboard.html');
    } catch (err) {
      setError(err.message || 'Invalid MFA code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mcss-shell">
      <div className="mcss-orb" />
      <TopBar backTo="/login.html" titleOverride="Two-Factor Verification" subtitleOverride="Admin MFA Required" />

      <div className="mcss-card mt-3">
        <div className="fw-bold mb-2">Enter 6-digit Authenticator Code</div>
        <p className="text-secondary small mb-3">
          Enter the TOTP code from your authenticator app or one of your backup codes.
        </p>

        {error && <div className="alert alert-danger py-2 px-3 rounded-4">{error}</div>}

        <form onSubmit={handleVerify}>
          <input
            type="text"
            className="mcss-input mono text-center mb-3"
            style={{ fontSize: '1.25rem', letterSpacing: '0.2em' }}
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
          <button type="submit" className="mcss-btn-primary" disabled={loading}>
            {loading ? 'Verifying...' : 'Verify & Continue'}
          </button>
        </form>
      </div>
    </div>
  );
}
