import { v4 as uuid } from 'uuid';
import { db } from '../db.js';
import { getNode, cosineSim } from '../graphrag/store.js';
import { recordGovernanceEvent } from '../governance.js';

// Archetype pairs that are known, by design, to share a root cause even though they
// surface on completely different channels and look unrelated on the surface — e.g. a
// customer-facing "can't log in" complaint and an internal "AD server down" incident.
// This is the deterministic half of correlation detection: it guarantees the platform
// recognizes textbook cross-channel patterns even when embedding similarity is noisy.
// The embedding-similarity check below is the generalizing half, so correlation isn't
// limited to a hand-curated list as new archetypes are added over time.
export const ROOT_CAUSE_LINKS = {
  'cc-login-password-issue': ['if-ad-server-down'],
  'if-ad-server-down': ['cc-login-password-issue'],
};

const CORRELATION_WINDOW_MINUTES = 45;
const EMBEDDING_SIMILARITY_THRESHOLD = 0.72;

function sharedRootCauseText(currentNode, candidateNode) {
  if (currentNode.category === 'internal_failure') return currentNode.root_cause;
  if (candidateNode.category === 'internal_failure') return candidateNode.root_cause;
  return currentNode.root_cause || candidateNode.root_cause;
}

// Looks across every other channel (not just the incident's own) for recently-received
// incidents that are plausibly caused by the same underlying failure, so the platform can
// tell the Recommendation Agent "these aren't N separate problems, they're one problem
// showing up in N places."
export function findCorrelations(incident, analysis) {
  if (!analysis.matched || !analysis.node) return [];

  const windowStart = new Date(Date.now() - CORRELATION_WINDOW_MINUTES * 60 * 1000).toISOString();
  const candidates = db.prepare(`
    SELECT id, title, channel, category, archetype_id, matched_node_id, created_at
    FROM incidents
    WHERE id != ? AND channel != ? AND matched_node_id IS NOT NULL
      AND created_at >= ? AND status NOT IN ('new', 'reconstructing', 'analyzing')
    ORDER BY created_at DESC LIMIT 25
  `).all(incident.id, incident.channel, windowStart);

  const currentNode = analysis.node;
  const found = [];

  for (const cand of candidates) {
    const candNode = getNode(cand.matched_node_id);
    if (!candNode) continue;

    const isKnownLink = (ROOT_CAUSE_LINKS[incident.archetype_id] || []).includes(cand.archetype_id);
    const similarity = cosineSim(currentNode.embeddingVec, candNode.embeddingVec);
    if (!isKnownLink && similarity < EMBEDDING_SIMILARITY_THRESHOLD) continue;

    const rootCause = sharedRootCauseText(currentNode, candNode);
    found.push({
      relatedIncidentId: cand.id,
      relatedTitle: cand.title,
      relatedChannel: cand.channel,
      relatedCategory: cand.category,
      relatedArchetypeId: cand.archetype_id,
      confidence: Number((isKnownLink ? Math.max(0.9, similarity) : similarity).toFixed(3)),
      viaKnownLink: isKnownLink,
      reason: rootCause
        ? `Same root cause as a ${cand.channel} ${cand.category === 'internal_failure' ? 'incident' : 'complaint'} reported ${timeAgoLabel(cand.created_at)}: ${rootCause}`
        : `High-similarity match with a ${cand.channel} record reported ${timeAgoLabel(cand.created_at)} — likely the same underlying failure.`,
    });
  }

  return found;
}

function timeAgoLabel(iso) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'moments ago';
  if (mins === 1) return '1 minute ago';
  if (mins < 60) return `${mins} minutes ago`;
  return `${Math.round(mins / 60)}h ago`;
}

// Persists correlations into the learning memory: a durable `correlations` table (queryable
// by archetype pair, so the pattern itself — not just this one incident pair — becomes part
// of the ledger) plus a governance event for the audit/history trail, plus denormalized
// fields on both incident records so the UI can show "linked to N other incidents" inline.
export function recordCorrelations(incident, correlations) {
  if (!correlations.length) return;
  const now = new Date().toISOString();

  const insertCorrelation = db.prepare(`
    INSERT INTO correlations (id, primary_incident_id, related_incident_id, primary_archetype_id, related_archetype_id, reason, confidence, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const relatedIds = [];
  for (const c of correlations) {
    insertCorrelation.run(uuid(), incident.id, c.relatedIncidentId, incident.archetype_id || null, c.relatedArchetypeId || null, c.reason, c.confidence, now);
    recordGovernanceEvent({
      eventType: 'correlation_detected', agentName: 'AnalysisAgent', incidentId: incident.id, category: incident.category,
      detail: { relatedIncidentId: c.relatedIncidentId, relatedChannel: c.relatedChannel, confidence: c.confidence, reason: c.reason },
    });
    relatedIds.push(c.relatedIncidentId);

    // Bidirectional: the earlier incident should also show this link when its own detail view is opened.
    const relatedRow = db.prepare(`SELECT correlated_incident_ids FROM incidents WHERE id = ?`).get(c.relatedIncidentId);
    if (relatedRow) {
      const existing = JSON.parse(relatedRow.correlated_incident_ids || '[]');
      if (!existing.includes(incident.id)) {
        existing.push(incident.id);
        db.prepare(`UPDATE incidents SET correlated_incident_ids = ?, correlation_reason = COALESCE(correlation_reason, ?) WHERE id = ?`)
          .run(JSON.stringify(existing), `Same root cause as a ${incident.channel} record reported around the same time.`, c.relatedIncidentId);
      }
    }
  }

  const priorRow = db.prepare(`SELECT correlated_incident_ids FROM incidents WHERE id = ?`).get(incident.id);
  const priorIds = JSON.parse(priorRow?.correlated_incident_ids || '[]');
  const mergedIds = [...new Set([...priorIds, ...relatedIds])];
  db.prepare(`UPDATE incidents SET correlated_incident_ids = ?, correlation_reason = ? WHERE id = ?`)
    .run(JSON.stringify(mergedIds), correlations[0].reason, incident.id);
}
