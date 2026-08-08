import { db } from '../db.js';
import { FEED } from '../config.js';
import { createIncident } from '../incidentsRepo.js';
import { processIncident } from '../agents/orchestrator.js';
import { broadcast } from '../ws.js';

const state = {
  running: true,
  tickMs: FEED.tickMs,
  lastTickAt: null,
  nextTickAt: null,
  totalInjected: 0,
  timer: null,
};

function pickPoolBatch(n) {
  const rows = db.prepare(`SELECT * FROM live_pool WHERE consumed = 0 ORDER BY RANDOM() LIMIT ?`).all(n);
  if (rows.length < n) {
    // Pool exhausted: recycle all records back to unconsumed so the demo can run indefinitely.
    db.prepare(`UPDATE live_pool SET consumed = 0`).run();
    const more = db.prepare(`SELECT * FROM live_pool WHERE consumed = 0 ORDER BY RANDOM() LIMIT ?`).all(n - rows.length);
    rows.push(...more);
  }
  if (rows.length) {
    const ids = rows.map((r) => r.seq);
    db.prepare(`UPDATE live_pool SET consumed = 1 WHERE seq IN (${ids.map(() => '?').join(',')})`).run(...ids);
  }
  return rows;
}

async function injectIncident(poolRow, origin = 'live') {
  const incident = createIncident({
    category: poolRow.category,
    channel: poolRow.channel,
    brand: poolRow.brand,
    city: poolRow.city,
    store_id: poolRow.store_id,
    archetype_id: poolRow.archetype_id,
    title: poolRow.title,
    description: poolRow.description,
    reporter: poolRow.reporter,
    severity: poolRow.severity,
    business_impact_value: poolRow.business_impact_value,
    origin,
  });
  state.totalInjected += 1;
  // fire-and-forget through the agent pipeline
  processIncident(incident.id).catch((e) => console.error('processIncident failed', e.message));
  return incident;
}

export function injectManual(entry) {
  return injectIncident(
    {
      category: entry.category,
      channel: entry.channel,
      brand: entry.brand,
      city: entry.city || null,
      store_id: entry.store_id || null,
      archetype_id: null,
      title: entry.title,
      description: entry.description,
      reporter: entry.reporter || 'Manual Demo Entry',
      severity: entry.severity || 'medium',
    },
    'manual'
  );
}

async function tick() {
  if (!state.running) return;
  const n = Math.floor(Math.random() * (FEED.maxPerTick - FEED.minPerTick + 1)) + FEED.minPerTick;
  const rows = pickPoolBatch(n);
  const injected = [];
  for (const row of rows) {
    try {
      const incident = await injectIncident(row, 'live');
      injected.push(incident.id);
    } catch (e) {
      console.error('tick injection failed', e.message);
    }
  }
  state.lastTickAt = new Date().toISOString();
  state.nextTickAt = new Date(Date.now() + state.tickMs).toISOString();
  broadcast('feed:tick', { injectedCount: injected.length, incidentIds: injected, at: state.lastTickAt, nextTickAt: state.nextTickAt });
}

export function startFeed() {
  if (state.timer) return;
  state.running = true;
  state.nextTickAt = new Date(Date.now() + state.tickMs).toISOString();
  state.timer = setInterval(tick, state.tickMs);
  // Kick off an immediate first batch shortly after boot for a responsive demo start.
  setTimeout(tick, 4000);
}

export function stopFeed() {
  state.running = false;
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
}

export function resumeFeed() {
  if (!state.timer) startFeed();
  else state.running = true;
}

export function tickNow() {
  return tick();
}

export function feedStatus() {
  const poolRemaining = db.prepare(`SELECT COUNT(*) c FROM live_pool WHERE consumed = 0`).get().c;
  const poolTotal = db.prepare(`SELECT COUNT(*) c FROM live_pool`).get().c;
  return {
    running: state.running,
    tickMs: state.tickMs,
    lastTickAt: state.lastTickAt,
    nextTickAt: state.nextTickAt,
    totalInjected: state.totalInjected,
    poolRemaining,
    poolTotal,
  };
}
