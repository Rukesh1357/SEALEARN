import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth);

// Department-scoped users only see totals/breakdowns for their department's channels.
function channelClause(req, params) {
  const allowed = req.departmentChannels;
  if (!allowed) return '';
  params.push(...allowed);
  return ` AND channel IN (${allowed.map(() => '?').join(',')})`;
}

function periodExpr(range) {
  if (range === 'quarterly') return `(substr(created_at,1,4) || '-Q' || ((cast(substr(created_at,6,2) as integer)-1)/3 + 1))`;
  if (range === 'weekly') return `strftime('%Y-W%W', created_at)`;
  if (range === 'daily') return `substr(created_at,1,10)`;
  return `substr(created_at,1,7)`; // monthly default
}

function dateFilter(from, to) {
  const clauses = [];
  const params = [];
  if (from) { clauses.push('created_at >= ?'); params.push(from); }
  if (to) { clauses.push('created_at <= ?'); params.push(to); }
  return { clause: clauses.length ? `AND ${clauses.join(' AND ')}` : '', params };
}

analyticsRouter.get('/overview', (req, res) => {
  let p;
  p = []; const c1 = channelClause(req, p);
  const totalIncidents = db.prepare(`SELECT COUNT(*) c FROM incidents WHERE origin != 'seed'${c1}`).get(...p).c;
  p = []; const c2 = channelClause(req, p);
  const resolved = db.prepare(`SELECT COUNT(*) c FROM incidents WHERE origin != 'seed' AND status IN ('resolved','closed')${c2}`).get(...p).c;
  p = []; const c3 = channelClause(req, p);
  const autoResolved = db.prepare(`SELECT COUNT(*) c FROM incidents WHERE origin != 'seed' AND resolved_by='ai_auto'${c3}`).get(...p).c;

  // Auto-resolution rate is measured against every KNOWN issue the Analysis Agent has
  // already matched (not just the subset that happens to already be fully resolved) —
  // otherwise a known issue sitting in 'awaiting_approval' (a real case the AI did NOT
  // handle autonomously) would be invisible to this metric until a human eventually acts
  // on it, silently inflating the rate to 100% for as long as nobody clicks Approve.
  p = []; const c3b = channelClause(req, p);
  const knownIssuesTotal = db.prepare(`
    SELECT COUNT(*) c FROM incidents
    WHERE origin != 'seed' AND matched_node_id IS NOT NULL AND status NOT IN ('new','reconstructing','analyzing')${c3b}
  `).get(...p).c;
  p = []; const c3c = channelClause(req, p);
  const autoResolvedKnown = db.prepare(`
    SELECT COUNT(*) c FROM incidents WHERE origin != 'seed' AND matched_node_id IS NOT NULL AND resolved_by = 'ai_auto'${c3c}
  `).get(...p).c;
  const knownIssuesRequiringHuman = knownIssuesTotal - autoResolvedKnown;
  // Business value is cumulative across the platform's full operating history (seed + live),
  // matching the "Business Value Protected Over Time" trend chart directly below it.
  p = []; const c4 = channelClause(req, p);
  const businessValue = db.prepare(`SELECT SUM(business_impact_value) v FROM incidents WHERE status IN ('resolved','closed')${c4}`).get(...p).v || 0;
  const activeNodes = db.prepare(`SELECT COUNT(*) c FROM graphrag_nodes WHERE status='active'`).get().c;
  p = []; const c5 = channelClause(req, p);
  const pendingHuman = db.prepare(`SELECT COUNT(*) c FROM incidents WHERE origin != 'seed' AND status IN ('awaiting_human','awaiting_approval')${c5}`).get(...p).c;
  p = []; const c6 = channelClause(req, p);
  const avgResolutionMinutes = db.prepare(`
    SELECT AVG((julianday(resolved_at) - julianday(created_at)) * 24 * 60) m
    FROM incidents WHERE origin != 'seed' AND resolved_at IS NOT NULL${c6}
  `).get(...p).m || 0;

  res.json({
    totalIncidents,
    resolved,
    autoResolved,
    autoResolutionRate: knownIssuesTotal ? autoResolvedKnown / knownIssuesTotal : 0,
    knownIssuesTotal,
    knownIssuesRequiringHuman,
    businessValueProtected: businessValue,
    activeLearningNodes: activeNodes,
    pendingHumanReview: pendingHuman,
    avgResolutionMinutes: Math.round(avgResolutionMinutes),
  });
});

// Trend charts intentionally span the platform's full operating history (seed + live) —
// the seed dataset represents real historical operations, not test noise, so excluding it
// left these charts almost empty right after a fresh seed.
analyticsRouter.get('/business-value', (req, res) => {
  const { range = 'monthly', from, to } = req.query;
  const { clause, params } = dateFilter(from, to);
  const expr = periodExpr(range);
  const rows = db.prepare(`
    SELECT ${expr} period, SUM(business_impact_value) value, COUNT(*) count
    FROM incidents
    WHERE status IN ('resolved','closed') ${clause}
    GROUP BY period ORDER BY period
  `).all(...params);
  res.json({ range, items: rows });
});

