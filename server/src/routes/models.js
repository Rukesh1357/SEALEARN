import { Router } from 'express';
import { db } from '../db.js';
import { MODELS, ROLE_LABELS } from '../config.js';

export const modelsRouter = Router();

// Approximate published per-1K-token list rates for the underlying model families this
// deployment maps to — used to give the Model Performance panel a realistic, order-of-
// magnitude cost figure. Labeled "estimated" everywhere it's surfaced since actual billing
// depends on the enterprise agreement, not these public list prices.
const COST_PER_1K = [
  { test: /gpt-4\.1-mini/i, prompt: 0.0004, completion: 0.0016 },
  { test: /gpt-4\.1/i, prompt: 0.002, completion: 0.008 },
  { test: /gpt-35-turbo|gpt-3\.5/i, prompt: 0.0005, completion: 0.0015 },
  { test: /text-embedding/i, prompt: 0.00013, completion: 0 },
  { test: /whisper/i, prompt: 0, completion: 0 },
];
function costRateFor(modelId) {
  return COST_PER_1K.find((c) => c.test.test(modelId)) || { prompt: 0.001, completion: 0.002 };
}
function estimateCostUsd(modelId, promptTokens, completionTokens) {
  const rate = costRateFor(modelId);
  return ((promptTokens || 0) / 1000) * rate.prompt + ((completionTokens || 0) / 1000) * rate.completion;
}

modelsRouter.get('/', (req, res) => {
  const roles = Object.entries(MODELS).map(([role, modelId]) => ({ role, modelId, label: ROLE_LABELS[role] || role }));
  res.json({ roles });
});

modelsRouter.get('/usage', (req, res) => {
  const { range = 'monthly', from, to } = req.query;
  const clauses = [];
  const params = [];
  if (from) { clauses.push('ts >= ?'); params.push(from); }
  if (to) { clauses.push('ts <= ?'); params.push(to); }
  const clause = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

  // "Success" means the call actually returned a clean, usable, policy-compliant result —
  // not just an HTTP 200. A call that succeeded at the transport level but returned
  // unparseable JSON or tripped a content filter is not a real success.
  const SUCCESS_EXPR = `(success=1 AND parse_ok=1 AND content_filtered=0)`;

  const byModel = db.prepare(`
    SELECT model_id,
      COUNT(*) calls,
      SUM(CASE WHEN ${SUCCESS_EXPR} THEN 1 ELSE 0 END) successCalls,
      SUM(CASE WHEN NOT ${SUCCESS_EXPR} THEN 1 ELSE 0 END) failedCalls,
      SUM(CASE WHEN retry_attempt > 0 THEN 1 ELSE 0 END) retriedCalls,
      AVG(latency_ms) avgLatencyMs,
      MAX(latency_ms) maxLatencyMs,
      MIN(latency_ms) minLatencyMs,
      SUM(total_tokens) totalTokens,
      SUM(prompt_tokens) promptTokens,
      SUM(completion_tokens) completionTokens
    FROM model_usage_log ${clause}
    GROUP BY model_id ORDER BY calls DESC
  `).all(...params).map((m) => ({ ...m, estimatedCostUsd: estimateCostUsd(m.model_id, m.promptTokens, m.completionTokens) }));

  const byAgent = db.prepare(`
    SELECT agent_name, model_id, COUNT(*) calls, AVG(latency_ms) avgLatencyMs,
      SUM(CASE WHEN ${SUCCESS_EXPR} THEN 1 ELSE 0 END) successCalls
    FROM model_usage_log ${clause}
    GROUP BY agent_name, model_id ORDER BY calls DESC
  `).all(...params);

  const totals = db.prepare(`
    SELECT COUNT(*) totalCalls, AVG(latency_ms) avgLatencyMs,
      SUM(total_tokens) totalTokens,
      SUM(CASE WHEN ${SUCCESS_EXPR} THEN 1 ELSE 0 END) successCalls,
      SUM(CASE WHEN NOT ${SUCCESS_EXPR} THEN 1 ELSE 0 END) failedCalls,
      SUM(CASE WHEN retry_attempt > 0 THEN 1 ELSE 0 END) retriedCalls,
      SUM(CASE WHEN parse_ok=0 THEN 1 ELSE 0 END) parseFailures,
      SUM(CASE WHEN content_filtered=1 THEN 1 ELSE 0 END) policyViolations
    FROM model_usage_log ${clause}
  `).get(...params);

  totals.estimatedCostUsd = byModel.reduce((s, m) => s + m.estimatedCostUsd, 0);
  totals.avgDecisionConfidence = db.prepare(`
    SELECT AVG(confidence_score) v FROM incidents WHERE origin != 'seed' AND confidence_score IS NOT NULL
  `).get().v;
  const since5m = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  totals.throughputPerMin = (db.prepare(`SELECT COUNT(*) c FROM model_usage_log WHERE ts >= ?`).get(since5m).c) / 5;

  res.json({ byModel, byAgent, totals });
});

modelsRouter.get('/usage/timeseries', (req, res) => {
  const { granularity = 'hour' } = req.query;
  const expr = granularity === 'day' ? `substr(ts,1,10)` : `substr(ts,1,13)`;
  const rows = db.prepare(`
    SELECT ${expr} bucket, model_id, COUNT(*) calls, AVG(latency_ms) avgLatencyMs,
      SUM(CASE WHEN success=0 THEN 1 ELSE 0 END) errors
    FROM model_usage_log
    GROUP BY bucket, model_id ORDER BY bucket
  `).all();
  res.json({ items: rows });
});

