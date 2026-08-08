import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../authContext.jsx';
import SettingsModal from './SettingsModal.jsx';

export default function ProfileMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function onClick(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  if (!user) return null;

  return (
    <div style={{ position: 'relative' }} ref={ref}>
      <button
        className="icon-tile"
        style={{ width: 34, height: 34, borderRadius: 999, fontWeight: 800, fontSize: 12.5, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        onClick={() => setOpen((o) => !o)}
        title={user.full_name}
      >
        {user.avatar_initials}
      </button>

      {open && (
        <div className="card" style={{ position: 'absolute', right: 0, top: 42, width: 240, padding: 10, zIndex: 50 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '4px 4px 10px 8px' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>{user.full_name}</div>
              <div className="text-muted text-sm">
                {user.role === 'executive' ? 'Executive · Full Access' : (user.department || 'Staff')}
              </div>
            </div>
            <button
              className="drawer-close"
              style={{ width: 24, height: 24, fontSize: 12 }}
              title="Back to dashboard"
              onClick={() => setOpen(false)}
            >
              ✕
            </button>
          </div>
          <hr className="hr" style={{ margin: '4px 0' }} />
          <button className="btn btn-sm btn-block" style={{ justifyContent: 'flex-start', marginBottom: 6 }} onClick={() => { setShowSettings(true); setOpen(false); }}>
            ⚙ Settings
          </button>
          <button className="btn btn-sm btn-block" style={{ justifyContent: 'flex-start', marginBottom: 6 }} onClick={() => setOpen(false)}>
            ← Back to Dashboard
          </button>
          <button className="btn btn-sm btn-block" style={{ justifyContent: 'flex-start' }} onClick={() => { logout(); setOpen(false); }}>
            🚪 Log Out
          </button>
        </div>
      )}

      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
    </div>
  );
}
