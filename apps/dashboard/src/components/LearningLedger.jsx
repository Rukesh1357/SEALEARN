import React, { useEffect, useState, useCallback, useRef } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { api } from '../api.js';
import { useWsSubscription } from '../wsContext.jsx';
import { CategoryBadge, RiskBadge, formatMoney, formatPct } from './shared.jsx';
import NodeDetailModal from './NodeDetailModal.jsx';

const chartTooltipStyle = { background: 'var(--surface-3)', border: '1px solid var(--border-strong)', borderRadius: 8, fontSize: 12 };

export default function LearningLedger({ refreshKey, onOpenIncident, openNodeId, setOpenNodeId }) {
  const [stats, setStats] = useState(null);
  const [nodes, setNodes] = useState([]);
  const [correlations, setCorrelations] = useState([]);
  const [category, setCategory] = useState('all');
  const [statusFilter, setStatusFilter] = useState('active');
  const [search, setSearch] = useState('');
  const listRef = useRef(null);

  const load = useCallback(async () => {
    const [s, n, c] = await Promise.all([
      api.graphStats(),
      api.graphNodes({ category: category === 'all' ? undefined : category, status: statusFilter, limit: 200 }),
      api.graphCorrelations({ limit: 20 }),
    ]);
    setStats(s);
    setNodes(n.items);
    setCorrelations(c.items);
  }, [category, statusFilter]);

  useEffect(() => { load().catch(console.error); }, [load, refreshKey]);

  useWsSubscription((msg) => {
    if (['graphrag:update', 'graphrag:new_pending', 'graphrag:activated', 'correlation:new'].includes(msg.type)) {
      load().catch(console.error);
    }
  });

  const filtered = nodes.filter((n) => !search || n.title.toLowerCase().includes(search.toLowerCase()) || (n.root_cause || '').toLowerCase().includes(search.toLowerCase()));

  function selectStatus(status) {
    setStatusFilter(status);
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function scrollToPatterns() {
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div>
      <div className="grid grid-kpi" style={{ marginBottom: 16 }}>
        <div className={`card kpi-tile clickable-tile${statusFilter === 'active' ? ' tile-active' : ''}`} onClick={() => selectStatus('active')} role="button" tabIndex={0}>
          <div className="kpi-icon" style={{ background: 'rgba(57,135,229,0.13)', color: 'var(--series-1)' }}>🧠</div>
          <div className="kpi-label">Learned Patterns (Active)</div>
          <div className="kpi-value">{stats?.nodeCount ?? '—'}</div>
        </div>
        <div className={`card kpi-tile clickable-tile${statusFilter === 'pending' ? ' tile-active' : ''}`} onClick={() => selectStatus('pending')} role="button" tabIndex={0}>
          <div className="kpi-icon" style={{ background: 'rgba(250,178,25,0.13)', color: 'var(--series-4)' }}>⏳</div>
          <div className="kpi-label">Pending New Patterns</div>
          <div className="kpi-value">{stats?.pendingNodes ?? '—'}</div>
        </div>
        <div className="card kpi-tile clickable-tile" onClick={scrollToPatterns} role="button" tabIndex={0}>
          <div className="kpi-icon" style={{ background: 'rgba(23,163,23,0.13)', color: 'var(--series-6)' }}>📈</div>
          <div className="kpi-label">Total Recurrences Observed</div>
          <div className="kpi-value">{stats?.totalRecurrences?.toLocaleString() ?? '—'}</div>
        </div>
        <div className="card kpi-tile clickable-tile" onClick={scrollToPatterns} role="button" tabIndex={0}>
          <div className="kpi-icon" style={{ background: 'rgba(144,133,233,0.15)', color: 'var(--series-7)' }}>✅</div>
          <div className="kpi-label">Avg Fix Confidence</div>
          <div className="kpi-value">{formatPct(stats?.avgConfidence)}</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-header">
          <div>
            <div className="card-title">Top Recurring Patterns</div>
            <div className="card-subtitle">Where the platform has the strongest learned confidence</div>
          </div>
        </div>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={stats?.topPatterns || []} layout="vertical" margin={{ left: 8, right: 24 }}>
            <CartesianGrid stroke="var(--gridline)" horizontal={false} />
            <XAxis type="number" stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={{ stroke: 'var(--baseline)' }} />
            <YAxis type="category" dataKey="title" stroke="var(--muted)" fontSize={10.5} width={230} tickLine={false} axisLine={false} tickFormatter={(t) => (t.length > 34 ? t.slice(0, 34) + '…' : t)} />
            <Tooltip contentStyle={chartTooltipStyle} />
            <Bar dataKey="recurrence_count" name="Recurrences" fill="var(--series-1)" radius={[0, 4, 4, 0]} cursor="pointer"
              onClick={(entry) => setOpenNodeId(entry.id)} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {correlations.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-header">
            <div>
              <div className="card-title">Cross-Channel Root-Cause Correlations</div>
              <div className="card-subtitle">Incidents on different channels the Analysis Agent linked to the same underlying failure</div>
            </div>
          </div>
          <div style={{ maxHeight: 280, overflowY: 'auto' }}>
            {correlations.map((c) => (
              <div className="node-card" key={c.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span onClick={() => onOpenIncident?.(c.primary_id)} style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--accent-primary)' }}>{c.primary_title}</span>
                    <span className="badge">{c.primary_channel}</span>
                    <span className="text-muted">↔</span>
                    <span onClick={() => onOpenIncident?.(c.related_id)} style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--accent-primary)' }}>{c.related_title}</span>
                    <span className="badge">{c.related_channel}</span>
                  </div>
                  <span className="badge">{formatPct(c.confidence)} confidence</span>
                </div>
                <div className="text-sm text-muted">{c.reason}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card" ref={listRef}>
        <div className="card-header">
          <div>
            <div className="card-title">GraphRAG Learning Ledger</div>
            <div className="card-subtitle">
              {statusFilter === 'pending'
                ? 'New patterns awaiting a human RCA/fix before they join the ledger'
                : 'Every resolved pattern the platform has learned — the common point of view for all future matches'}
            </div>
          </div>
        </div>
        <div className="filter-row">
          <select className="pill-select" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All Categories</option>
            <option value="customer_complaint">Customer Complaints</option>
            <option value="internal_failure">Internal Service Failures</option>
          </select>
          <select className="pill-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="active">Active (Learned)</option>
            <option value="pending">Pending (Awaiting Human)</option>
          </select>
          <input className="input" style={{ maxWidth: 280 }} placeholder="Search patterns…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div style={{ maxHeight: 620, overflowY: 'auto' }}>
          {filtered.length === 0 && <div className="empty-state">No patterns match this filter yet.</div>}
          {filtered.map((n) => (
            <div className="node-card clickable-card" key={n.id} onClick={() => setOpenNodeId(n.id)}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <div className="node-title">{n.title}</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <CategoryBadge category={n.category} />
                  {n.status === 'pending' ? <span className="badge" style={{ color: 'var(--status-warning)' }}>pending</span> : <RiskBadge risk={n.risk_level} />}
                </div>
              </div>
              <div className="text-sm text-muted">{n.root_cause || 'Awaiting human root-cause analysis.'}</div>
              {n.prevention_action && (
                <div className="text-sm" style={{ color: 'var(--status-good)' }}>🛡 Prevention: {n.prevention_action}</div>
              )}
              <div className="node-meta-row">
                <span>Recurrence: <b>{n.recurrence_count}×</b></span>
                <span>Confidence: <b>{formatPct(n.confidence_score)}</b></span>
                <span>Success/Fail: <b>{n.success_count}/{n.failure_count}</b></span>
                <span>Business impact: <b>{formatMoney(n.business_impact_value)}</b></span>
                <span>Brands: <b>{(n.brands || []).slice(0, 3).join(', ') || '—'}</b></span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {openNodeId && (
        <NodeDetailModal nodeId={openNodeId} onClose={() => setOpenNodeId(null)} onOpenIncident={onOpenIncident} />
      )}
    </div>
  );
}
