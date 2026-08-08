import { v4 as uuid } from 'uuid';
import { db } from '../db.js';

const insertNodeStmt = db.prepare(`
  INSERT INTO graphrag_nodes
    (id, archetype_id, category, channels, title, description, root_cause, fix_text, sop_text, embedding,
     recurrence_count, success_count, failure_count, confidence_score, risk_level, business_impact_value, status, brands,
     requires_approval, approval_team, resolution_minutes_min, resolution_minutes_max, prevention_action, created_at, updated_at)
  VALUES
    (@id, @archetype_id, @category, @channels, @title, @description, @root_cause, @fix_text, @sop_text, @embedding,
     @recurrence_count, @success_count, @failure_count, @confidence_score, @risk_level, @business_impact_value, @status, @brands,
     @requires_approval, @approval_team, @resolution_minutes_min, @resolution_minutes_max, @prevention_action, @created_at, @updated_at)
`);

export function insertNode(node) {
  const now = new Date().toISOString();
  const row = {
    id: node.id || uuid(),
    archetype_id: node.archetype_id || null,
    category: node.category,
    channels: JSON.stringify(node.channels || []),
    title: node.title,
    description: node.description,
    root_cause: node.root_cause || null,
    fix_text: node.fix_text || null,
    sop_text: node.sop_text || null,
    embedding: JSON.stringify(node.embedding),
    recurrence_count: node.recurrence_count || 0,
    success_count: node.success_count || 0,
    failure_count: node.failure_count || 0,
    confidence_score: node.confidence_score || 0,
    risk_level: node.risk_level || 'medium',
    business_impact_value: node.business_impact_value || 0,
    status: node.status || 'active',
    brands: JSON.stringify(node.brands || []),
    requires_approval: node.requires_approval || 0,
    approval_team: node.approval_team || null,
    resolution_minutes_min: node.resolution_minutes_min ?? 60,
    resolution_minutes_max: node.resolution_minutes_max ?? 480,
    prevention_action: node.prevention_action || null,
    created_at: node.created_at || now,
    updated_at: now,
  };
  insertNodeStmt.run(row);
  return row.id;
}

let _cache = null;
let _cacheAt = 0;
function loadAllNodesRaw() {
  const now = Date.now();
  if (_cache && now - _cacheAt < 3000) return _cache;
  const rows = db.prepare(`SELECT * FROM graphrag_nodes`).all();
  _cache = rows.map((r) => ({ ...r, embeddingVec: JSON.parse(r.embedding), channels: JSON.parse(r.channels || '[]'), brands: JSON.parse(r.brands || '[]') }));
  _cacheAt = now;
  return _cache;
}
export function invalidateCache() {
  _cache = null;
}

