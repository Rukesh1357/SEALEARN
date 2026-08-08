import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

export const searchRouter = Router();
searchRouter.use(requireAuth);

searchRouter.get('/', (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json({ incidents: [], nodes: [] });
  const like = `%${q}%`;
  const allowed = req.departmentChannels;
  const scopeClause = allowed ? ` AND channel IN (${allowed.map(() => '?').join(',')})` : '';
  const incidents = db.prepare(`
    SELECT id, category, channel, brand, title, status, created_at FROM incidents
    WHERE (title LIKE ? OR description LIKE ? OR brand LIKE ? OR id LIKE ?)${scopeClause}
    ORDER BY created_at DESC LIMIT 20
  `).all(like, like, like, like, ...(allowed || []));
  const nodes = db.prepare(`
    SELECT id, category, title, recurrence_count, confidence_score, risk_level FROM graphrag_nodes
    WHERE (title LIKE ? OR description LIKE ? OR root_cause LIKE ?) AND status != 'pending'
    ORDER BY recurrence_count DESC LIMIT 20
  `).all(like, like, like);
  res.json({ incidents, nodes });
});
