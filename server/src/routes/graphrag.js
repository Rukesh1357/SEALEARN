import { Router } from 'express';
import { db } from '../db.js';
import { listNodes, getNode, nodeCount } from '../graphrag/store.js';
import { streamSopPdf } from '../retrieval/sopDocument.js';

export const graphragRouter = Router();

graphragRouter.get('/nodes', (req, res) => {
  const { category, status, limit, offset } = req.query;
  const nodes = listNodes({ category: category || undefined, status: status || undefined, limit: limit ? Number(limit) : 200, offset: offset ? Number(offset) : 0 });
  res.json({ items: nodes, total: nodeCount() });
});

graphragRouter.get('/nodes/:id', (req, res) => {
  const node = getNode(req.params.id);
  if (!node) return res.status(404).json({ error: 'Not found' });
  const { embeddingVec, ...rest } = node;
  res.json(rest);
});

// Graph traversal: every live incident that reinforced this learned pattern.
graphragRouter.get('/nodes/:id/incidents', (req, res) => {
  const node = getNode(req.params.id);
  if (!node) return res.status(404).json({ error: 'Not found' });
  const linkedIncidents = db.prepare(`
    SELECT ge.incident_id, ge.similarity, ge.matched_at, i.title, i.brand, i.channel, i.status, i.created_at
    FROM graphrag_edges ge JOIN incidents i ON i.id = ge.incident_id
    WHERE ge.node_id = ? ORDER BY ge.matched_at DESC LIMIT 50
  `).all(node.id);
  res.json({ items: linkedIncidents });
});

// Streams a real PDF (Content-Disposition: attachment) so the browser downloads a
// file instead of navigating to a rendered text/HTML page.
graphragRouter.get('/nodes/:id/sop.pdf', (req, res) => {
  const node = getNode(req.params.id);
  if (!node) return res.status(404).json({ error: 'Not found' });
  if (!node.sop_text) return res.status(400).json({ error: 'No SOP documented for this pattern yet' });
  streamSopPdf(res, node);
});

graphragRouter.get('/stats', (req, res) => {
  const totals = db.prepare(`SELECT COUNT(*) nodeCount, SUM(recurrence_count) totalRecurrences, SUM(business_impact_value) totalImpact, AVG(confidence_score) avgConfidence FROM graphrag_nodes WHERE status='active'`).get();
  const pending = db.prepare(`SELECT COUNT(*) c FROM graphrag_nodes WHERE status='pending'`).get().c;
  const byCategory = db.prepare(`SELECT category, COUNT(*) c, SUM(recurrence_count) recurrences FROM graphrag_nodes WHERE status='active' GROUP BY category`).all();
  const byRisk = db.prepare(`SELECT risk_level, COUNT(*) c FROM graphrag_nodes WHERE status='active' GROUP BY risk_level`).all();
  const topPatterns = db.prepare(`SELECT id, title, category, recurrence_count, confidence_score, risk_level, business_impact_value FROM graphrag_nodes WHERE status='active' ORDER BY recurrence_count DESC LIMIT 10`).all();
  res.json({ ...totals, pendingNodes: pending, byCategory, byRisk, topPatterns });
});

// Cross-channel root-cause correlations recorded by the Analysis Agent — the durable
// "these incidents are actually one problem" record in the learning memory.
graphragRouter.get('/correlations', (req, res) => {
  const limit = req.query.limit ? Number(req.query.limit) : 30;
  const rows = db.prepare(`
    SELECT c.id, c.reason, c.confidence, c.created_at,
           p.id AS primary_id, p.title AS primary_title, p.channel AS primary_channel, p.category AS primary_category,
           r.id AS related_id, r.title AS related_title, r.channel AS related_channel, r.category AS related_category
    FROM correlations c
    JOIN incidents p ON p.id = c.primary_incident_id
    JOIN incidents r ON r.id = c.related_incident_id
    ORDER BY c.created_at DESC LIMIT ?
  `).all(limit);
  res.json({ items: rows });
});

graphragRouter.get('/growth', (req, res) => {
  // Learning ledger growth over time: nodes activated (created_at) + incidents that reinforced existing nodes.
  const nodeGrowth = db.prepare(`SELECT substr(created_at,1,10) day, COUNT(*) c FROM graphrag_nodes GROUP BY day ORDER BY day`).all();
  const edgeGrowth = db.prepare(`SELECT substr(matched_at,1,10) day, COUNT(*) c FROM graphrag_edges GROUP BY day ORDER BY day`).all();
  res.json({ nodeGrowth, edgeGrowth });
});