modelsRouter.get('/health', (req, res) => {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const rows = db.prepare(`
    SELECT model_id,
      COUNT(*) callsLastHour,
      AVG(latency_ms) avgLatencyMs,
      SUM(CASE WHEN NOT (success=1 AND parse_ok=1 AND content_filtered=0) THEN 1 ELSE 0 END) errorsLastHour,
      MAX(ts) lastCallAt
    FROM model_usage_log
    WHERE ts >= ?
    GROUP BY model_id
  `).all(since);

  const health = rows.map((r) => {
    const errorRate = r.callsLastHour ? r.errorsLastHour / r.callsLastHour : 0;
    let status = 'healthy';
    if (errorRate > 0.2) status = 'critical';
    else if (errorRate > 0.05 || r.avgLatencyMs > 8000) status = 'degraded';
    return { ...r, errorRate, status };
  });

  // Include configured models with no recent traffic as idle/healthy
  const seen = new Set(health.map((h) => h.model_id));
  for (const modelId of new Set(Object.values(MODELS))) {
    if (!seen.has(modelId)) {
      health.push({ model_id: modelId, callsLastHour: 0, avgLatencyMs: null, errorsLastHour: 0, lastCallAt: null, errorRate: 0, status: 'idle' });
    }
  }
  res.json({ items: health });
});

const ISSUE_PATTERNS = [
  { test: /401|unauthoriz|invalid.*api.?key|malformed api key/i, issue: 'Authentication failure', fix: 'The API key is invalid, expired, or malformed. Verify GENAI_API_KEY in server/.env matches an active key in the GenAI Lab console.' },
  { test: /429|rate.?limit|too many requests/i, issue: 'Rate limit exceeded', fix: 'This model is being called faster than its quota allows. Reduce concurrent requests or request a higher rate limit for this deployment.' },
  { test: /abort|timeout|timed out|etimedout/i, issue: 'Request timeout', fix: 'The model endpoint took too long to respond. Check network connectivity to the GenAI Lab, or the endpoint may be overloaded — retry or fail over to a backup model.' },
  { test: /404|not found|deployment/i, issue: 'Deployment not found', fix: 'The model/deployment name may be wrong or disabled. Verify the exact deployment name configured in server/.env against the GenAI Lab model catalog.' },
  { test: /400|bad request|unsupported|does.*not support/i, issue: 'Unsupported request parameters', fix: 'This model rejected a parameter in the request (e.g. an unsupported temperature or option). Check the agent code calling this model for parameters it doesn\'t accept.' },
  { test: /500|502|503|server error|internal error/i, issue: 'Upstream server error', fix: 'The model provider is experiencing an outage or instability. Wait and retry, or temporarily route traffic to a backup model.' },
];

modelsRouter.get('/diagnosis', (req, res) => {
  const { modelId } = req.query;
  if (!modelId) return res.status(400).json({ error: 'modelId is required' });

  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const summary = db.prepare(`
    SELECT COUNT(*) callsLastHour, SUM(CASE WHEN success=0 THEN 1 ELSE 0 END) errorsLastHour, AVG(latency_ms) avgLatencyMs
    FROM model_usage_log WHERE model_id = ? AND ts >= ?
  `).get(modelId, since);

  const recentErrors = db.prepare(`
    SELECT ts, agent_name, purpose, latency_ms, error_text FROM model_usage_log
    WHERE model_id = ? AND success = 0 ORDER BY ts DESC LIMIT 10
  `).all(modelId);

  const errorRate = summary.callsLastHour ? summary.errorsLastHour / summary.callsLastHour : 0;
  let status = 'healthy';
  if (errorRate > 0.2) status = 'critical';
  else if (errorRate > 0.05 || summary.avgLatencyMs > 8000) status = 'degraded';

  const matched = new Map();
  for (const e of recentErrors) {
    const pattern = ISSUE_PATTERNS.find((p) => p.test.test(e.error_text || ''));
    const key = pattern ? pattern.issue : 'Unrecognized error';
    if (!matched.has(key)) matched.set(key, { issue: key, fix: pattern?.fix || 'Review the raw error text below and check the model provider\'s status page.', count: 0, example: e.error_text });
    matched.get(key).count += 1;
  }
  if (summary.avgLatencyMs > 8000 && matched.size === 0) {
    matched.set('High latency', { issue: 'High latency', fix: 'Calls are succeeding but slowly (>8s avg). The model may be under load — consider a faster model for latency-sensitive agents.', count: summary.callsLastHour, example: null });
  }

  res.json({
    modelId,
    status,
    errorRate,
    callsLastHour: summary.callsLastHour,
    errorsLastHour: summary.errorsLastHour,
    avgLatencyMs: summary.avgLatencyMs,
    diagnoses: [...matched.values()],
    recentErrors,
  });
});

modelsRouter.get('/recent-calls', (req, res) => {
  const rows = db.prepare(`SELECT * FROM model_usage_log ORDER BY ts DESC LIMIT 50`).all();
  res.json({ items: rows });
});
