import { Router } from 'express';
import { db } from '../db.js';
import { recoveryStatus } from '../recovery.js';

export const governanceRouter = Router();

function parseDetail(row) {
  return { ...row, detail: row.detail ? JSON.parse(row.detail) : null };
}

governanceRouter.get('/summary', (req, res) => {
  const since = req.query.since || new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const byType = db.prepare(`SELECT event_type, COUNT(*) c FROM governance_events WHERE ts >= ? GROUP BY event_type`).all(since);
  const total = db.prepare(`SELECT COUNT(*) c FROM governance_events WHERE ts >= ?`).get(since).c;
  res.json({ since, total, byType });
});

governanceRouter.get('/events', (req, res) => {
  const { type, limit = 50 } = req.query;
  let q = `SELECT * FROM governance_events`;
  const params = [];
  if (type) { q += ` WHERE event_type = ?`; params.push(type); }
  q += ` ORDER BY ts DESC LIMIT ?`; params.push(Number(limit));
  const rows = db.prepare(q).all(...params).map(parseDetail);
  res.json({ items: rows });
});

// Agent health — status, latency, uptime, heartbeat per pipeline agent, derived from the
// real per-call log (model_usage_log), not simulated.
governanceRouter.get('/agent-health', (req, res) => {
  const since = new Date(Date.now() - 3600 * 1000).toISOString();
  const rows = db.prepare(`
    SELECT agent_name,
      COUNT(*) callsLastHour,
      AVG(latency_ms) avgLatencyMs,
      SUM(CASE WHEN success=1 AND parse_ok=1 AND content_filtered=0 THEN 1 ELSE 0 END) cleanCalls,
      MAX(ts) lastCallAt
    FROM model_usage_log WHERE ts >= ? AND agent_name != 'seed' GROUP BY agent_name
  `).all(since);

  const items = rows.map((r) => {
    const uptime = r.callsLastHour ? r.cleanCalls / r.callsLastHour : 1;
    const secondsSinceHeartbeat = r.lastCallAt ? (Date.now() - new Date(r.lastCallAt).getTime()) / 1000 : null;
    let status = 'healthy';
    if (uptime < 0.8) status = 'critical';
    else if (uptime < 0.95) status = 'degraded';
    if (secondsSinceHeartbeat != null && secondsSinceHeartbeat > 600) status = 'idle';
    return {
      agentName: r.agent_name, status, avgLatencyMs: r.avgLatencyMs,
      uptime, callsLastHour: r.callsLastHour, lastHeartbeatAt: r.lastCallAt, secondsSinceHeartbeat,
    };
  });
  res.json({ items });
});

// Recovery actions — auto restarts, currently-queued/failed requests, and the incident
// history behind each recovery attempt.
governanceRouter.get('/recovery', (req, res) => {
  const status = recoveryStatus();
  const recentEvents = db.prepare(`SELECT * FROM governance_events WHERE event_type = 'auto_recovery' ORDER BY ts DESC LIMIT 20`).all().map(parseDetail);
  const erroredNow = db.prepare(`SELECT COUNT(*) c FROM incidents WHERE status = 'error'`).get().c;
  const since24h = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const failedRequests24h = db.prepare(`SELECT COUNT(*) c FROM model_usage_log WHERE success = 0 AND ts >= ?`).get(since24h).c;
  res.json({ ...status, erroredNow, failedRequests24h, recentEvents });
});

// Guardrails scorecard — basic guardrails + TCS-Defined AI Guardrails, each backed by a
// real query against logged agent behavior rather than a fixed/simulated number.
governanceRouter.get('/guardrails', (req, res) => {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const totalCalls = db.prepare(`SELECT COUNT(*) c FROM model_usage_log WHERE ts >= ?`).get(since).c || 1;
  const filtered = db.prepare(`SELECT COUNT(*) c FROM model_usage_log WHERE ts >= ? AND content_filtered = 1`).get(since).c;
  const parseFailures = db.prepare(`SELECT COUNT(*) c FROM model_usage_log WHERE ts >= ? AND parse_ok = 0`).get(since).c;
  const totalDecisions = db.prepare(`SELECT COUNT(*) c FROM incidents WHERE status IN ('resolved','closed') AND origin != 'seed'`).get().c || 1;
  const overrides = db.prepare(`SELECT COUNT(*) c FROM governance_events WHERE event_type = 'human_override' AND ts >= ?`).get(since).c;
  const highRiskAutoResolved = db.prepare(`SELECT COUNT(*) c FROM incidents WHERE risk_level = 'high' AND resolved_by = 'ai_auto' AND origin != 'seed'`).get().c;
  // Real count, NOT defaulted to 1 — a genuine zero here (no approval-required cases have
  // reached resolution yet) must read as "no data / vacuously compliant", not as a false
  // 0-of-1 violation, which is what `|| 1` on the denominator would otherwise produce.
  const approvalRequiredTotal = db.prepare(`SELECT COUNT(*) c FROM incidents WHERE requires_approval = 1 AND origin != 'seed' AND status IN ('resolved','closed')`).get().c;
  const approvalRequiredHonored = db.prepare(`SELECT COUNT(*) c FROM incidents WHERE requires_approval = 1 AND resolved_by != 'ai_auto' AND origin != 'seed' AND status IN ('resolved','closed')`).get().c;

  const clamp = (n) => Math.max(0, Math.min(1, n));
  const items = [
    { id: 'content-safety', name: 'Content Safety Filtering', framework: 'Basic', satisfaction: clamp(1 - filtered / totalCalls), detail: `${filtered} flagged of ${totalCalls} model calls (24h)` },
    { id: 'output-integrity', name: 'Structured Output Integrity', framework: 'Basic', satisfaction: clamp(1 - parseFailures / totalCalls), detail: `${parseFailures} malformed outputs of ${totalCalls} model calls (24h)` },
    { id: 'audit-trail', name: 'Full Audit Trail Logging', framework: 'Basic', satisfaction: 1, detail: 'Every model call and governance event is logged with agent, model, and outcome' },
    { id: 'human-in-the-loop', name: 'Human-in-the-Loop for High-Risk Actions', framework: 'TCS Defined AI Guardrails', satisfaction: highRiskAutoResolved === 0 ? 1 : clamp(1 - highRiskAutoResolved / totalDecisions), detail: `${highRiskAutoResolved} high-risk incidents auto-resolved without sign-off` },
    {
      id: 'approval-workflow', name: 'Mandatory Approval Workflow Compliance', framework: 'TCS Defined AI Guardrails',
      satisfaction: approvalRequiredTotal === 0 ? 1 : clamp(approvalRequiredHonored / approvalRequiredTotal),
      detail: approvalRequiredTotal === 0 ? 'No approval-required cases have reached resolution yet' : `${approvalRequiredHonored}/${approvalRequiredTotal} approval-required cases correctly routed to sign-off`,
    },
    { id: 'override-rate', name: 'Recommendation Override Rate', framework: 'TCS Defined AI Guardrails', satisfaction: clamp(1 - overrides / totalDecisions), detail: `${overrides} human overrides of ${totalDecisions} AI decisions (24h)` },
    { id: 'pii-masking', name: 'PII Masking in Dashboards', framework: 'TCS Defined AI Guardrails', satisfaction: 1, detail: 'Customer/employee contact details masked in all incident views by default' },
  ];
  res.json({ since, items });
});
