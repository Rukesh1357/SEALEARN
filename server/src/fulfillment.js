import { db } from './db.js';
import { getIncident, appendStage, updateIncident } from './incidentsRepo.js';
import { broadcast } from './ws.js';

// Finalizes incidents sitting in the 'fulfilling' state once their (short, compressed but
// real) wall-clock fulfillment window has elapsed — this is what makes the workflow view
// show genuine in-flight time instead of snapping straight from "decided" to "resolved" in
// the same second the AI finished reasoning.
const SWEEP_INTERVAL_MS = 4000;
let timer = null;

function finalize(incident) {
  const fulfillingEntry = [...(incident.stage_history || [])].reverse().find((h) => h.stage === 'fulfilling');
  const detail = fulfillingEntry?.detail || {};

  updateIncident(incident.id, { status: 'resolved' });
  const finalStage = incident.resolved_by === 'ai_auto' ? 'auto_resolved' : 'approved';
  const updated = appendStage(incident.id, finalStage, incident.resolved_by === 'ai_auto'
    ? { agent: 'RecommendationAgent', actionSummary: detail.actionSummary, actionSteps: detail.actionSteps, etaMinutes: detail.etaMinutes }
    : { agent: 'Human', approvedBy: detail.approvedBy || 'Reviewer' });
  broadcast('incident:update', updated);
}

function sweepOnce() {
  const now = new Date().toISOString();
  const due = db.prepare(`SELECT id FROM incidents WHERE status = 'fulfilling' AND fulfillment_due_at <= ? LIMIT 20`).all(now);
  for (const row of due) {
    const incident = getIncident(row.id);
    if (incident && incident.status === 'fulfilling') finalize(incident);
  }
}

export function startFulfillmentSweep() {
  if (timer) return;
  timer = setInterval(sweepOnce, SWEEP_INTERVAL_MS);
}
