import { v4 as uuid } from 'uuid';
import { allArchetypes, buildContext, fill, pick, randInt, randFloat, randomPerson } from './retailData.js';
import { NOVEL_ARCHETYPES } from './novelArchetypes.js';
import { pickResolutionMinutes, resolvedAtFromMinutes, computeCsat } from '../util/businessMetrics.js';

function weightedPick(items) {
  const total = items.reduce((s, i) => s + (i.weight || 1), 0);
  let r = Math.random() * total;
  for (const item of items) {
    r -= item.weight || 1;
    if (r <= 0) return item;
  }
  return items[items.length - 1];
}

function randomPastDate(maxDaysAgo, minDaysAgo = 0) {
  const now = Date.now();
  const daysAgo = minDaysAgo + Math.random() * (maxDaysAgo - minDaysAgo);
  return new Date(now - daysAgo * 24 * 60 * 60 * 1000);
}

function buildIncidentFromArchetype(archetype, { historical, maxDaysAgo = 365 }) {
  const ctx = buildContext();
  const channel = pick(archetype.channels);
  const title = fill(pick(archetype.titles), ctx);
  const description = fill(pick(archetype.descriptions), ctx);
  const [impMin, impMax] = archetype.impact;
  const businessImpact = randFloat(impMin, impMax, 2);
  const createdAt = historical ? randomPastDate(maxDaysAgo) : new Date();

  const base = {
    id: uuid(),
    category: archetype.category,
    channel,
    brand: ctx.brand,
    city: ctx.city,
    store_id: ctx.storeId,
    archetype_id: archetype.id,
    title,
    description,
    reporter: randomPerson(),
    severity: archetype.severity || pick(['low', 'medium', 'high']),
    business_impact_value: businessImpact,
    created_at: createdAt.toISOString(),
  };
  return base;
}

// Generates historical (already-resolved) incidents used to seed the GraphRAG learning ledger.
// Each archetype is "introduced" at a different, randomly-staggered point in the past 12 months
// (rather than every pattern's earliest occurrence clustering at the start of a shared window),
// so the Learning Ledger's growth-over-time trend is a genuine curve, not a single spike.
export function generateHistoricalIncidents(count = 3500) {
  const archetypes = allArchetypes();
  const totalWeight = archetypes.reduce((s, a) => s + (a.weight || 1), 0);
  const introDaysAgo = new Map(archetypes.map((a) => [a.id, randInt(45, 360)]));

  const records = [];
  for (const archetype of archetypes) {
    const share = (archetype.weight || 1) / totalWeight;
    const archetypeCount = Math.max(5, Math.round(count * share));
    const maxDaysAgo = introDaysAgo.get(archetype.id);
    for (let i = 0; i < archetypeCount; i++) {
      const rec = buildIncidentFromArchetype(archetype, { historical: true, maxDaysAgo });
      const success = Math.random() < 0.88; // 88% historical resolutions were successful
      rec.status = 'closed';
      rec.origin = 'seed';
      rec.resolved_by = archetype.requiresApproval ? 'human_approved' : (Math.random() < 0.6 ? 'ai_auto' : 'human');
      rec.rca_text = archetype.rootCause;
      rec.fix_text = archetype.fix;
      rec.sop_text = archetype.sop;
      rec.risk_level = archetype.riskLevel;
      rec.requires_approval = archetype.requiresApproval ? 1 : 0;
      rec.approval_team = archetype.approvalTeam || null;
      const resolutionMinutes = pickResolutionMinutes(archetype.resolutionMinutes);
      rec.resolved_at = resolvedAtFromMinutes(rec.created_at, resolutionMinutes);
      rec.csat_score = computeCsat({ resolvedBy: rec.resolved_by, severity: rec.severity, confidenceScore: success ? 0.9 : 0.5, success });
      rec._success = success;
      records.push(rec);
    }
  }
  return records;
}

// Generates the pool of incidents that will be drip-fed as "live" arrivals during the demo.
// 85% map to known archetypes (will match GraphRAG); 15% map to novel archetypes (no match -> human-in-loop).
export function generateLivePool(count = 1600) {
  const archetypes = allArchetypes();
  const records = [];
  for (let i = 0; i < count; i++) {
    const useNovel = Math.random() < 0.15;
    const archetype = useNovel ? weightedPick(NOVEL_ARCHETYPES) : weightedPick(archetypes);
    const rec = buildIncidentFromArchetype(archetype, { historical: false });
    rec.is_novel = useNovel;
    records.push(rec);
  }
  return records;
}
