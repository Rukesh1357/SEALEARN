export const API_BASE = 'http://localhost:4000';
export const WS_URL = 'ws://localhost:4000/ws';

let authToken = null;
export function setAuthToken(token) {
  authToken = token || null;
}

async function req(path, opts = {}) {
  const headers = opts.body instanceof FormData ? {} : { 'Content-Type': 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const res = await fetch(`${API_BASE}${path}`, { ...opts, headers: { ...headers, ...(opts.headers || {}) } });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(`${res.status} ${text}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}
function qs(params = {}) {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.set(k, v); });
  const s = p.toString();
  return s ? `?${s}` : '';
}

export const api = {
  channels: () => req('/api/incidents/channels'),
  listIncidents: (params) => req(`/api/incidents${qs(params)}`),
  getIncident: (id) => req(`/api/incidents/${id}`),
  approve: (id) => req(`/api/incidents/${id}/approve`, { method: 'POST' }),
  reject: (id, reason) => req(`/api/incidents/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) }),
  humanResolve: (id, payload) => req(`/api/incidents/${id}/human-resolve`, { method: 'POST', body: JSON.stringify(payload) }),

  graphNodes: (params) => req(`/api/graphrag/nodes${qs(params)}`),
  graphNode: (id) => req(`/api/graphrag/nodes/${id}`),
  graphNodeIncidents: (id) => req(`/api/graphrag/nodes/${id}/incidents`),
  graphNodeSopPdfUrl: (id) => `${API_BASE}/api/graphrag/nodes/${id}/sop.pdf`,
  graphStats: () => req('/api/graphrag/stats'),
  graphGrowth: (range) => req(`/api/graphrag/growth${qs({ range })}`),
  graphCorrelations: (params) => req(`/api/graphrag/correlations${qs(params)}`),

  overview: () => req('/api/analytics/overview'),
  businessMetrics: () => req('/api/analytics/business-metrics'),
  businessValue: (params) => req(`/api/analytics/business-value${qs(params)}`),
  automationRate: (params) => req(`/api/analytics/automation-rate${qs(params)}`),
  learningGrowth: (params) => req(`/api/analytics/learning-growth${qs(params)}`),
  channelBreakdown: () => req('/api/analytics/channel-breakdown'),
  statusBreakdown: () => req('/api/analytics/status-breakdown'),
  severityBreakdown: () => req('/api/analytics/severity-breakdown'),
  topLocations: () => req('/api/analytics/top-locations'),

  search: (q) => req(`/api/search${qs({ q })}`),

  chatSend: (payload) => req('/api/chat', { method: 'POST', body: JSON.stringify(payload) }),
  chatHistory: (sessionId) => req(`/api/chat/history${qs({ sessionId })}`),
  chatUpload: (formData) => req('/api/chat/upload', { method: 'POST', body: formData }),
  chatVoice: (formData) => req('/api/chat/voice', { method: 'POST', body: formData }),

  login: (username, password) => req('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  logout: () => req('/api/auth/logout', { method: 'POST' }),
  me: () => req('/api/auth/me'),
  forgotPassword: (username) => req('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ username }) }),
  resetPassword: (resetToken, newPassword) => req('/api/auth/reset-password', { method: 'POST', body: JSON.stringify({ resetToken, newPassword }) }),
  changePassword: (currentPassword, newPassword) => req('/api/auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }),
};
