import React, { useEffect, useState, useCallback, useRef } from 'react';
import { api } from '../api.js';
import { useWsSubscription } from '../wsContext.jsx';
import { StatusBadge, CategoryBadge, RiskBadge, timeAgo, formatMoney, formatPct, maskPII, maskName } from './shared.jsx';
import AgentWorkflow from './AgentWorkflow.jsx';

function truncate(s, n) {
  if (!s) return '';
  return s.length > n ? `${s.slice(0, n).trim()}…` : s;
}
function fmtTime(iso) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
function fmtEta(minutes) {
  if (minutes >= 1440) return `${(minutes / 1440).toFixed(1)}d`;
  if (minutes >= 60) return `${Math.floor(minutes / 60)}h ${Math.round(minutes % 60)}m`;
  return `${Math.round(minutes)}m`;
}

const LOG_BUILDERS = {
  received: (h) => `Received via ${h.detail?.channel || 'channel'}.`,
  reconstructing: () => 'Refining the raw report into a clear statement.',
  reconstructed: (h) => `"${truncate(h.detail?.refinedSummary || h.detail?.refinedTitle, 90)}"`,
  analyzing: () => 'Searching the GraphRAG learning ledger for a match.',
  analyzed: (h) => h.detail?.narrative || 'Found a matching pattern.',
  correlated: (h) => {
    const n = h.detail?.correlations?.length || 0;
    return n ? `Linked to ${n} incident(s) on other channels sharing the same root cause.` : 'Cross-channel correlation check complete.';
  },
  awaiting_human: (h) => h.detail?.narrative || 'No match found — routed to a human expert.',
  recommending: () => 'Deciding the next action.',
  fulfilling: (h) => {
    const eta = h.detail?.etaMinutes ? ` (real-world ETA ~${fmtEta(h.detail.etaMinutes)})` : '';
    return h.detail?.actionSummary
      ? `Executing: ${h.detail.actionSummary}${eta}`
      : `Approved by ${h.detail?.approvedBy || 'reviewer'} — now carrying out the fix${eta}.`;
  },
  auto_resolved: (h) => h.detail?.actionSummary || 'Auto-resolved.',
  awaiting_approval: (h) => h.detail?.reason || `Awaiting approval from ${h.detail?.approvalTeam || 'reviewer'}.`,
  approved: (h) => `Approved by ${h.detail?.approvedBy || 'reviewer'} — resolution finalized.`,
  rejected: (h) => h.detail?.reason || 'Rejected — routed back to a human.',
  learning: () => 'Normalizing the human fix into the learning ledger.',
  closed: () => 'Learning ledger updated — pattern is now known for next time.',
  error: (h) => `Error: ${h.detail?.error || 'unknown'}`,
};

function FulfillingCountdown({ dueAt }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const remainingMs = dueAt ? new Date(dueAt).getTime() - now : 0;
  const remainingS = Math.max(0, Math.round(remainingMs / 1000));
  return <span>{remainingS > 0 ? `~${remainingS}s remaining` : 'wrapping up…'}</span>;
}

