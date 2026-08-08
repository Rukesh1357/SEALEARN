import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, BarChart, Bar, Cell } from 'recharts';
import { api } from './api.js';

const SERIES = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)', 'var(--series-6)', 'var(--series-7)', 'var(--series-8)'];
const chartTooltipStyle = { background: 'var(--surface-3)', border: '1px solid var(--border-strong)', borderRadius: 8, fontSize: 12 };

function shortModel(id) {
  return id.replace('azure/genailab-maas-', '').replace('azure_ai/genailab-maas-', '').replace('genailab-maas-', '');
}
function timeAgo(iso) {
  if (!iso) return 'never';
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}
function fmtLatency(ms) {
  if (ms === null || ms === undefined) return '—';
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${Math.round(ms)}ms`;
}
function fmtPct(v) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return `${(v * 100).toFixed(1)}%`;
}
function fmtCost(v) {
  if (v === null || v === undefined) return '—';
  return `$${v.toFixed(v < 1 ? 4 : 2)}`;
}
function truncateErr(s) {
  if (!s) return '';
  return s.length > 160 ? `${s.slice(0, 160)}…` : s;
}

function Kpi({ label, value, icon, color, sub }) {
  return (
    <div className="card kpi-tile">
      <div className="kpi-icon" style={{ background: `${color}22`, color }}>{icon}</div>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {sub && <div className="text-sm text-muted" style={{ marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function HealthChip({ status }) {
  const icons = { healthy: '●', degraded: '▲', critical: '✕', idle: '○' };
  return <span className={`status-chip ${status}`}>{icons[status] || '●'} {status}</span>;
}

function SectionHeader({ icon, title, subtitle }) {
  return (
    <div className="card-header" style={{ marginBottom: 4 }}>
      <div>
        <div className="card-title" style={{ fontSize: 16 }}>{icon} {title}</div>
        <div className="card-subtitle">{subtitle}</div>
      </div>
    </div>
  );
}

function GuardrailBar({ g }) {
  const pct = Math.round((g.satisfaction ?? 0) * 100);
  const color = pct >= 90 ? 'var(--status-good)' : pct >= 70 ? 'var(--status-warning)' : 'var(--status-critical)';
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 3 }}>
        <span><b>{g.name}</b> <span className="badge" style={{ marginLeft: 6 }}>{g.framework}</span></span>
        <span style={{ fontWeight: 700, color }}>{pct}%</span>
      </div>
      <div style={{ height: 6, borderRadius: 4, background: 'var(--surface-2)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 4 }} />
      </div>
      <div className="text-muted text-sm" style={{ marginTop: 3 }}>{g.detail}</div>
    </div>
  );
}

const EVENT_LABELS = {
  correlation_detected: 'Cross-Channel Correlation Detected',
  policy_violation: 'Policy Violation (Content Filter)',
  output_parse_failure: 'Output Parse Failure',
  human_override: 'Human Override',
  auto_recovery: 'Auto-Recovery Attempt',
  retry_exhausted: 'Retries Exhausted',
};

export default function App() {
  const [roles, setRoles] = useState([]);
  const [usage, setUsage] = useState(null);
  const [health, setHealth] = useState([]);
  const [timeseries, setTimeseries] = useState([]);
  const [recent, setRecent] = useState([]);
  const [agentHealth, setAgentHealth] = useState([]);
  const [guardrails, setGuardrails] = useState([]);
  const [governanceSummary, setGovernanceSummary] = useState(null);
  const [governanceEvents, setGovernanceEvents] = useState([]);
  const [recovery, setRecovery] = useState(null);
  const [lastRefresh, setLastRefresh] = useState(Date.now());
  const [selectedRole, setSelectedRole] = useState(null);
  const [diagnosis, setDiagnosis] = useState(null);

  useEffect(() => {
    if (!selectedRole?.modelId) { setDiagnosis(null); return; }
    setDiagnosis(null);
    api.diagnosis(selectedRole.modelId).then(setDiagnosis).catch(() => {});
  }, [selectedRole]);

  const load = useCallback(async () => {
    const [r, u, h, ts, rc, ah, gr, gs, ge, rec] = await Promise.all([
      api.models(),
      api.usage({}),
      api.health(),
      api.usageTimeseries({ granularity: 'hour' }),
      api.recentCalls(),
      api.agentHealth(),
      api.guardrails(),
      api.governanceSummary({}),
      api.governanceEvents({ limit: 25 }),
      api.recovery(),
    ]);
    setRoles(r.roles);
    setUsage(u);
    setHealth(h.items);
    setTimeseries(ts.items);
    setRecent(rc.items);
    setAgentHealth(ah.items);
    setGuardrails(gr.items);
    setGovernanceSummary(gs);
    setGovernanceEvents(ge.items);
    setRecovery(rec);
    setLastRefresh(Date.now());
  }, []);

  useEffect(() => {
    load().catch(console.error);
    const t = setInterval(() => load().catch(console.error), 8000);
    return () => clearInterval(t);
  }, [load]);

  // Multiple agent roles can share the same underlying model deployment — group them
  // into one card instead of showing identical duplicate cards per role.
  const uniqueModels = useMemo(() => {
    const byModel = new Map();
    for (const r of roles) {
      if (!byModel.has(r.modelId)) byModel.set(r.modelId, { modelId: r.modelId, labels: [] });
      byModel.get(r.modelId).labels.push(r.label);
    }
    return [...byModel.values()];
  }, [roles]);

  const pivotedTimeseries = useMemo(() => {
    const buckets = {};
    const models = new Set();
    for (const row of timeseries) {
      models.add(row.model_id);
      if (!buckets[row.bucket]) buckets[row.bucket] = { bucket: row.bucket };
      buckets[row.bucket][row.model_id] = row.calls;
    }
    return { data: Object.values(buckets).sort((a, b) => a.bucket.localeCompare(b.bucket)), models: [...models] };
  }, [timeseries]);

  const totals = usage?.totals;
  const successRate = totals?.totalCalls ? totals.successCalls / totals.totalCalls : null;

  const eventCount = (type) => governanceSummary?.byType?.find((b) => b.event_type === type)?.c || 0;
  const totalGovernanceEvents = governanceSummary?.total || 0;
  const hallucinationRate = totals?.totalCalls ? (totals.parseFailures || 0) / totals.totalCalls : null;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">S</div>
          <div>
            <div className="sealearn-title">SEALEARN</div>
            <div className="sealearn-sub">service evidence &amp; analysis · learning for enterprise assurance, recovery &amp; non-recurrence</div>
          </div>
        </div>
        <div style={{ flex: 1 }} />
        <div className="text-sm text-muted">Auto-refreshing · updated {timeAgo(new Date(lastRefresh).toISOString())}</div>
        <a className="btn btn-sm" href="http://localhost:5174" target="_blank" rel="noreferrer">AI Dashboard ↗</a>
        <a className="btn btn-sm" href="http://localhost:5176" target="_blank" rel="noreferrer">Data Generator ↗</a>
      </header>

      <main className="main">
        <div className="grid grid-kpi" style={{ marginBottom: 20 }}>
          <Kpi label="Total Model Calls" value={totals?.totalCalls?.toLocaleString() ?? '—'} icon="⚙️" color="var(--series-1)" />
          <Kpi label="Avg Latency" value={fmtLatency(totals?.avgLatencyMs)} icon="⏱" color="var(--series-4)" />
          <Kpi label="Success Rate" value={successRate !== null ? fmtPct(successRate) : '—'} icon="✅" color="var(--series-3)" sub={totals ? `${totals.retriedCalls || 0} retried` : null} />
          <Kpi label="Estimated Cost" value={fmtCost(totals?.estimatedCostUsd)} icon="💵" color="var(--series-6)" />
        </div>

        {/* ---------------- SECTION 1: AGENT HEALTH ---------------- */}
        <div className="card" style={{ marginBottom: 16 }}>
          <SectionHeader icon="🩺" title="Agent Health" subtitle="Status, latency, uptime & heartbeat for every AI agent in the pipeline — live from the last hour of traffic" />
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
            {agentHealth.map((a) => (
              <div className="model-card" key={a.agentName}>
                <div className="model-card-head">
                  <div>
                    <div className="model-name">{a.agentName}</div>
                    <div className="model-role">Heartbeat {timeAgo(a.lastHeartbeatAt)}</div>
                  </div>
                  <HealthChip status={a.status} />
                </div>
                <div className="model-stat-row">
                  <div className="model-stat"><div className="v">{fmtPct(a.uptime)}</div><div className="l">Uptime</div></div>
                  <div className="model-stat"><div className="v">{fmtLatency(a.avgLatencyMs)}</div><div className="l">Avg latency</div></div>
                  <div className="model-stat"><div className="v">{a.callsLastHour}</div><div className="l">Calls / hr</div></div>
                </div>
              </div>
            ))}
            {agentHealth.length === 0 && <div className="empty-state">No agent activity logged yet.</div>}
          </div>

          <hr className="hr" />
          <div className="section-title" style={{ marginTop: 0 }}>🛡 Guardrails Monitoring — Basic &amp; TCS Defined AI Guardrails</div>
          <div className="grid grid-2" style={{ gap: '4px 24px' }}>
            {guardrails.map((g) => <GuardrailBar g={g} key={g.id} />)}
          </div>
        </div>

        {/* ---------------- SECTION 2: MODEL PERFORMANCE ---------------- */}
        <div className="card" style={{ marginBottom: 16 }}>
          <SectionHeader icon="📊" title="Model Performance" subtitle="Token usage, cost, decision confidence & throughput across all deployed models" />
          <div className="grid grid-kpi" style={{ marginBottom: 14 }}>
            <Kpi label="Total Tokens" value={totals?.totalTokens?.toLocaleString() ?? '—'} icon="🔤" color="var(--series-7)" />
            <Kpi label="Avg Decision Confidence" value={fmtPct(totals?.avgDecisionConfidence)} icon="🎯" color="var(--series-2)" />
            <Kpi label="Throughput" value={totals?.throughputPerMin != null ? `${totals.throughputPerMin.toFixed(1)}/min` : '—'} icon="🚀" color="var(--series-5)" />
            <Kpi label="Estimated Cost" value={fmtCost(totals?.estimatedCostUsd)} icon="💵" color="var(--series-6)" />
          </div>

          <div className="grid grid-2" style={{ marginBottom: 16 }}>
            <div>
              <div className="text-sm" style={{ fontWeight: 700, marginBottom: 8 }}>Call Volume Over Time</div>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={pivotedTimeseries.data} margin={{ left: 4, right: 12 }}>
                  <CartesianGrid stroke="var(--gridline)" vertical={false} />
                  <XAxis dataKey="bucket" stroke="var(--muted)" fontSize={10} tickLine={false} axisLine={{ stroke: 'var(--baseline)' }} />
                  <YAxis stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={chartTooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11 }} formatter={(v) => shortModel(v)} />
                  {pivotedTimeseries.models.map((m, i) => (
                    <Line key={m} type="monotone" dataKey={m} name={m} stroke={SERIES[i % SERIES.length]} strokeWidth={2} dot={false} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div>
              <div className="text-sm" style={{ fontWeight: 700, marginBottom: 8 }}>Calls by Model</div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={usage?.byModel?.map((m) => ({ ...m, name: shortModel(m.model_id) })) || []} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid stroke="var(--gridline)" horizontal={false} />
                  <XAxis type="number" stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={{ stroke: 'var(--baseline)' }} />
                  <YAxis type="category" dataKey="name" stroke="var(--muted)" fontSize={10.5} width={150} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={chartTooltipStyle} />
                  <Bar dataKey="calls" radius={[0, 4, 4, 0]}>
                    {(usage?.byModel || []).map((_, i) => <Cell key={i} fill={SERIES[i % SERIES.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <table className="table">
            <thead>
              <tr><th>Model</th><th>Calls</th><th>Success</th><th>Failed</th><th>Retried</th><th>Avg Latency</th><th>Tokens</th><th>Est. Cost</th></tr>
            </thead>
            <tbody>
              {(usage?.byModel || []).map((m) => (
                <tr key={m.model_id} style={{ cursor: 'pointer' }} onClick={() => setSelectedRole({ role: 'model', modelId: m.model_id, label: shortModel(m.model_id) })}>
                  <td>{shortModel(m.model_id)}</td>
                  <td>{m.calls}</td>
                  <td style={{ color: 'var(--status-good)' }}>{m.successCalls}</td>
                  <td style={{ color: m.failedCalls ? 'var(--status-critical)' : 'inherit' }}>{m.failedCalls}</td>
                  <td>{m.retriedCalls || 0}</td>
                  <td>{fmtLatency(m.avgLatencyMs)}</td>
                  <td>{m.totalTokens?.toLocaleString() ?? 0}</td>
                  <td>{fmtCost(m.estimatedCostUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="grid grid-2" style={{ marginTop: 16 }}>
            <div>
              <div className="text-sm" style={{ fontWeight: 700, marginBottom: 8 }}>Per-Agent Breakdown</div>
              <table className="table">
                <thead><tr><th>Agent</th><th>Model</th><th>Calls</th><th>Avg Latency</th><th>Success</th></tr></thead>
                <tbody>
                  {(usage?.byAgent || []).map((a, i) => (
                    <tr key={i} style={{ cursor: 'pointer' }} onClick={() => setSelectedRole({ role: a.agent_name, modelId: a.model_id, label: a.agent_name })}>
                      <td>{a.agent_name}</td>
                      <td>{shortModel(a.model_id)}</td>
                      <td>{a.calls}</td>
                      <td>{fmtLatency(a.avgLatencyMs)}</td>
                      <td>{a.successCalls}/{a.calls}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <div className="text-sm" style={{ fontWeight: 700, marginBottom: 8 }}>Recent Calls</div>
              <div style={{ maxHeight: 260, overflowY: 'auto' }}>
                <table className="table">
                  <thead><tr><th>Time</th><th>Agent</th><th>Model</th><th>Latency</th><th>Status</th></tr></thead>
                  <tbody>
                    {recent.map((c) => (
                      <tr key={c.id}>
                        <td className="text-sm">{new Date(c.ts).toLocaleTimeString()}</td>
                        <td className="text-sm">{c.agent_name}</td>
                        <td className="text-sm">{shortModel(c.model_id)}</td>
                        <td className="text-sm">{fmtLatency(c.latency_ms)}</td>
                        <td>{c.success && c.parse_ok !== 0 && !c.content_filtered ? <span style={{ color: 'var(--status-good)' }}>OK</span> : <span style={{ color: 'var(--status-critical)' }}>Fail</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* ---------------- SECTION 3: AI GOVERNANCE ---------------- */}
        <div className="card" style={{ marginBottom: 16 }}>
          <SectionHeader icon="⚖️" title="AI Governance" subtitle="Hallucination rate, human overrides & policy violations across the last 24 hours" />
          <div className="grid grid-kpi" style={{ marginBottom: 14 }}>
            <Kpi label="Hallucination Rate" value={fmtPct(hallucinationRate)} icon="🌀" color="var(--status-warning)" sub="malformed / unreliable structured output" />
            <Kpi label="Human Overrides" value={eventCount('human_override')} icon="🧑‍⚖️" color="var(--series-5)" sub="AI recommendations rejected by reviewers" />
            <Kpi label="Policy Violations" value={eventCount('policy_violation')} icon="🚫" color="var(--status-critical)" sub="content-filter flags on model output" />
            <Kpi label="Total Governance Events" value={totalGovernanceEvents} icon="📋" color="var(--series-8)" sub="24h audit trail volume" />
          </div>
          <div className="section-title" style={{ marginTop: 0 }}>Recent Governance Events</div>
          <div style={{ maxHeight: 260, overflowY: 'auto' }}>
            <table className="table">
              <thead><tr><th>Time</th><th>Event</th><th>Agent</th><th>Detail</th></tr></thead>
              <tbody>
                {governanceEvents.length === 0 && <tr><td colSpan={4} className="text-muted text-sm">No governance events logged yet.</td></tr>}
                {governanceEvents.map((e) => (
                  <tr key={e.id}>
                    <td className="text-sm">{new Date(e.ts).toLocaleTimeString()}</td>
                    <td className="text-sm">{EVENT_LABELS[e.event_type] || e.event_type}</td>
                    <td className="text-sm">{e.agent_name || '—'}</td>
                    <td className="text-sm text-muted">{truncateErr(JSON.stringify(e.detail || {}))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* ---------------- SECTION 4: RECOVERY ACTIONS ---------------- */}
        <div className="card">
          <SectionHeader icon="🔄" title="Recovery Actions" subtitle="Self-healing sweep results — auto restarts, failed queued requests & incident history" />
          <div className="grid grid-kpi" style={{ marginBottom: 14 }}>
            <Kpi label="Auto-Restarts (Recovered)" value={recovery?.totalRecoveries ?? '—'} icon="♻️" color="var(--status-good)" />
            <Kpi label="Retry Still Failing" value={recovery?.totalFailedAgain ?? '—'} icon="⚠️" color="var(--status-warning)" />
            <Kpi label="Currently Errored" value={recovery?.erroredNow ?? '—'} icon="🛑" color="var(--status-critical)" />
            <Kpi label="Failed Requests (24h)" value={recovery?.failedRequests24h ?? '—'} icon="📥" color="var(--series-4)" />
          </div>
          <div className="section-title" style={{ marginTop: 0 }}>Recovery Incident History</div>
          <table className="table">
            <thead><tr><th>Time</th><th>Incident</th><th>Category</th><th>Outcome</th></tr></thead>
            <tbody>
              {(recovery?.recentEvents || []).length === 0 && <tr><td colSpan={4} className="text-muted text-sm">No recovery attempts yet — errored incidents are swept automatically every 90s.</td></tr>}
              {(recovery?.recentEvents || []).map((e) => (
                <tr key={e.id}>
                  <td className="text-sm">{new Date(e.ts).toLocaleTimeString()}</td>
                  <td className="text-sm mono">{e.incident_id?.slice(0, 8)}</td>
                  <td className="text-sm">{e.category || '—'}</td>
                  <td className="text-sm" style={{ color: e.detail?.outcome === 'recovered' ? 'var(--status-good)' : 'var(--status-warning)' }}>{e.detail?.outcome || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>

      {selectedRole && (
        <div className="modal-overlay" onClick={() => setSelectedRole(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: 17, fontWeight: 800 }}>{shortModel(selectedRole.modelId)}</div>
                <div className="text-muted text-sm">{selectedRole.label}</div>
              </div>
              <button className="drawer-close" onClick={() => setSelectedRole(null)}>✕</button>
            </div>

            {diagnosis && (diagnosis.status === 'critical' || diagnosis.status === 'degraded') && (
              <div className="card" style={{ padding: 14, marginTop: 12, borderColor: diagnosis.status === 'critical' ? 'var(--status-critical)' : 'var(--status-warning)' }}>
                <div className="section-title" style={{ marginTop: 0 }}>
                  Why it's {diagnosis.status} — {(diagnosis.errorRate * 100).toFixed(0)}% error rate, {diagnosis.callsLastHour} calls/hr
                </div>
                {diagnosis.diagnoses.length === 0 && <div className="text-sm text-muted">No specific error pattern recognized yet — check Recent Calls below for raw details.</div>}
                {diagnosis.diagnoses.map((d, i) => (
                  <div key={i} className="node-card" style={{ marginTop: i === 0 ? 0 : 10 }}>
                    <div className="node-title">{d.issue} <span className="text-muted text-sm">({d.count}×)</span></div>
                    <div className="text-sm" style={{ marginTop: 4 }}><b>How to fix:</b> {d.fix}</div>
                    {d.example && <div className="text-muted text-sm mono" style={{ marginTop: 6 }}>{truncateErr(d.example)}</div>}
                  </div>
                ))}
              </div>
            )}

            <div className="section-title">Recent Calls</div>
            <table className="table">
              <thead><tr><th>Time</th><th>Agent</th><th>Purpose</th><th>Latency</th><th>Status</th></tr></thead>
              <tbody>
                {recent.filter((c) => c.model_id === selectedRole.modelId).length === 0 && (
                  <tr><td colSpan={5} className="text-muted text-sm">No calls for this model in the recent log yet.</td></tr>
                )}
                {recent.filter((c) => c.model_id === selectedRole.modelId).map((c) => (
                  <tr key={c.id}>
                    <td className="text-sm">{new Date(c.ts).toLocaleTimeString()}</td>
                    <td className="text-sm">{c.agent_name}</td>
                    <td className="text-sm">{c.purpose || '—'}</td>
                    <td className="text-sm">{fmtLatency(c.latency_ms)}</td>
                    <td>{c.success ? <span style={{ color: 'var(--status-good)' }}>OK</span> : <span style={{ color: 'var(--status-critical)' }}>Fail</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