export function cosineSim(a, b) {
  let dot = 0, na = 0, nb = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export function findBestMatch(embedding, { category, threshold = 0.52 } = {}) {
  const nodes = loadAllNodesRaw().filter((n) => (category ? n.category === category : true) && n.status !== 'pending');
  let best = null;
  let bestScore = -1;
  for (const n of nodes) {
    const score = cosineSim(embedding, n.embeddingVec);
    if (score > bestScore) {
      bestScore = score;
      best = n;
    }
  }
  if (!best || bestScore < threshold) return { match: null, similarity: bestScore };
  return { match: best, similarity: bestScore };
}

export function topKNodes(embedding, k = 4) {
  const nodes = loadAllNodesRaw().filter((n) => n.status !== 'pending');
  const scored = nodes.map((n) => ({ node: n, similarity: cosineSim(embedding, n.embeddingVec) }));
  scored.sort((a, b) => b.similarity - a.similarity);
  return scored.slice(0, k);
}

export function getNode(id) {
  const row = db.prepare(`SELECT * FROM graphrag_nodes WHERE id = ?`).get(id);
  if (!row) return null;
  return { ...row, embeddingVec: JSON.parse(row.embedding), channels: JSON.parse(row.channels || '[]'), brands: JSON.parse(row.brands || '[]') };
}

export function listNodes({ category, status, limit = 500, offset = 0 } = {}) {
  let query = `SELECT id, archetype_id, category, channels, title, description, root_cause, fix_text, sop_text, recurrence_count, success_count, failure_count, confidence_score, risk_level, business_impact_value, status, brands, prevention_action, created_at, updated_at FROM graphrag_nodes`;
  const clauses = [];
  const params = [];
  if (category) { clauses.push('category = ?'); params.push(category); }
  // Default view is learned (active) patterns only — pending patterns (not yet taught)
  // would otherwise show up with blank root cause/fix and clutter the ledger.
  if (status) { clauses.push('status = ?'); params.push(status); }
  else { clauses.push(`status = 'active'`); }
  if (clauses.length) query += ` WHERE ${clauses.join(' AND ')}`;
  query += ` ORDER BY recurrence_count DESC LIMIT ? OFFSET ?`;
  params.push(limit, offset);
  return db.prepare(query).all(...params).map((r) => ({ ...r, channels: JSON.parse(r.channels || '[]'), brands: JSON.parse(r.brands || '[]') }));
}

export function updateNodeStats(nodeId, { success, businessImpactDelta = 0, brand } = {}) {
  const node = getNode(nodeId);
  if (!node) return;
  const success_count = node.success_count + (success ? 1 : 0);
  const failure_count = node.failure_count + (!success ? 1 : 0);
  const recurrence_count = node.recurrence_count + 1;
  const confidence_score = success_count / Math.max(1, success_count + failure_count);
  const brands = new Set(node.brands || []);
  if (brand) brands.add(brand);
  db.prepare(`
    UPDATE graphrag_nodes SET
      recurrence_count = ?, success_count = ?, failure_count = ?, confidence_score = ?,
      business_impact_value = business_impact_value + ?, brands = ?, updated_at = ?
    WHERE id = ?
  `).run(recurrence_count, success_count, failure_count, confidence_score, businessImpactDelta, JSON.stringify([...brands]), new Date().toISOString(), nodeId);
  invalidateCache();
}

export function createPendingNode({ category, channel, title, description, brand }) {
  const id = uuid();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO graphrag_nodes
      (id, archetype_id, category, channels, title, description, root_cause, fix_text, sop_text, embedding,
       recurrence_count, success_count, failure_count, confidence_score, risk_level, business_impact_value, status, brands, created_at, updated_at)
    VALUES (?, NULL, ?, ?, ?, ?, NULL, NULL, NULL, '[]', 1, 0, 0, 0, 'unknown', 0, 'pending', ?, ?, ?)
  `).run(id, category, JSON.stringify([channel]), title, description, JSON.stringify(brand ? [brand] : []), now, now);
  invalidateCache();
  return id;
}

export function activatePendingNode(nodeId, {
  rca, fix, sop, embedding, riskLevel = 'medium', businessImpactValue = 0,
  requiresApproval = false, approvalTeam = null, resolutionMinutesMin = 1440, resolutionMinutesMax = 4320,
  preventionAction = null,
}) {
  db.prepare(`
    UPDATE graphrag_nodes SET
      root_cause = ?, fix_text = ?, sop_text = ?, embedding = ?, status = 'active',
      risk_level = ?, confidence_score = 0.6, business_impact_value = business_impact_value + ?,
      requires_approval = ?, approval_team = ?, resolution_minutes_min = ?, resolution_minutes_max = ?,
      prevention_action = ?, updated_at = ?
    WHERE id = ?
  `).run(rca, fix, sop, JSON.stringify(embedding), riskLevel, businessImpactValue,
    requiresApproval ? 1 : 0, approvalTeam, resolutionMinutesMin, resolutionMinutesMax,
    preventionAction, new Date().toISOString(), nodeId);
  invalidateCache();
}

export function recordEdge(nodeId, incidentId, similarity) {
  db.prepare(`INSERT INTO graphrag_edges (id, node_id, incident_id, similarity, matched_at) VALUES (?, ?, ?, ?, ?)`)
    .run(uuid(), nodeId, incidentId, similarity, new Date().toISOString());
}

export function nodeCount() {
  return db.prepare(`SELECT COUNT(*) c FROM graphrag_nodes WHERE status != 'pending'`).get().c;
}
