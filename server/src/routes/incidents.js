import { Router } from 'express';
import { db } from '../db.js';
import { getIncident, listIncidents } from '../incidentsRepo.js';
import { approveRecommendation, rejectRecommendation, humanResolve } from '../agents/orchestrator.js';
import { CUSTOMER_COMPLAINT_CHANNELS, INTERNAL_FAILURE_CHANNELS, ALL_CHANNELS } from '../config.js';
import { requireAuth } from '../middleware/auth.js';

export const incidentsRouter = Router();
incidentsRouter.use(requireAuth);

// Department-scoped users only see the channel set their department covers; executives
// (departmentChannels === null) see every channel. Enforced here server-side, not just
// hidden in the UI, so a scoped user can't page around it by editing query params.
function scopedChannels(req) {
  return req.departmentChannels; // null = unrestricted
}

// An incident outside a user's department channels is still viewable read-only if the
// Analysis Agent correlated it with an incident that IS in scope — otherwise the
// cross-channel correlation feature (e.g. a front-desk login complaint linked to an L2
// Infra AD-server incident) would be invisible to the very people it's meant to inform.
function isCorrelatedIntoScope(incidentId, allowed) {
  if (!allowed || !allowed.length) return true;
  const row = db.prepare(`
    SELECT 1 FROM correlations c
    JOIN incidents p ON p.id = c.primary_incident_id
    JOIN incidents r ON r.id = c.related_incident_id
    WHERE (c.primary_incident_id = ? AND r.channel IN (${allowed.map(() => '?').join(',')}))
       OR (c.related_incident_id = ? AND p.channel IN (${allowed.map(() => '?').join(',')}))
    LIMIT 1
  `).get(incidentId, ...allowed, incidentId, ...allowed);
  return !!row;
}

incidentsRouter.get('/channels', (req, res) => {
  const allowed = scopedChannels(req);
  res.json({
    customerComplaintChannels: allowed ? CUSTOMER_COMPLAINT_CHANNELS.filter((c) => allowed.includes(c)) : CUSTOMER_COMPLAINT_CHANNELS,
    internalFailureChannels: allowed ? INTERNAL_FAILURE_CHANNELS.filter((c) => allowed.includes(c)) : INTERNAL_FAILURE_CHANNELS,
    all: allowed || ALL_CHANNELS,
  });
});

incidentsRouter.get('/', (req, res) => {
  const { category, channel, status, search, brand, origin, excludeOrigin, limit, offset } = req.query;
  const allowed = scopedChannels(req);
  if (allowed && channel && !allowed.includes(channel)) {
    return res.json({ total: 0, items: [] });
  }
  const result = listIncidents({
    category: category || undefined,
    channel: channel || undefined,
    channels: !channel && allowed ? allowed : undefined,
    status: status || undefined,
    search: search || undefined,
    brand: brand || undefined,
    origin: origin || undefined,
    excludeOrigin: excludeOrigin || undefined,
    limit: limit ? Number(limit) : 50,
    offset: offset ? Number(offset) : 0,
  });
  res.json(result);
});

incidentsRouter.get('/:id', (req, res) => {
  const incident = getIncident(req.params.id);
  if (!incident) return res.status(404).json({ error: 'Not found' });
  const allowed = scopedChannels(req);
  if (allowed && !allowed.includes(incident.channel) && !isCorrelatedIntoScope(incident.id, allowed)) {
    return res.status(403).json({ error: 'Outside your department scope' });
  }
  let recommendation = null;
  if (incident.recommended_action) {
    try { recommendation = JSON.parse(incident.recommended_action); } catch { /* ignore */ }
  }
  res.json({ ...incident, recommendation });
});

incidentsRouter.post('/:id/approve', async (req, res) => {
  try {
    const existing = getIncident(req.params.id);
    const allowed = scopedChannels(req);
    if (existing && allowed && !allowed.includes(existing.channel)) return res.status(403).json({ error: 'Outside your department scope' });
    const incident = await approveRecommendation(req.params.id);
    res.json(incident);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

incidentsRouter.post('/:id/reject', async (req, res) => {
  try {
    const existing = getIncident(req.params.id);
    const allowed = scopedChannels(req);
    if (existing && allowed && !allowed.includes(existing.channel)) return res.status(403).json({ error: 'Outside your department scope' });
    const incident = await rejectRecommendation(req.params.id, req.body?.reason);
    res.json(incident);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

incidentsRouter.post('/:id/human-resolve', async (req, res) => {
  try {
    const existing = getIncident(req.params.id);
    const allowed = scopedChannels(req);
    if (existing && allowed && !allowed.includes(existing.channel)) return res.status(403).json({ error: 'Outside your department scope' });
    const { rca, fix, sop, attachments } = req.body || {};
    if (!rca || !fix) return res.status(400).json({ error: 'rca and fix are required' });
    const incident = await humanResolve(req.params.id, { rca, fix, sop, attachments: attachments || [] });
    res.json(incident);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
