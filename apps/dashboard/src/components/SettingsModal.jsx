import React, { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../authContext.jsx';
import { useTheme } from '../themeContext.jsx';

const DASHBOARD_SETTINGS_KEY = 'jackfurniture-dashboard-defaults';
export const TAB_OPTIONS = [
  { value: 'overview', label: 'Overview' },
  { value: 'incoming', label: 'Incoming Failures' },
  { value: 'ledger', label: 'Learning Ledger' },
  { value: 'analytics', label: 'Analytics' },
];

export function getDashboardDefaults() {
  try {
    return JSON.parse(localStorage.getItem(DASHBOARD_SETTINGS_KEY) || '{}');
  } catch {
    return {};
  }
}

export default function SettingsModal({ onClose }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const defaults = getDashboardDefaults();
  const [defaultTab, setDefaultTab] = useState(defaults.defaultTab || 'overview');
  const [defaultTheme, setDefaultTheme] = useState(defaults.defaultTheme || theme);
  const [savedDashboard, setSavedDashboard] = useState(false);

  async function handleChangePassword(e) {
    e.preventDefault();
    setPwError(''); setPwSuccess('');
    if (newPassword !== confirmPassword) { setPwError('New password and confirmation do not match.'); return; }
    setSubmitting(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setPwSuccess('Password updated successfully.');
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
    } catch (err) {
      setPwError(err.status === 401 ? 'Current password is incorrect.' : 'Could not update password.');
    } finally {
      setSubmitting(false);
    }
  }

  function saveDashboardDefaults() {
    localStorage.setItem(DASHBOARD_SETTINGS_KEY, JSON.stringify({ defaultTab, defaultTheme }));
    if (defaultTheme !== theme) toggleTheme();
    setSavedDashboard(true);
    setTimeout(() => setSavedDashboard(false), 2000);
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 800 }}>{user?.full_name}</div>
            <div className="text-muted text-sm">
              {user?.role === 'executive' ? 'Executive · Full Access' : (user?.department || 'Staff')} · @{user?.username}
            </div>
          </div>
          <button className="drawer-close" onClick={onClose}>✕</button>
        </div>

        <div className="section-title">Change Password</div>
        <form onSubmit={handleChangePassword}>
          <div className="field">
            <label className="label">Current Password</label>
            <input className="input" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
          </div>
          <div className="field">
            <label className="label">New Password</label>
            <input className="input" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={4} />
          </div>
          <div className="field">
            <label className="label">Confirm New Password</label>
            <input className="input" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={4} />
          </div>
          {pwError && <div className="text-sm" style={{ color: 'var(--status-critical)', marginBottom: 10 }}>{pwError}</div>}
          {pwSuccess && <div className="text-sm" style={{ color: 'var(--status-good)', marginBottom: 10 }}>{pwSuccess}</div>}
          <button className="btn btn-primary" disabled={submitting} type="submit">{submitting ? 'Updating…' : 'Update Password'}</button>
        </form>

        {user?.role === 'executive' && (
          <>
            <hr className="hr" />
            <div className="section-title" style={{ marginTop: 0 }}>Dashboard Defaults <span className="badge" style={{ marginLeft: 6 }}>Executive</span></div>
            <div className="text-sm text-muted" style={{ marginBottom: 10 }}>Sets the default landing tab and theme applied on this browser going forward.</div>
            <div className="field">
              <label className="label">Default Landing Tab</label>
              <select className="input" value={defaultTab} onChange={(e) => setDefaultTab(e.target.value)}>
                {TAB_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="label">Default Theme</label>
              <select className="input" value={defaultTheme} onChange={(e) => setDefaultTheme(e.target.value)}>
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </div>
            <button className="btn btn-primary" type="button" onClick={saveDashboardDefaults}>{savedDashboard ? '✓ Saved' : 'Save Dashboard Defaults'}</button>
          </>
        )}

        <hr className="hr" />
        <button className="btn btn-danger btn-block" onClick={() => { logout(); onClose(); }}>🚪 Log Out</button>
      </div>
    </div>
  );
}
