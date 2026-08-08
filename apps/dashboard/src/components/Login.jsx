import React, { useState } from 'react';
import { useAuth } from '../authContext.jsx';
import { api } from '../api.js';
import LoginBackground from './LoginBackground.jsx';

export default function Login() {
  const { login } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'forgot-request' | 'forgot-reset'
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [info, setInfo] = useState('');

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(username.trim(), password);
    } catch (err) {
      setError('Invalid username or password.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotRequest(e) {
    e.preventDefault();
    setError(''); setInfo('');
    setSubmitting(true);
    try {
      const res = await api.forgotPassword(username.trim());
      if (res.resetToken) {
        setResetToken(res.resetToken);
        setInfo('No email system is connected in this environment — here is your one-time reset code. Enter it below along with a new password.');
        setMode('forgot-reset');
      } else {
        setError('No account found with that username.');
      }
    } catch {
      setError('Something went wrong. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotReset(e) {
    e.preventDefault();
    setError(''); setInfo('');
    setSubmitting(true);
    try {
      await api.resetPassword(resetCode.trim(), newPassword);
      setInfo('Password updated. You can now log in with your new password.');
      setMode('login');
      setPassword('');
      setNewPassword('');
      setResetCode('');
    } catch {
      setError('That reset code is invalid or has expired.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)', position: 'relative' }}>
      <LoginBackground />
      <div className="card" style={{ width: 'min(400px, 92vw)', padding: 28, position: 'relative', zIndex: 1 }}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div className="sealearn-title" style={{ fontSize: 22 }}>Jack Furniture</div>
          <div className="text-muted text-sm" style={{ marginTop: 4 }}>Learning from Customer Complaints &amp; Internal Service Failures</div>
          <hr className="hr" style={{ margin: '14px 0' }} />
          <div className="sealearn-title" style={{ fontSize: 15 }}>SEALEARN</div>
          <div className="sealearn-sub" style={{ marginTop: 2 }}>service evidence &amp; analysis · learning for enterprise assurance, recovery &amp; non-recurrence</div>
        </div>

        {mode === 'login' && (
          <form onSubmit={handleLogin}>
            <div className="field">
              <label className="label">Username</label>
              <input className="input" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. Divya" required />
            </div>
            <div className="field">
              <label className="label">Password</label>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required />
            </div>
            {error && <div className="text-sm" style={{ color: 'var(--status-critical)', marginBottom: 10 }}>{error}</div>}
            <button className="btn btn-primary btn-block" disabled={submitting} type="submit">{submitting ? 'Signing in…' : 'Sign In'}</button>
            <div style={{ textAlign: 'center', marginTop: 14 }}>
              <button type="button" className="btn btn-sm" style={{ background: 'transparent', border: 'none' }} onClick={() => { setMode('forgot-request'); setError(''); setInfo(''); }}>
                Forgot password?
              </button>
            </div>
          </form>
        )}

        {mode === 'forgot-request' && (
          <form onSubmit={handleForgotRequest}>
            <div className="text-sm text-muted" style={{ marginBottom: 14 }}>Enter your username and we'll issue a one-time reset code.</div>
            <div className="field">
              <label className="label">Username</label>
              <input className="input" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} required />
            </div>
            {error && <div className="text-sm" style={{ color: 'var(--status-critical)', marginBottom: 10 }}>{error}</div>}
            <button className="btn btn-primary btn-block" disabled={submitting} type="submit">{submitting ? 'Requesting…' : 'Send Reset Code'}</button>
            <div style={{ textAlign: 'center', marginTop: 14 }}>
              <button type="button" className="btn btn-sm" style={{ background: 'transparent', border: 'none' }} onClick={() => { setMode('login'); setError(''); }}>← Back to sign in</button>
            </div>
          </form>
        )}

        {mode === 'forgot-reset' && (
          <form onSubmit={handleForgotReset}>
            {info && <div className="text-sm" style={{ color: 'var(--status-good)', marginBottom: 12 }}>{info}</div>}
            <div className="field">
              <label className="label">Reset Code</label>
              <input className="input mono" value={resetCode || resetToken} onChange={(e) => setResetCode(e.target.value)} required />
            </div>
            <div className="field">
              <label className="label">New Password</label>
              <input className="input" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={4} />
            </div>
            {error && <div className="text-sm" style={{ color: 'var(--status-critical)', marginBottom: 10 }}>{error}</div>}
            <button className="btn btn-primary btn-block" disabled={submitting} type="submit">{submitting ? 'Updating…' : 'Update Password'}</button>
            <div style={{ textAlign: 'center', marginTop: 14 }}>
              <button type="button" className="btn btn-sm" style={{ background: 'transparent', border: 'none' }} onClick={() => { setMode('login'); setError(''); }}>← Back to sign in</button>
            </div>
          </form>
        )}

        {info && mode === 'login' && <div className="text-sm" style={{ color: 'var(--status-good)', marginTop: 12 }}>{info}</div>}
      </div>
    </div>
  );
}
