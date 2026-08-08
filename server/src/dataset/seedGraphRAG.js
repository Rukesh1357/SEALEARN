import { db } from '../db.js';
import { allArchetypes } from './retailData.js';
import { generateHistoricalIncidents, generateLivePool } from './generateSynthetic.js';
import { insertNode } from '../graphrag/store.js';
import { embedText } from '../modelClient.js';
import { setMeta } from '../db.js';

const insertIncidentStmt = db.prepare(`
  INSERT INTO incidents
    (id, category, channel, brand, city, store_id, archetype_id, title, description, reporter, severity, status, origin,
     reconstructed_text, matched_node_id, match_similarity, recurrence_count, recurrence_rate, resolution_success_rate,
     confidence_score, risk_level, business_impact_value, recommended_action, auto_resolvable, rca_text, fix_text, sop_text,
     resolved_by, requires_approval, approval_team, csat_score, stage_history, attachments, created_at, updated_at, resolved_at)
  VALUES
    (@id, @category, @channel, @brand, @city, @store_id, @archetype_id, @title, @description, @reporter, @severity, @status, @origin,
     NULL, NULL, NULL, NULL, NULL, NULL,
     NULL, @risk_level, @business_impact_value, NULL, 0, @rca_text, @fix_text, @sop_text,
     @resolved_by, @requires_approval, @approval_team, @csat_score, @stage_history, '[]', @created_at, @updated_at, @resolved_at)
`);