analyticsRouter.get('/automation-rate', (req, res) => {
  const { range = 'monthly', from, to } = req.query;
  const { clause, params } = dateFilter(from, to);
  const expr = periodExpr(range);
  const rows = db.prepare(`
    SELECT ${expr} period,
      SUM(CASE WHEN resolved_by='ai_auto' THEN 1 ELSE 0 END) autoResolved,
      SUM(CASE WHEN resolved_by IN ('human','human_approved') THEN 1 ELSE 0 END) humanResolved,
      COUNT(*) total
    FROM incidents
    WHERE status IN ('resolved','closed') ${clause}
    GROUP BY period ORDER BY period
  `).all(...params);
  res.json({ range, items: rows });
});

analyticsRouter.get('/learning-growth', (req, res) => {
  const { range = 'monthly' } = req.query;
  const expr = periodExpr(range);
  const rows = db.prepare(`
    SELECT period, newNodes, SUM(newNodes) OVER (ORDER BY period) AS totalNodes
    FROM (SELECT ${expr} period, COUNT(*) newNodes FROM graphrag_nodes GROUP BY period)
    ORDER BY period
  `).all();
  res.json({ range, items: rows });
});

analyticsRouter.get('/channel-breakdown', (req, res) => {
  const p = []; const c = channelClause(req, p);
  const rows = db.prepare(`
    SELECT category, channel, COUNT(*) c
    FROM incidents WHERE 1=1${c}
    GROUP BY category, channel ORDER BY c DESC
  `).all(...p);
  res.json({ items: rows });
});

// Live pipeline state is intentionally scoped to the AI-processed feed only — mixing in
// the (always "closed") seed history would drown out the interesting in-flight states.
analyticsRouter.get('/status-breakdown', (req, res) => {
  const p = []; const c = channelClause(req, p);
  const rows = db.prepare(`
    SELECT status, COUNT(*) c FROM incidents WHERE origin != 'seed'${c} GROUP BY status
  `).all(...p);
  res.json({ items: rows });
});

analyticsRouter.get('/severity-breakdown', (req, res) => {
  const p = []; const c = channelClause(req, p);
  const rows = db.prepare(`
    SELECT severity, category, COUNT(*) c FROM incidents WHERE 1=1${c} GROUP BY severity, category
  `).all(...p);
  res.json({ items: rows });
});

// Retail service-operations business metrics — computed across the platform's full
// operating history (seed + live) so they read as stable, real numbers rather than
// noisy small-sample stats from just the current live demo session.
analyticsRouter.get('/business-metrics', (req, res) => {
  let p;
  p = []; const c1 = channelClause(req, p);
  const mttr = db.prepare(`
    SELECT AVG((julianday(resolved_at) - julianday(created_at)) * 24) h
    FROM incidents WHERE resolved_at IS NOT NULL${c1}
  `).get(...p).h || 0;

  p = []; const c2 = channelClause(req, p);
  const csat = db.prepare(`SELECT AVG(csat_score) v FROM incidents WHERE csat_score IS NOT NULL${c2}`).get(...p).v || 0;

  p = []; const c3 = channelClause(req, p);
  const churnNumerator = db.prepare(`
    SELECT COUNT(*) c FROM incidents
    WHERE category = 'customer_complaint' AND severity IN ('high','critical') AND resolved_by != 'ai_auto'${c3}
  `).get(...p).c;
  p = []; const c4 = channelClause(req, p);
  const churnDenominator = db.prepare(`SELECT COUNT(*) c FROM incidents WHERE category = 'customer_complaint'${c4}`).get(...p).c;

  // Scoped to live/manual incidents only: seed records ARE the learning ledger's source
  // material (they never carry a matched_node_id by construction), so including them
  // would dilute this down to near-zero regardless of the live pipeline's real behavior.
  p = []; const c5 = channelClause(req, p);
  const repeatNumerator = db.prepare(`
    SELECT COUNT(*) c FROM incidents WHERE origin != 'seed' AND matched_node_id IS NOT NULL AND status NOT IN ('new', 'reconstructing', 'analyzing')${c5}
  `).get(...p).c;
  p = []; const c6 = channelClause(req, p);
  const repeatDenominator = db.prepare(`
    SELECT COUNT(*) c FROM incidents WHERE origin != 'seed' AND status NOT IN ('new', 'reconstructing', 'analyzing')${c6}
  `).get(...p).c;

  p = []; const c7 = channelClause(req, p);
  const fcrNumerator = db.prepare(`SELECT COUNT(*) c FROM incidents WHERE resolved_by = 'ai_auto'${c7}`).get(...p).c;
  p = []; const c8 = channelClause(req, p);
  const fcrDenominator = db.prepare(`SELECT COUNT(*) c FROM incidents WHERE status IN ('resolved','closed')${c8}`).get(...p).c;

  res.json({
    mttrHours: Math.round(mttr * 10) / 10,
    csatScore: Math.round(csat * 10) / 10,
    churnRate: churnDenominator ? churnNumerator / churnDenominator : 0,
    repeatTicketRate: repeatDenominator ? repeatNumerator / repeatDenominator : 0,
    firstContactResolutionRate: fcrDenominator ? fcrNumerator / fcrDenominator : 0,
  });
});

// Single-company platform: "brand" is fixed, so the interesting volume dimension is
// showroom / distribution-center location instead.
analyticsRouter.get('/top-locations', (req, res) => {
  const rows = db.prepare(`
    SELECT city, COUNT(*) c, SUM(business_impact_value) impact
    FROM incidents WHERE city IS NOT NULL
    GROUP BY city ORDER BY c DESC LIMIT 10
  `).all();
  res.json({ items: rows });
});
