import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../api.js';
import { useWsSubscription } from '../wsContext.jsx';
import { StatusBadge, CategoryBadge, timeAgo, formatMoney } from './shared.jsx';
import IncidentDrawer from './IncidentDrawer.jsx';

const STATUS_OPTIONS = ['new', 'reconstructing', 'analyzing', 'recommending', 'awaiting_approval', 'awaiting_human', 'fulfilling', 'resolved', 'closed', 'error'];

const STATUS_SELECT_OPTIONS = [...STATUS_OPTIONS, 'awaiting_human,awaiting_approval'];

export default function IncomingFailures({ channels, openIncidentId, setOpenIncidentId, externalFilter }) {
  const [category, setCategory] = useState('all');
  const [channel, setChannel] = useState('all');
  const [status, setStatus] = useState('all');
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!externalFilter) return;
    setCategory(externalFilter.category || 'all');
    setStatus(externalFilter.status || 'all');
    setChannel(externalFilter.channel || 'all');
  }, [externalFilter?.ts]);

  const channelOptions = category === 'customer_complaint' ? channels.customerComplaintChannels
    : category === 'internal_failure' ? channels.internalFailureChannels
    : channels.all;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listIncidents({
        category: category === 'all' ? undefined : category,
        channel: channel === 'all' ? undefined : channel,
        status: status === 'all' ? undefined : status,
        excludeOrigin: 'seed',
        limit: 60,
      });
      setItems(res.items);
      setTotal(res.total);
    } finally {
      setLoading(false);
    }
  }, [category, channel, status]);

  useEffect(() => { load().catch(console.error); }, [load]);
  useEffect(() => { setChannel('all'); }, [category]);

  useWsSubscription((msg) => {
    if (msg.type === 'incident:new') {
      setItems((prev) => [msg.payload, ...prev].slice(0, 60));
    } else if (msg.type === 'incident:update') {
      setItems((prev) => prev.map((it) => (it.id === msg.payload.id ? { ...it, ...msg.payload } : it)));
    }
  });

  return (
    <div>
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Incoming Failures & Complaints</div>
            <div className="card-subtitle">Unified live feed across all 12 enterprise channels · {total} matching records</div>
          </div>
        </div>
        <div className="filter-row">
          <select className="pill-select" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All Categories</option>
            <option value="customer_complaint">Customer Complaints</option>
            <option value="internal_failure">Internal Service Failures</option>
          </select>
          <select className="pill-select" value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="all">All Channels</option>
            {(channelOptions || []).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select className="pill-select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
            <option value="awaiting_human,awaiting_approval">pending human review</option>
          </select>
          <button className="btn btn-sm" onClick={load}>↻ Refresh</button>
        </div>

        <div style={{ maxHeight: 640, overflowY: 'auto' }}>
          {!loading && items.length === 0 && <div className="empty-state">No incidents match these filters yet. Start the live feed from the Data Generator, or adjust filters.</div>}
          {items.map((it) => {
            const knownNeedsHuman = it.matched_node_id && it.status === 'awaiting_approval';
            return (
              <div key={it.id} className="list-row" style={knownNeedsHuman ? { borderLeft: '3px solid var(--status-warning)' } : undefined} onClick={() => setOpenIncidentId(it.id)}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4, flexWrap: 'wrap' }}>
                    <CategoryBadge category={it.category} />
                    <span className="badge" style={{ color: 'var(--text-secondary)' }}>{it.channel}</span>
                    {it.origin === 'manual' && <span className="badge" style={{ color: '#f4d38a' }}>Manual</span>}
                    {knownNeedsHuman && <span className="badge" style={{ color: 'var(--status-warning)' }}>⚠ Known — needs approval</span>}
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.title}</div>
                  <div className="text-muted text-sm">{it.brand || 'N/A'} · {timeAgo(it.created_at)} {it.business_impact_value ? `· ${formatMoney(it.business_impact_value)} impact` : ''}</div>
                </div>
                <StatusBadge status={it.status} />
              </div>
            );
          })}
        </div>
      </div>

      {openIncidentId && (
        <IncidentDrawer incidentId={openIncidentId} onClose={() => setOpenIncidentId(null)} onChanged={load} onOpenIncident={setOpenIncidentId} />
      )}
    </div>
  );
}
