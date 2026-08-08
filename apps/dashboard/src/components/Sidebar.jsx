import React from 'react';

const ICON_TABS = [
  { id: 'overview', label: 'Overview', icon: '🏠' },
  { id: 'incoming', label: 'Incoming Failures', icon: '📥' },
  { id: 'ledger', label: 'Learning Ledger', icon: '🧠' },
  { id: 'analytics', label: 'Analytics', icon: '📊' },
];

export default function Sidebar({ tab, setTab }) {
  return (
    <aside className="icon-sidebar">
      <div className="sidebar-brand">JF</div>
      {ICON_TABS.map((t) => (
        <button key={t.id} className={`icon-tile ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
          {t.icon}
          <span className="tooltip">{t.label}</span>
        </button>
      ))}
      <div className="sidebar-spacer" />
    </aside>
  );
}
