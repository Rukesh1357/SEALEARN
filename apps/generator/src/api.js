export const API_BASE = 'http://localhost:4000';
export const WS_URL = 'ws://localhost:4000/ws';

async function req(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`${res.status} ${text}`);
  }
  return res.json();
}

export const api = {
  channels: () => req('/api/incidents/channels'),
  feedStatus: () => req('/api/feed/status'),
  startFeed: () => req('/api/feed/start', { method: 'POST' }),
  stopFeed: () => req('/api/feed/stop', { method: 'POST' }),
  tickNow: () => req('/api/feed/tick-now', { method: 'POST' }),
  manualEntry: (payload) => req('/api/feed/manual', { method: 'POST', body: JSON.stringify(payload) }),
  generatorStats: () => req('/api/feed/generator-stats'),
  recentInjected: () => req('/api/feed/recent-injected'),
};