function ActivityLog({ history }) {
  return (
    <div className="activity-log">
      {history.map((h, i) => (
        <div className="activity-log-row" key={i}>
          <div className="activity-log-time">{fmtTime(h.at)}</div>
          <div className="activity-log-text">
            <b>{h.detail?.agent || 'Orchestrator'}</b> — {(LOG_BUILDERS[h.stage]?.(h) || h.stage)}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function IncidentDrawer({ incidentId, onClose, onChanged, onOpenIncident }) {
  const [incident, setIncident] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rca, setRca] = useState('');
  const [fix, setFix] = useState('');
  const [sop, setSop] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [correlatedDetails, setCorrelatedDetails] = useState([]);
  const fileInputRef = useRef(null);

  const load = useCallback(async () => {
    const data = await api.getIncident(incidentId);
    setIncident(data);
    setLoading(false);
  }, [incidentId]);

  useEffect(() => { setLoading(true); load().catch(console.error); }, [load]);

  useEffect(() => {
    const ids = incident?.correlated_incident_ids || [];
    if (!ids.length) { setCorrelatedDetails([]); return; }
    let cancelled = false;
    Promise.all(ids.map((id) => api.getIncident(id).catch(() => null))).then((results) => {
      if (!cancelled) setCorrelatedDetails(results.filter(Boolean));
    });
    return () => { cancelled = true; };
  }, [incident?.correlated_incident_ids?.join(',')]);

  useWsSubscription((msg) => {
    if (msg.type === 'incident:update' && msg.payload.id === incidentId) {
      load().catch(console.error);
    }
  });

  async function handleApprove() {
    setSubmitting(true);
    try { await api.approve(incidentId); await load(); onChanged?.(); } finally { setSubmitting(false); }
  }
  async function handleReject() {
    setSubmitting(true);
    try { await api.reject(incidentId, 'Rejected via dashboard review'); await load(); onChanged?.(); } finally { setSubmitting(false); }
  }
  async function handleHumanResolve(e) {
    e.preventDefault();
    if (!rca || !fix) return;
    setSubmitting(true);
    try {
      await api.humanResolve(incidentId, { rca, fix, sop, attachments: incident.attachments || [] });
      setRca(''); setFix(''); setSop('');
      await load();
      onChanged?.();
    } finally { setSubmitting(false); }
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('incidentId', incidentId);
      await api.chatUpload(fd);
      await load();
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  if (loading || !incident) {
    return (
      <div className="modal-overlay" onClick={onClose}>
        <div className="modal" onClick={(e) => e.stopPropagation()}>
          <div className="spinner" />
        </div>
      </div>
    );
  }

  let recommendation = null;
  try { recommendation = incident.recommended_action ? JSON.parse(incident.recommended_action) : null; } catch { /* ignore */ }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{ width: 'min(760px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ paddingRight: 12 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
              <CategoryBadge category={incident.category} />
              <StatusBadge status={incident.status} />
              {incident.risk_level && <RiskBadge risk={incident.risk_level} />}
            </div>
            <div style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.3 }}>{incident.title}</div>
            <div className="text-muted text-sm" style={{ marginTop: 4 }}>
              {incident.channel} · {incident.brand || 'N/A'} {incident.city ? `· ${incident.city}` : ''} · {timeAgo(incident.created_at)}
              {incident.reporter ? ` · Reported by ${maskName(incident.reporter)}` : ''}
            </div>
          </div>
          <button className="drawer-close" onClick={onClose}>✕</button>
        </div>

        <div className="card" style={{ padding: 14, marginTop: 14 }}>
          <div className="section-title" style={{ marginTop: 0 }}>Agent Workflow</div>
          <AgentWorkflow incident={incident} />
          <hr className="hr" />
          <div className="section-title" style={{ marginTop: 0 }}>Activity Log</div>
          <ActivityLog history={incident.stage_history || []} />
        </div>

        <div className="card" style={{ padding: 14, marginTop: 12 }}>
          <div className="section-title" style={{ marginTop: 0 }}>Summary</div>
          <div className="text-sm">{truncate(maskPII(incident.description), 160)}</div>

          {incident.matched_node_id && incident.rca_text && (
            <>
              <hr className="hr" />
              <div className="summary-row">
                <div className="summary-stat"><div className="l">Recurrence</div><div className="v">{incident.recurrence_count ?? 0}×</div></div>
                <div className="summary-stat"><div className="l">Confidence</div><div className="v">{formatPct(incident.confidence_score)}</div></div>
                <div className="summary-stat"><div className="l">Risk</div><div className="v">{incident.risk_level}</div></div>
                {incident.approval_team && <div className="summary-stat"><div className="l">Approval Team</div><div className="v">{incident.approval_team}</div></div>}
              </div>
              <div className="text-sm" style={{ marginTop: 10 }}><b>Root cause:</b> {truncate(incident.rca_text, 130)}</div>
              <div className="text-sm" style={{ marginTop: 4 }}><b>Fix:</b> {truncate(incident.fix_text, 130)}</div>
              {incident.prevention_action && (
                <div className="text-sm" style={{ marginTop: 4, color: 'var(--status-good)' }}>🛡 <b>Prevention:</b> {truncate(incident.prevention_action, 130)}</div>
              )}
              <a className="btn btn-sm" style={{ marginTop: 10 }} href={api.graphNodeSopPdfUrl(incident.matched_node_id)} download>⬇ SOP PDF</a>
            </>
          )}

          {correlatedDetails.length > 0 && (
            <>
              <hr className="hr" />
              <div className="text-sm" style={{ fontWeight: 700 }}>🔗 Cross-Channel Correlation</div>
              <div className="text-sm text-muted" style={{ marginTop: 2 }}>{incident.correlation_reason}</div>
              {correlatedDetails.map((c) => (
                <div key={c.id} className="list-row" onClick={() => onOpenIncident?.(c.id)}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{c.title}</div>
                    <div className="text-muted text-sm">{c.channel} · {timeAgo(c.created_at)}</div>
                  </div>
                  <StatusBadge status={c.status} />
                </div>
              ))}
            </>
          )}

          {recommendation && !recommendation.needsHuman && incident.status !== 'resolved' && incident.status !== 'closed' && (
            <>
              <hr className="hr" />
              <div className="text-sm" style={{ fontWeight: 700 }}>{recommendation.actionSummary}</div>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {(recommendation.actionSteps || []).map((s, i) => <li key={i} className="text-sm">{s}</li>)}
              </ul>
            </>
          )}
        </div>

        {incident.status === 'fulfilling' && (
          <div className="card" style={{ padding: 14, marginTop: 12, borderColor: 'var(--accent-violet, var(--series-7))' }}>
            <div className="section-title" style={{ marginTop: 0 }}>⏳ Fulfilling — Real-World Action In Progress</div>
            <div className="text-sm text-muted">
              {incident.resolved_by === 'ai_auto' ? 'The AI decided the fix; it is now being carried out (e.g. refund posting, replacement dispatch, technician callout).' : 'Approved by a reviewer; the fix is now being carried out.'}
            </div>
            <div className="text-sm" style={{ marginTop: 8, fontWeight: 700 }}>
              <FulfillingCountdown dueAt={incident.fulfillment_due_at} />
            </div>
          </div>
        )}

        {incident.status === 'awaiting_approval' && (
          <div className="card" style={{ padding: 14, marginTop: 12, borderColor: 'var(--status-warning)' }}>
            <div className="section-title" style={{ marginTop: 0 }}>Approval Required — {incident.approval_team || 'Reviewer'}</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-good" disabled={submitting} onClick={handleApprove}>✓ Approve & Close</button>
              <button className="btn btn-danger" disabled={submitting} onClick={handleReject}>✕ Reject → Route to Human</button>
            </div>
          </div>
        )}

        {incident.status === 'awaiting_human' && (
          <div className="card" style={{ padding: 14, marginTop: 12, borderColor: 'var(--status-serious)' }}>
            <div className="section-title" style={{ marginTop: 0 }}>No Existing Fix — Teach the Ledger</div>
            <form onSubmit={handleHumanResolve}>
              <div className="field">
                <label className="label">Root Cause</label>
                <textarea className="textarea" required value={rca} onChange={(e) => setRca(e.target.value)} placeholder="What caused this?" />
              </div>
              <div className="field">
                <label className="label">Fix Applied</label>
                <textarea className="textarea" required value={fix} onChange={(e) => setFix(e.target.value)} placeholder="What was done?" />
              </div>
              <div className="field">
                <label className="label">SOP (optional)</label>
                <textarea className="textarea" value={sop} onChange={(e) => setSop(e.target.value)} placeholder="Standard steps for next time" />
              </div>
              <div className="field">
                <label className="upload-drop">
                  {uploading ? 'Uploading…' : '📎 Attach a file'}
                  <input ref={fileInputRef} type="file" style={{ display: 'none' }} onChange={handleFileUpload} />
                </label>
                {(incident.attachments || []).map((a) => <span className="attachment-chip" key={a.id}>📄 {a.filename}</span>)}
              </div>
              <button className="btn btn-primary btn-block" disabled={submitting} type="submit">{submitting ? 'Submitting…' : 'Submit & Teach GraphRAG →'}</button>
            </form>
          </div>
        )}

        {(incident.status === 'resolved' || incident.status === 'closed') && (
          <div className="card" style={{ padding: 14, marginTop: 12, borderColor: 'var(--status-good)' }}>
            <div className="section-title" style={{ marginTop: 0 }}>Resolution</div>
            <div className="summary-row">
              <div className="summary-stat"><div className="l">Resolved by</div><div className="v">{incident.resolved_by}</div></div>
              <div className="summary-stat"><div className="l">Resolved at</div><div className="v">{incident.resolved_at ? new Date(incident.resolved_at).toLocaleString() : '—'}</div></div>
              {incident.resolved_at && <div className="summary-stat"><div className="l">Time to resolve</div><div className="v">{(() => { const h = (new Date(incident.resolved_at) - new Date(incident.created_at)) / 3600000; return h >= 24 ? `${(h / 24).toFixed(1)}d` : `${h.toFixed(1)}h`; })()}</div></div>}
              {incident.csat_score != null && <div className="summary-stat"><div className="l">CSAT</div><div className="v">{Math.round(incident.csat_score)}%</div></div>}
              {incident.business_impact_value ? <div className="summary-stat"><div className="l">Impact addressed</div><div className="v">{formatMoney(incident.business_impact_value)}</div></div> : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