const insertLivePoolStmt = db.prepare(`
  INSERT INTO live_pool (category, channel, brand, city, store_id, archetype_id, title, description, reporter, severity, business_impact_value, consumed)
  VALUES (@category, @channel, @brand, @city, @store_id, @archetype_id, @title, @description, @reporter, @severity, @business_impact_value, 0)
`);

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export async function runSeed({ historicalCount = 3500, livePoolCount = 1600, log = console.log } = {}) {
  log('[seed] clearing existing data...');
  db.exec(`DELETE FROM incidents; DELETE FROM graphrag_nodes; DELETE FROM graphrag_edges; DELETE FROM live_pool; DELETE FROM model_usage_log; DELETE FROM chat_messages;`);

  log(`[seed] generating ${historicalCount} historical incidents...`);
  const historical = generateHistoricalIncidents(historicalCount);

  const insertMany = db.transaction((records) => {
    const now = new Date().toISOString();
    for (const r of records) {
      insertIncidentStmt.run({
        id: r.id, category: r.category, channel: r.channel, brand: r.brand, city: r.city, store_id: r.store_id,
        archetype_id: r.archetype_id, title: r.title, description: r.description, reporter: r.reporter,
        severity: r.severity, status: r.status, origin: r.origin,
        risk_level: r.risk_level, business_impact_value: r.business_impact_value,
        rca_text: r.rca_text, fix_text: r.fix_text, sop_text: r.sop_text, resolved_by: r.resolved_by,
        requires_approval: r.requires_approval || 0, approval_team: r.approval_team || null, csat_score: r.csat_score ?? null,
        stage_history: JSON.stringify([{ stage: 'seed_historical', at: r.created_at }, { stage: 'closed', at: r.resolved_at }]),
        created_at: r.created_at, updated_at: r.resolved_at, resolved_at: r.resolved_at,
      });
    }
  });
  insertMany(historical);
  log(`[seed] inserted ${historical.length} historical incidents.`);

  // ---- Aggregate historical incidents by archetype into GraphRAG nodes ----
  log('[seed] aggregating archetypes into GraphRAG nodes...');
  const archetypes = allArchetypes();
  const byArchetype = new Map();
  for (const rec of historical) {
    const key = rec.archetype_id;
    if (!byArchetype.has(key)) byArchetype.set(key, []);
    byArchetype.get(key).push(rec);
  }

  const nodeSeeds = [];
  for (const archetype of archetypes) {
    const recs = byArchetype.get(archetype.id) || [];
    if (recs.length === 0) continue;
    const successCount = recs.filter((r) => r._success).length;
    const failureCount = recs.length - successCount;
    const totalImpact = recs.reduce((s, r) => s + r.business_impact_value, 0);
    const brands = [...new Set(recs.map((r) => r.brand))];
    const channels = [...new Set(recs.map((r) => r.channel))];
    // Use a real generated instance's natural, concrete text (not the raw template with
    // placeholders blanked out) so embeddings stay semantically close to live incident text.
    const exemplar = recs[Math.floor(recs.length / 2)];
    // The pattern was "learned" the first time it was observed, not at seed time —
    // backdating to the earliest linked incident makes the ledger-growth trend real.
    const earliestSeen = recs.reduce((min, r) => (r.created_at < min ? r.created_at : min), recs[0].created_at);
    nodeSeeds.push({
      archetype,
      recs,
      title: exemplar.title,
      description: exemplar.description,
      successCount,
      failureCount,
      totalImpact,
      brands,
      channels,
      earliestSeen,
    });
  }

  log(`[seed] computing embeddings for ${nodeSeeds.length} learned patterns...`);
  const embeddingInputs = nodeSeeds.map((n) => `${n.title}\n${n.description}\nRoot cause: ${n.archetype.rootCause}`);
  const batches = chunk(embeddingInputs, 16);
  const nodeSeedBatches = chunk(nodeSeeds, 16);
  const allEmbeddings = [];
  for (let i = 0; i < batches.length; i++) {
    log(`[seed] embedding batch ${i + 1}/${batches.length}...`);
    const embs = await embedText(batches[i], { agentName: 'seed', purpose: 'graphrag_seed' });
    allEmbeddings.push(...embs);
  }

  nodeSeeds.forEach((n, i) => {
    const confidence = n.successCount / Math.max(1, n.successCount + n.failureCount);
    insertNode({
      archetype_id: n.archetype.id,
      category: n.archetype.category,
      channels: n.channels,
      title: n.title,
      description: n.description,
      root_cause: n.archetype.rootCause,
      fix_text: n.archetype.fix,
      sop_text: n.archetype.sop,
      prevention_action: n.archetype.prevention || null,
      embedding: allEmbeddings[i],
      recurrence_count: n.recs.length,
      success_count: n.successCount,
      failure_count: n.failureCount,
      confidence_score: confidence,
      risk_level: n.archetype.riskLevel,
      business_impact_value: n.totalImpact,
      status: 'active',
      brands: n.brands,
      created_at: n.earliestSeen,
      requires_approval: n.archetype.requiresApproval ? 1 : 0,
      approval_team: n.archetype.approvalTeam || null,
      resolution_minutes_min: n.archetype.resolutionMinutes?.[0] ?? 60,
      resolution_minutes_max: n.archetype.resolutionMinutes?.[1] ?? 480,
    });
  });
  log(`[seed] created ${nodeSeeds.length} GraphRAG learning-ledger nodes from ${historical.length} historical records.`);

  // ---- Live pool ----
  log(`[seed] generating ${livePoolCount} live-feed pool records...`);
  const livePool = generateLivePool(livePoolCount);
  const insertPool = db.transaction((records) => {
    for (const r of records) {
      insertLivePoolStmt.run({
        category: r.category, channel: r.channel, brand: r.brand, city: r.city, store_id: r.store_id,
        archetype_id: r.archetype_id, title: r.title, description: r.description, reporter: r.reporter, severity: r.severity,
        business_impact_value: r.business_impact_value,
      });
    }
  });
  insertPool(livePool);
  log(`[seed] inserted ${livePool.length} live-pool records.`);

  setMeta('seeded_at', new Date().toISOString());
  setMeta('historical_count', historical.length);
  setMeta('live_pool_count', livePool.length);
  setMeta('graphrag_node_count', nodeSeeds.length);
  log('[seed] done.');
  return { historicalCount: historical.length, livePoolCount: livePool.length, nodeCount: nodeSeeds.length };
}
