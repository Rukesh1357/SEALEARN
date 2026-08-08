import { v4 as uuid } from 'uuid';
import { db } from './db.js';

const insertStmt = db.prepare(`
  INSERT INTO incidents
    (id, category, channel, brand, city, store_id, archetype_id, title, description, reporter, severity, status, origin,
     business_impact_value, stage_history, attachments, created_at, updated_at)
  VALUES
    (@id, @category, @channel, @brand, @city, @store_id, @archetype_id, @title, @description, @reporter, @severity, @status, @origin,
     @business_impact_value, @stage_history, '[]', @created_at, @updated_at)
`);

const SEVERITY_IMPACT_RANGE = {
  low: [50, 800],
  medium: [200, 5000],
  high: [1500, 30000],
  critical: [5000, 80000],
};

function estimateBusinessImpact(severity) {
  const [min, max] = SEVERITY_IMPACT_RANGE[severity] || SEVERITY_IMPACT_RANGE.medium;
  return Number((Math.random() * (max - min) + min).toFixed(2));
}

export function createIncident(input) {
  const now = new Date().toISOString();
  const id = uuid();
  const severity = input.severity || 'medium';
  const row = {
    id,
    category: input.category,
    channel: input.channel,
    brand: input.brand || null,
    city: input.city || null,
    store_id: input.store_id || null,
    archetype_id: input.archetype_id || null,
    title: input.title,
    description: input.description,
    reporter: input.reporter || 'Anonymous',
    severity,
    status: 'new',
    origin: input.origin || 'live',
    business_impact_value: input.business_impact_value ?? estimateBusinessImpact(severity),
    stage_history: JSON.stringify([{ stage: 'received', at: now, detail: { channel: input.channel } }]),
    created_at: now,
    updated_at: now,
  };
  insertStmt.run(row);
  return getIncident(id);
}

export function getIncident(id) {
  const row = db.prepare(`SELECT * FROM incidents WHERE id = ?`).get(id);
  if (!row) return null;
  return deserialize(row);
}

function deserialize(row) {
  return {
    ...row,
    stage_history: JSON.parse(row.stage_history || '[]'),
    attachments: JSON.parse(row.attachments || '[]'),
    correlated_incident_ids: JSON.parse(row.correlated_incident_ids || '[]'),
  };
}

export function listIncidents({ category, channel, channels, status, search, brand, origin, excludeOrigin, limit = 50, offset = 0 } = {}) {
  let query = `SELECT * FROM incidents WHERE 1=1`;
  const params = [];
  if (category) { query += ` AND category = ?`; params.push(category); }
  if (channel) { query += ` AND channel = ?`; params.push(channel); }
  else if (channels && channels.length) { query += ` AND channel IN (${channels.map(() => '?').join(',')})`; params.push(...channels); }
  if (status && status.includes(',')) {
    const statuses = status.split(',').filter(Boolean);
    query += ` AND status IN (${statuses.map(() => '?').join(',')})`;
    params.push(...statuses);
  } else if (status) {
    query += ` AND status = ?`; params.push(status);
  }
  if (brand) { query += ` AND brand = ?`; params.push(brand); }
  if (origin) { query += ` AND origin = ?`; params.push(origin); }
  if (excludeOrigin) { query += ` AND origin != ?`; params.push(excludeOrigin); }
  if (search) {
    query += ` AND (title LIKE ? OR description LIKE ? OR brand LIKE ? OR id LIKE ?)`;
    const s = `%${search}%`;
    params.push(s, s, s, s);
  }
  const countRow = db.prepare(query.replace('SELECT *', 'SELECT COUNT(*) c')).get(...params);
  query += ` ORDER BY created_at DESC LIMIT ? OFFSET ?`;
  params.push(limit, offset);
  const rows = db.prepare(query).all(...params);
  return { total: countRow.c, items: rows.map(deserialize) };
}

export function appendStage(id, stage, detail = {}) {
  const incident = getIncident(id);
  if (!incident) return null;
  const history = incident.stage_history;
  history.push({ stage, at: new Date().toISOString(), detail });
  db.prepare(`UPDATE incidents SET stage_history = ?, updated_at = ? WHERE id = ?`).run(JSON.stringify(history), new Date().toISOString(), id);
  return getIncident(id);
}

export function updateIncident(id, fields) {
  const allowed = [
    'status', 'reconstructed_text', 'matched_node_id', 'match_similarity', 'recurrence_count', 'recurrence_rate',
    'resolution_success_rate', 'confidence_score', 'risk_level', 'business_impact_value', 'recommended_action',
    'auto_resolvable', 'rca_text', 'fix_text', 'sop_text', 'resolved_by', 'resolved_at', 'attachments',
    'requires_approval', 'approval_team', 'csat_score', 'prevention_action', 'correlated_incident_ids', 'correlation_reason',
    'fulfillment_due_at',
  ];
  const sets = [];
  const params = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(fields, key)) {
      sets.push(`${key} = @${key}`);
      params[key] = (key === 'attachments' || key === 'correlated_incident_ids') ? JSON.stringify(fields[key]) : fields[key];
    }
  }
  if (sets.length === 0) return getIncident(id);
  params.id = id;
  params.updated_at = new Date().toISOString();
  db.prepare(`UPDATE incidents SET ${sets.join(', ')}, updated_at = @updated_at WHERE id = @id`).run(params);
  return getIncident(id);
}

export function countByStatus() {
  return db.prepare(`SELECT status, COUNT(*) c FROM incidents WHERE origin='live' GROUP BY status`).all();
}
