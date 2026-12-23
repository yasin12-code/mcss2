import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { Accessibility, KeyRound, LogOut, UserRound } from 'lucide-react';
import TopBar from '../components/TopBar';
import PasswordInput from '../components/PasswordInput';
import Select from '../components/Select';

export default function SettingsPage() {
  const { user, setUser, logout } = useAuth();
  const { settings, updateSetting } = useSettings();
  const navigate = useNavigate();

  // Profile & Username state
  const [name, setName] = useState(user?.name || '');
  const [username, setUsername] = useState(user?.username || user?.userId || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [defaultScheduleView, setDefaultScheduleView] = useState(user?.preferences?.defaultScheduleView || 'grid');
  const [whatsappNotifications, setWhatsappNotifications] = useState(user?.preferences?.whatsappNotifications !== false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passMsg, setPassMsg] = useState('');
  const [passErr, setPassErr] = useState('');

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    try {
      const data = await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          username,
          phone,
          preferences: {
            defaultScheduleView,
            whatsappNotifications,
          },
        }),
      });
      setUser(data.user);
      setProfileMsg(data.message || 'Profile & preferences saved');
    } catch (err) {
      setProfileErr(err.message || 'Failed to update profile');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPassMsg('');
    setPassErr('');
    if (newPassword !== confirmPassword) {
      setPassErr('New passwords do not match');
      return;
    }
    try {
      const data = await apiFetch('/api/auth/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPassMsg(data.message || 'Password updated successfully');
    } catch (err) {
      setPassErr(err.message || 'Failed to change password');
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/login.html');
  };

  const student = user?.role === 'student';
  const hasTimetable = student || user?.role === 'cr';
  return (
    <div className="mcss-shell">
      <TopBar backTo={user?.dashboardRoute || '/login.html'} titleOverride="Settings" subtitleOverride={user?.email || user?.userId} />
      <div className="settings-layout">
        <form className="mcss-card settings-panel" onSubmit={handleSaveProfile}>
          <h2><UserRound /> Your profile</h2>
          <p className="text-secondary small">{[user?.userId, user?.sectionId || user?.department].filter(Boolean).join(' / ')}</p>
          <label>Display name
            <input className="mcss-input" value={name} onChange={e => setName(e.target.value)} required />
          </label>
          <label>Username
            <input className="mcss-input" value={username} onChange={e => setUsername(e.target.value)} required />
          </label>
          {hasTimetable && <div className="field">Default timetable view
            <Select label="Default timetable view" value={defaultScheduleView} onChange={setDefaultScheduleView}
              options={[{ value: 'grid', label: 'Week' }, { value: 'day', label: 'Day' }]} />
          </div>}
          {student && <>
            <label className="setting-row">WhatsApp alerts for makeup classes
              <input type="checkbox" checked={whatsappNotifications} onChange={e => setWhatsappNotifications(e.target.checked)} />
            </label>
            <label>WhatsApp number
              <input className="mcss-input" type="tel" value={phone} onChange={e => setPhone(e.target.value)} />
            </label>
          </>}
          {profileMsg && <div role="status" className="text-success">{profileMsg}</div>}
          {profileErr && <div role="alert" className="text-danger">{profileErr}</div>}
          <button className="mcss-btn-primary">Save changes</button>
        </form>
        <div className="settings-side">
          <section className="mcss-card settings-panel">
            <h2><Accessibility /> Accessibility</h2>
            <div className="setting-row field">Text size
              <Select className="setting-select" label="Text size" value={settings.textSize} onChange={v => updateSetting('textSize', v)}
                options={[{ value: 'small', label: 'Small' }, { value: 'default', label: 'Default' }, { value: 'large', label: 'Large' }]} />
            </div>
            {['highContrast', 'reduceMotion'].map(key => (
              <label key={key} className="setting-row">{key === 'highContrast' ? 'High contrast' : 'Reduce motion'}
                <input type="checkbox" checked={settings[key]} onChange={e => updateSetting(key, e.target.checked)} />
              </label>
            ))}
          </section>
          <details className="mcss-card settings-panel">
            <summary><KeyRound size={20} /> Change password</summary>
            <form onSubmit={handleChangePassword} className="settings-panel">
              <div className="field">Current password<PasswordInput label="Current password" autoComplete="current-password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} required /></div>
              <div className="field">New password<PasswordInput label="New password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} required /></div>
              <div className="field">Confirm password<PasswordInput label="Confirm password" autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required /></div>
              {passMsg && <div role="status" className="text-success">{passMsg}</div>}
              {passErr && <div role="alert" className="text-danger">{passErr}</div>}
              <button className="mcss-btn-soft">Update password</button>
            </form>
          </details>
          <button className="mcss-btn-danger-soft" onClick={handleSignOut}><LogOut size={17} /> Sign out</button>
        </div>
      </div>
    </div>
  );
}
