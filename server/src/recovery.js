import { db } from './db.js';
import { processIncident } from './agents/orchestrator.js';
import { recordGovernanceEvent } from './governance.js';
import { broadcast } from './ws.js';

// Self-healing sweep: incidents that ended in 'error' (a transient model/network failure
// mid-pipeline) are automatically re-run through the full orchestrator rather than sitting
// stuck forever. This is the platform's genuine "auto restart" recovery action, not a
// simulated one — it re-invokes the real agent pipeline against the real incident.
const SWEEP_INTERVAL_MS = 90 * 1000;
const MAX_PER_SWEEP = 3;
const MIN_AGE_MS = 20 * 1000; // give a just-failed pipeline a moment before retrying

let timer = null;
const state = { totalRecoveries: 0, totalFailedAgain: 0, lastSweepAt: null };

async function sweepOnce() {
  const cutoff = new Date(Date.now() - MIN_AGE_MS).toISOString();
  const stuck = db.prepare(`
    SELECT id, category FROM incidents WHERE status = 'error' AND updated_at <= ? ORDER BY updated_at ASC LIMIT ?
  `).all(cutoff, MAX_PER_SWEEP);

  for (const row of stuck) {
    try {
      const result = await processIncident(row.id);
      const recovered = result && result.status !== 'error';
      if (recovered) state.totalRecoveries += 1; else state.totalFailedAgain += 1;
      recordGovernanceEvent({
        eventType: 'auto_recovery', agentName: 'Orchestrator', incidentId: row.id, category: row.category,
        detail: { outcome: recovered ? 'recovered' : 'failed_again' },
      });
      broadcast('governance:recovery', { incidentId: row.id, recovered });
    } catch (e) {
      state.totalFailedAgain += 1;
      recordGovernanceEvent({
        eventType: 'auto_recovery', agentName: 'Orchestrator', incidentId: row.id, category: row.category,
        detail: { outcome: 'failed_again', error: e.message },
      });
    }
  }
  state.lastSweepAt = new Date().toISOString();
}

export function startRecoverySweep() {
  if (timer) return;
  timer = setInterval(() => { sweepOnce().catch((e) => console.error('recovery sweep failed', e.message)); }, SWEEP_INTERVAL_MS);
}

export function recoveryStatus() {
  return { ...state, intervalMs: SWEEP_INTERVAL_MS };
}
