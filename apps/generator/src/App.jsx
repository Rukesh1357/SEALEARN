import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { api } from './api.js';
import { useWebSocket } from './useWebSocket.js';

const COMPANY_NAME = 'Jack Furniture';
const SEVERITIES = ['low', 'medium', 'high', 'critical'];

function timeAgo(iso) {
  if (!iso) return '—';
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

function StatusBadge({ status }) {
  return <span className={`badge status-${status}`}>{status?.replace(/_/g, ' ')}</span>;
}
function CategoryBadge({ category }) {
  return <span className={`badge cat-${category}`}>{category === 'customer_complaint' ? 'Customer Complaint' : 'Internal Failure'}</span>;
}

function Kpi({ label, value, icon, color }) {
  return (
    <div className="card kpi-tile">
      <div className="kpi-icon" style={{ background: `${color}22`, color }}>{icon}</div>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
    </div>
  );
}

export default function App() {
  const [channels, setChannels] = useState({ customerComplaintChannels: [], internalFailureChannels: [] });
  const [stats, setStats] = useState(null);
  const [feed, setFeed] = useState(null);
  const [recent, setRecent] = useState([]);
  const [now, setNow] = useState(Date.now());
  const [category, setCategory] = useState('customer_complaint');
  const [form, setForm] = useState({ channel: '', brand: COMPANY_NAME, city: '', storeId: '', severity: 'medium', reporter: '', title: '', description: '' });
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null);

  const refreshAll = useCallback(async () => {
    const [s, f, r] = await Promise.all([api.generatorStats(), api.feedStatus(), api.recentInjected()]);
    setStats(s);
    setFeed(f);
    setRecent(r.items);
  }, []);

  useEffect(() => {
    api.channels().then(setChannels).catch(() => {});
    refreshAll().catch(() => {});
    const poll = setInterval(refreshAll, 15000);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(poll); clearInterval(clock); };
  }, [refreshAll]);

  useEffect(() => {
    const opts = channels.customerComplaintChannels;
    if (category === 'customer_complaint' && opts?.length) setForm((f) => ({ ...f, channel: opts[0] }));
    if (category === 'internal_failure' && channels.internalFailureChannels?.length) setForm((f) => ({ ...f, channel: channels.internalFailureChannels[0] }));
  }, [category, channels]);

  const { connected } = useWebSocket((msg) => {
    if (msg.type === 'incident:new') {
      setRecent((prev) => [{ ...msg.payload }, ...prev].slice(0, 30));
      setStats((s) => (s ? { ...s, injected: s.injected + 1 } : s));
    } else if (msg.type === 'incident:update') {
      setRecent((prev) => prev.map((r) => (r.id === msg.payload.id ? { ...r, status: msg.payload.status } : r)));
    } else if (msg.type === 'feed:tick') {
      refreshAll().catch(() => {});
    }
  });

  async function handleManualSubmit(e) {
    e.preventDefault();
    if (!form.channel || !form.title || !form.description) return;
    setSubmitting(true);
    try {
      await api.manualEntry({ ...form, category });
      setToast('Manual entry injected — check the AI Solution Dashboard for live pipeline processing.');
      setForm((f) => ({ ...f, title: '', description: '' }));
      refreshAll().catch(() => {});
    } catch (err) {
      setToast(`Error: ${err.message}`);
    } finally {
      setSubmitting(false);
      setTimeout(() => setToast(null), 5000);
    }
  }

  const channelData = useMemo(() => {
    if (!stats) return [];
    return stats.byChannel.map((c) => ({ channel: c.channel, count: c.c }));
  }, [stats]);

  const pct = feed?.nextTickAt ? Math.max(0, Math.min(100, 100 - ((new Date(feed.nextTickAt).getTime() - now) / feed.tickMs) * 100)) : 0;
  const secsToNext = feed?.nextTickAt ? Math.max(0, Math.round((new Date(feed.nextTickAt).getTime() - now) / 1000)) : null;

  const channelOptions = category === 'customer_complaint' ? channels.customerComplaintChannels : channels.internalFailureChannels;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">DG</div>
          <div>
            <div className="brand-title">Live Channel Data Generator</div>
            <div className="brand-sub">Jack Furniture · Demo Control Room</div>
          </div>
        </div>
        <div style={{ flex: 1 }} />
        <div className="feed-status-row text-sm text-muted">
          <span className={`ws-dot ${connected ? 'on' : 'off'}`} /> {connected ? 'Live' : 'Reconnecting…'}
        </div>
        <a className="btn" href="http://localhost:5174" target="_blank" rel="noreferrer">Open AI Dashboard ↗</a>
        <a className="btn" href="http://localhost:5175" target="_blank" rel="noreferrer">Model Monitoring ↗</a>
      </header>

      <main className="main">
        {toast && <div className="card" style={{ marginBottom: 14, borderColor: 'var(--accent-primary)' }}>{toast}</div>}

        <div className="grid grid-kpi" style={{ marginBottom: 16 }}>
          <Kpi label="Synthetic Dataset (Seed)" value={stats?.totalDataset?.toLocaleString() ?? '—'} icon="🗂" color="var(--series-1)" />
          <Kpi label="Live Pool Remaining" value={stats ? `${stats.livePoolRemaining}/${stats.livePoolTotal}` : '—'} icon="📡" color="var(--series-3)" />
          <Kpi label="Injected This Session" value={stats?.injected?.toLocaleString() ?? '—'} icon="⚡" color="var(--series-4)" />
          <Kpi label="Manual Demo Entries" value={stats?.manualCount?.toLocaleString() ?? '—'} icon="✍️" color="var(--series-5)" />
        </div>

        <div className="grid grid-2">
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">Live Feed Simulator</div>
                <div className="card-subtitle">Feeds one synthetic incident into the AI Solution Framework every {feed ? Math.round(feed.tickMs / 1000) : 30}s, across all 12 channels</div>
              </div>
              <div className="countdown-ring" style={{ '--pct': pct }}>
                <div className="countdown-ring-inner">{feed?.running ? (secsToNext ?? '—') : '⏸'}</div>
              </div>
            </div>
            <div className="feed-status-row">
              <div>
                <div className="text-muted text-sm">Status</div>
                <div style={{ fontWeight: 700 }}>{feed?.running ? '🟢 Running' : '⏸ Paused'}</div>
              </div>
              <div>
                <div className="text-muted text-sm">Last tick</div>
                <div style={{ fontWeight: 700 }}>{timeAgo(feed?.lastTickAt)}</div>
              </div>
              <div>
                <div className="text-muted text-sm">Total injected</div>
                <div style={{ fontWeight: 700 }}>{feed?.totalInjected ?? 0}</div>
              </div>
            </div>
            <hr className="hr" />
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-good" onClick={() => api.startFeed().then(refreshAll)}>▶ Start</button>
              <button className="btn btn-danger" onClick={() => api.stopFeed().then(refreshAll)}>⏸ Stop</button>
              <button className="btn btn-primary" onClick={() => api.tickNow().then(refreshAll)}>⚡ Inject Next Incident Now</button>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">Seed Dataset by Channel</div>
                <div className="card-subtitle">5,000+ synthetic furniture manufacturing & retail records across 12 enterprise channels</div>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={channelData} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid stroke="var(--gridline)" horizontal={false} />
                <XAxis type="number" stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={{ stroke: 'var(--baseline)' }} />
                <YAxis type="category" dataKey="channel" stroke="var(--muted)" fontSize={11} width={110} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ background: 'var(--surface-3)', border: '1px solid var(--border-strong)', borderRadius: 8, fontSize: 12 }} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                  {channelData.map((entry, i) => (
                    <Cell key={i} fill="var(--series-1)" />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="grid grid-2" style={{ marginTop: 16 }}>
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">Manual Failure / Complaint Entry</div>
                <div className="card-subtitle">Submitted entries are injected instantly and reflected live in the AI Solution Dashboard</div>
              </div>
            </div>
            <div className="chan-btn-group" style={{ marginBottom: 14 }}>
              <button type="button" className={`chan-btn ${category === 'customer_complaint' ? 'active cc' : ''}`} onClick={() => setCategory('customer_complaint')}>Customer Complaint</button>
              <button type="button" className={`chan-btn ${category === 'internal_failure' ? 'active if' : ''}`} onClick={() => setCategory('internal_failure')}>Internal Service Failure</button>
            </div>
            <form onSubmit={handleManualSubmit}>
              <div className="two-col">
                <div className="field">
                  <label className="label">Channel</label>
                  <select className="input" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
                    {(channelOptions || []).map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="label">Showroom / Plant City</label>
                  <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="e.g. Dallas" />
                </div>
              </div>
              <div className="two-col">
                <div className="field">
                  <label className="label">Location / System ID</label>
                  <input className="input" value={form.storeId} onChange={(e) => setForm({ ...form, storeId: e.target.value })} placeholder="e.g. LOC-204" />
                </div>
                <div className="field">
                  <label className="label">Severity</label>
                  <select className="input" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
                    {SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div className="field">
                <label className="label">Reporter</label>
                <input className="input" value={form.reporter} onChange={(e) => setForm({ ...form, reporter: e.target.value })} placeholder="e.g. Showroom Manager" />
              </div>
              <div className="field">
                <label className="label">Title</label>
                <input className="input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Short summary of the issue" />
              </div>
              <div className="field">
                <label className="label">Description</label>
                <textarea className="textarea" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Full details as reported on this channel" />
              </div>
              <button className="btn btn-primary btn-block" disabled={submitting} type="submit">{submitting ? 'Injecting…' : 'Inject Into Live Feed →'}</button>
            </form>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">Recently Injected</div>
                <div className="card-subtitle">Live view of what the AI Solution Dashboard is receiving</div>
              </div>
            </div>
            <div style={{ maxHeight: 560, overflowY: 'auto' }}>
              {recent.length === 0 && <div className="empty-state">No incidents injected yet. Start the feed or submit a manual entry.</div>}
              {recent.map((r) => (
                <a key={r.id} className="list-row" style={{ textDecoration: 'none' }} href={`http://localhost:5174/?incident=${r.id}`} target="_blank" rel="noreferrer" title="Open in AI Solution Dashboard">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4, flexWrap: 'wrap' }}>
                      <CategoryBadge category={r.category} />
                      <span className="badge" style={{ color: 'var(--text-secondary)' }}>{r.channel}</span>
                      {r.origin === 'manual' && <span className="badge" style={{ color: '#f4d38a' }}>Manual</span>}
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.title}</div>
                    <div className="text-muted text-sm">{r.brand} · {timeAgo(r.created_at)}</div>
                  </div>
                  <StatusBadge status={r.status} />
                </a>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
