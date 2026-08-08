export const API_BASE = 'http://localhost:4000';

async function req(path) {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}
function qs(params = {}) {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.set(k, v); });
  const s = p.toString();
  return s ? `?${s}` : '';
}

export const api = {
  models: () => req('/api/models'),
  usage: (params) => req(`/api/models/usage${qs(params)}`),
  usageTimeseries: (params) => req(`/api/models/usage/timeseries${qs(params)}`),
  health: () => req('/api/models/health'),
  diagnosis: (modelId) => req(`/api/models/diagnosis${qs({ modelId })}`),
  recentCalls: () => req('/api/models/recent-calls'),

  governanceSummary: (params) => req(`/api/governance/summary${qs(params)}`),
  governanceEvents: (params) => req(`/api/governance/events${qs(params)}`),
  agentHealth: () => req('/api/governance/agent-health'),
  recovery: () => req('/api/governance/recovery'),
  guardrails: () => req('/api/governance/guardrails'),
};
