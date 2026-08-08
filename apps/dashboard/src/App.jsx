import React, { useEffect, useState } from 'react';
import { WsProvider, useWs, useWsSubscription } from './wsContext.jsx';
import { ThemeProvider, useTheme } from './themeContext.jsx';
import { AuthProvider, useAuth } from './authContext.jsx';
import { api } from './api.js';
import Sidebar from './components/Sidebar.jsx';
import Overview from './components/Overview.jsx';
import IncomingFailures from './components/IncomingFailures.jsx';
import LearningLedger from './components/LearningLedger.jsx';
import Analytics from './components/Analytics.jsx';
import ChatWidget from './components/ChatWidget.jsx';
import SearchBar from './components/SearchBar.jsx';
import NodeDetailModal from './components/NodeDetailModal.jsx';
import Login from './components/Login.jsx';
import ProfileMenu from './components/ProfileMenu.jsx';
import { getDashboardDefaults } from './components/SettingsModal.jsx';

const TAB_LABELS = {
  overview: 'Overview',
  incoming: 'Incoming Failures',
  ledger: 'Learning Ledger',
  analytics: 'Analytics',
};

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button className="theme-toggle" onClick={toggleTheme} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
      <span className="knob">{theme === 'dark' ? '🌙' : '☀️'}</span>
    </button>
  );
}

function Shell() {
  const [tab, setTab] = useState(() => getDashboardDefaults().defaultTab || 'overview');
  const [channels, setChannels] = useState({ customerComplaintChannels: [], internalFailureChannels: [], all: [] });
  const [openIncidentId, setOpenIncidentId] = useState(null);
  const [openNodeId, setOpenNodeId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [navTarget, setNavTarget] = useState(null); // { category, status, ts }
  const { connected } = useWs();

  useEffect(() => { api.channels().then(setChannels).catch(() => {}); }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const incident = params.get('incident');
    if (incident) {
      setOpenIncidentId(incident);
      setTab('incoming');
    }
  }, []);

  useWsSubscription((msg) => {
    if (['incident:update', 'graphrag:update', 'graphrag:activated'].includes(msg.type)) {
      setRefreshKey((k) => k + 1);
    }
  });

  function openIncidentFromAnywhere(id) {
    setOpenIncidentId(id);
    setTab('incoming');
  }

  function navigateWithFilter({ tab: targetTab = 'incoming', category, status, channel } = {}) {
    setTab(targetTab);
    if (targetTab === 'incoming') setNavTarget({ category, status, channel, ts: Date.now() });
  }

  return (
    <div className="app-shell with-sidebar">
      <Sidebar tab={tab} setTab={setTab} />

      <div className="content-area">
        <header className="topbar">
          {tab !== 'overview' ? (
            <button className="back-btn" onClick={() => setTab('overview')}>← Back</button>
          ) : (
            <div className="brand">
              <div>
                <div className="brand-title">Jack Furniture</div>
                <div className="brand-sub">Learning from Customer Complaints & Internal Service Failures</div>
              </div>
            </div>
          )}
          <div className="text-sm" style={{ fontWeight: 700, marginLeft: 4 }}>{tab !== 'overview' ? TAB_LABELS[tab] : ''}</div>
          <SearchBar onOpenIncident={openIncidentFromAnywhere} onOpenNode={setOpenNodeId} />
          <div className="text-sm text-muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className={`ws-dot ${connected ? 'on' : 'off'}`} /> {connected ? 'Live' : 'Reconnecting…'}
          </div>
          <ThemeToggle />
          <a className="btn btn-sm" href="http://localhost:5176" target="_blank" rel="noreferrer">Data Generator ↗</a>
          <a className="btn btn-sm" href="http://localhost:5175" target="_blank" rel="noreferrer">SEALEARN ↗</a>
          <ProfileMenu />
        </header>

        <main className="main">
          {tab === 'overview' && <Overview refreshKey={refreshKey} onOpenIncident={openIncidentFromAnywhere} onNavigate={navigateWithFilter} />}
          {tab === 'incoming' && <IncomingFailures channels={channels} openIncidentId={openIncidentId} setOpenIncidentId={setOpenIncidentId} externalFilter={navTarget} />}
          {tab === 'ledger' && <LearningLedger refreshKey={refreshKey} onOpenIncident={openIncidentFromAnywhere} openNodeId={openNodeId} setOpenNodeId={setOpenNodeId} />}
          {tab === 'analytics' && <Analytics refreshKey={refreshKey} onNavigate={navigateWithFilter} />}
        </main>

        {openNodeId && !['ledger'].includes(tab) && (
          <NodeDetailModal nodeId={openNodeId} onClose={() => setOpenNodeId(null)} onOpenIncident={openIncidentFromAnywhere} />
        )}

        <ChatWidget />
      </div>
    </div>
  );
}

function AuthGate() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="spinner" />
      </div>
    );
  }
  if (!user) return <Login />;
  return (
    <WsProvider>
      <Shell />
    </WsProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </ThemeProvider>
  );
}
