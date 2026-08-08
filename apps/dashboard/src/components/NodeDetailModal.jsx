import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { CategoryBadge, RiskBadge, StatusBadge, formatMoney, formatPct, timeAgo } from './shared.jsx';

export default function NodeDetailModal({ nodeId, onClose, onOpenIncident }) {
  const [node, setNode] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([api.graphNode(nodeId), api.graphNodeIncidents(nodeId)])
      .then(([n, inc]) => { setNode(n); setIncidents(inc.items); })
      .finally(() => setLoading(false));
  }, [nodeId]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        {loading || !node ? (
          <div className="spinner" />
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <CategoryBadge category={node.category} />
                  <RiskBadge risk={node.risk_level} />
                </div>
                <div style={{ fontSize: 17, fontWeight: 800 }}>{node.title}</div>
              </div>
              <button className="drawer-close" onClick={onClose}>✕</button>
            </div>

            <div className="node-meta-row" style={{ marginTop: 12 }}>
              <span>Recurrence: <b>{node.recurrence_count}×</b></span>
              <span>Confidence: <b>{formatPct(node.confidence_score)}</b></span>
              <span>Success/Fail: <b>{node.success_count}/{node.failure_count}</b></span>
              <span>Business impact: <b>{formatMoney(node.business_impact_value)}</b></span>
            </div>

            <div className="section-title">Root Cause</div>
            <div className="text-sm">{node.root_cause}</div>
            <div className="section-title">Fix</div>
            <div className="text-sm">{node.fix_text}</div>
            <div className="section-title">Standard Operating Procedure</div>
            <div className="text-sm">{node.sop_text}</div>
            {node.prevention_action && (
              <>
                <div className="section-title">🛡 Prevention Action (Non-Recurrence)</div>
                <div className="text-sm" style={{ color: 'var(--status-good)' }}>{node.prevention_action}</div>
              </>
            )}

            <a className="btn btn-primary" style={{ marginTop: 14, pointerEvents: node.sop_text ? 'auto' : 'none', opacity: node.sop_text ? 1 : 0.5 }}
              href={api.graphNodeSopPdfUrl(nodeId)} download>
              ⬇ Download SOP PDF
            </a>

            <div className="section-title">Linked Incidents ({incidents.length})</div>
            {incidents.length === 0 && <div className="text-sm text-muted">No individually-linked live incidents yet — this pattern's recurrence count reflects historical seed data.</div>}
            {incidents.map((i) => (
              <div key={i.incident_id} className="list-row" onClick={() => { onOpenIncident?.(i.incident_id); onClose(); }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{i.title}</div>
                  <div className="text-muted text-sm">{i.brand || 'N/A'} · {i.channel} · {timeAgo(i.matched_at)}</div>
                </div>
                <StatusBadge status={i.status} />
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
