import { getIncident, appendStage, updateIncident } from '../incidentsRepo.js';
import { broadcast } from '../ws.js';
import { reconstructIncident } from './reconstruct.js';
import { analyzeIncident } from './analysis.js';
import { findCorrelations, recordCorrelations } from './correlation.js';
import { recommendAction } from './recommendation.js';
import { learnFromHuman } from './learning.js';
import { createPendingNode, recordEdge, updateNodeStats, getNode } from '../graphrag/store.js';
import { pickResolutionMinutes, novelResolutionMinutes, resolvedAtFromMinutes, computeCsat, fulfillmentDueAtFromMinutes } from '../util/businessMetrics.js';
import { recordGovernanceEvent } from '../governance.js';

function emit(incident, extra = {}) {
  broadcast('incident:update', { ...incident, ...extra });
}

export async function processIncident(incidentId) {
  let incident = getIncident(incidentId);
  if (!incident) return;
  broadcast('incident:new', incident);

  try {
    // ---- Stage 1: Orchestrator -> Reconstruct Agent ----
    updateIncident(incidentId, { status: 'reconstructing' });
    incident = appendStage(incidentId, 'reconstructing', { agent: 'ReconstructAgent' });
    emit(incident);

    const reconstructed = await reconstructIncident(incident);
    updateIncident(incidentId, { reconstructed_text: reconstructed.refinedText });
    incident = appendStage(incidentId, 'reconstructed', {
      agent: 'ReconstructAgent',
      refinedTitle: reconstructed.refinedTitle,
      refinedSummary: reconstructed.refinedSummary,
    });
    emit(incident);

    // ---- Stage 2: Orchestrator -> Analysis Agent (GraphRAG search) ----
    updateIncident(incidentId, { status: 'analyzing' });
    incident = appendStage(incidentId, 'analyzing', { agent: 'AnalysisAgent' });
    emit(incident);

    const analysis = await analyzeIncident(incident, reconstructed);

    if (!analysis.matched) {
      // No match: orchestrator creates a new pending GraphRAG record and routes to human
      const nodeId = createPendingNode({
        category: incident.category,
        channel: incident.channel,
        title: reconstructed.refinedTitle,
        description: reconstructed.refinedDescription,
        brand: incident.brand,
      });
      updateIncident(incidentId, {
        status: 'awaiting_human',
        matched_node_id: nodeId,
        match_similarity: analysis.similarity,
        confidence_score: 0,
        risk_level: 'unknown',
      });
      incident = appendStage(incidentId, 'awaiting_human', {
        agent: 'AnalysisAgent',
        narrative: analysis.narrative,
        newGraphNodeId: nodeId,
      });
      broadcast('graphrag:new_pending', { nodeId, incidentId });
      emit(incident);
      return incident;
    }

    incident = appendStage(incidentId, 'analyzed', {
      agent: 'AnalysisAgent',
      matchedNodeId: analysis.node.id,
      matchedTitle: analysis.node.title,
      similarity: analysis.similarity,
      narrative: analysis.narrative,
      recurrenceCount: analysis.recurrenceCount,
      confidenceScore: analysis.confidenceScore,
      riskLevel: analysis.riskLevel,
    });
    updateIncident(incidentId, {
      matched_node_id: analysis.node.id,
      match_similarity: analysis.similarity,
      recurrence_count: analysis.recurrenceCount,
      recurrence_rate: Math.min(100, analysis.recurrenceCount / 5),
      resolution_success_rate: analysis.confidenceScore,
      confidence_score: analysis.confidenceScore,
      risk_level: analysis.riskLevel,
      rca_text: analysis.rootCause,
      fix_text: analysis.fixText,
      sop_text: analysis.sopText,
      requires_approval: analysis.requiresApproval ? 1 : 0,
      approval_team: analysis.approvalTeam,
      prevention_action: analysis.node.prevention_action || null,
    });
    emit(incident);

    // ---- Stage 2b: Analysis Agent -> cross-channel correlation check ----
    // Looks for other recently-received incidents on different channels that trace back to
    // the same underlying root cause (e.g. a customer login complaint + an internal AD-server
    // incident), so the platform surfaces the real systemic issue instead of treating them as
    // unrelated one-offs.
    const correlations = findCorrelations(incident, analysis);
    if (correlations.length) {
      recordCorrelations(incident, correlations);
      incident = appendStage(incidentId, 'correlated', {
        agent: 'AnalysisAgent',
        correlations: correlations.map((c) => ({
          relatedIncidentId: c.relatedIncidentId, relatedTitle: c.relatedTitle, relatedChannel: c.relatedChannel,
          reason: c.reason, confidence: c.confidence,
        })),
      });
      broadcast('correlation:new', { incidentId, relatedIds: correlations.map((c) => c.relatedIncidentId) });
      emit(incident);
    }

    // ---- Stage 3: Orchestrator -> Recommendation Agent ----
    updateIncident(incidentId, { status: 'recommending' });
    incident = appendStage(incidentId, 'recommending', { agent: 'RecommendationAgent' });
    emit(incident);

    const recommendation = await recommendAction(incident, analysis, correlations);
    updateIncident(incidentId, {
      recommended_action: JSON.stringify(recommendation),
      auto_resolvable: recommendation.autoResolvable ? 1 : 0,
    });

    if (recommendation.autoResolvable) {
      // Known fix, no cross-team approval required, high confidence: act autonomously.
      // The AI's decision itself takes seconds, but real-world fulfillment (refund posting,
      // replacement shipped, technician dispatched, etc.) takes realistic wall-clock time.
      // resolved_at carries the REALISTIC business-reported duration (for MTTR/reporting);
      // the incident sits in 'fulfilling' — visibly in-flight on the workflow view — until
      // the fulfillment sweep flips it to 'resolved' after a short-but-real, proportional
      // wall-clock wait (see simulatedFulfillmentSeconds), instead of resolving instantly.
      const minutes = pickResolutionMinutes(analysis.resolutionMinutesRange);
      const resolvedAt = resolvedAtFromMinutes(incident.created_at, minutes);
      const csat = computeCsat({ resolvedBy: 'ai_auto', severity: incident.severity, confidenceScore: analysis.confidenceScore, success: true });

      updateNodeStats(analysis.node.id, { success: true, businessImpactDelta: incident.business_impact_value || 0, brand: incident.brand });
      recordEdge(analysis.node.id, incidentId, analysis.similarity);
      updateIncident(incidentId, {
        status: 'fulfilling', resolved_by: 'ai_auto', resolved_at: resolvedAt, csat_score: csat,
        fulfillment_due_at: fulfillmentDueAtFromMinutes(minutes),
      });
      incident = appendStage(incidentId, 'fulfilling', {
        agent: 'RecommendationAgent',
        actionSummary: recommendation.actionSummary,
        actionSteps: recommendation.actionSteps,
        etaMinutes: minutes,
      });
      broadcast('graphrag:update', { nodeId: analysis.node.id });
      emit(incident);
    } else {
      updateIncident(incidentId, { status: 'awaiting_approval' });
      const reason = recommendation.requiresApproval
        ? `This failure type requires sign-off from ${recommendation.approvalTeam} before action can be taken.`
        : 'Confidence below auto-action threshold or risk level requires human sign-off.';
      incident = appendStage(incidentId, 'awaiting_approval', {
        agent: 'RecommendationAgent',
        actionSummary: recommendation.actionSummary,
        actionSteps: recommendation.actionSteps,
        reason,
        approvalTeam: recommendation.approvalTeam,
      });
      emit(incident);
    }
    return incident;
  } catch (err) {
    console.error('Orchestrator pipeline error for', incidentId, err);
    updateIncident(incidentId, { status: 'error' });
    incident = appendStage(incidentId, 'error', { error: err.message });
    emit(incident);
    return incident;
  }
}

export async function approveRecommendation(incidentId) {
  let incident = getIncident(incidentId);
  if (!incident || incident.status !== 'awaiting_approval') throw new Error('Incident not awaiting approval');

  let minutes = pickResolutionMinutes();
  if (incident.matched_node_id) {
    const node = getNode(incident.matched_node_id);
    if (node) minutes = pickResolutionMinutes([node.resolution_minutes_min, node.resolution_minutes_max]);
    updateNodeStats(incident.matched_node_id, { success: true, businessImpactDelta: incident.business_impact_value || 0, brand: incident.brand });
    recordEdge(incident.matched_node_id, incidentId, incident.match_similarity);
    broadcast('graphrag:update', { nodeId: incident.matched_node_id });
  }
  const resolvedAt = resolvedAtFromMinutes(incident.created_at, minutes);
  const csat = computeCsat({ resolvedBy: 'human_approved', severity: incident.severity, confidenceScore: incident.confidence_score || 0.75, success: true });

  updateIncident(incidentId, {
    status: 'fulfilling', resolved_by: 'human_approved', resolved_at: resolvedAt, csat_score: csat,
    fulfillment_due_at: fulfillmentDueAtFromMinutes(minutes),
  });
  incident = appendStage(incidentId, 'fulfilling', { agent: 'Human', approvedBy: incident.approval_team || 'Reviewer', etaMinutes: minutes });
  emit(incident);
  return incident;
}

export async function rejectRecommendation(incidentId, reason) {
  let incident = getIncident(incidentId);
  if (!incident) throw new Error('Incident not found');
  if (incident.matched_node_id) {
    updateNodeStats(incident.matched_node_id, { success: false, brand: incident.brand });
    broadcast('graphrag:update', { nodeId: incident.matched_node_id });
  }
  updateIncident(incidentId, { status: 'awaiting_human' });
  incident = appendStage(incidentId, 'rejected', { agent: 'Human', reason: reason || 'Recommended action rejected by reviewer.' });
  recordGovernanceEvent({
    eventType: 'human_override', agentName: 'RecommendationAgent', incidentId, category: incident.category,
    detail: { reason: reason || 'Recommended action rejected by reviewer.', matchedNodeId: incident.matched_node_id },
  });
  emit(incident);
  return incident;
}

export async function humanResolve(incidentId, { rca, fix, sop, attachments = [] }) {
  let incident = getIncident(incidentId);
  if (!incident) throw new Error('Incident not found');
  const nodeId = incident.matched_node_id;
  if (!nodeId) throw new Error('No pending GraphRAG node linked to this incident');

  incident = appendStage(incidentId, 'learning', { agent: 'LearningAgent' });
  emit(incident);

  const normalized = await learnFromHuman(incident, nodeId, { rca, fix, sop });

  // Brand-new pattern: first-time human troubleshooting takes realistically longer.
  const minutes = novelResolutionMinutes();
  const resolvedAt = resolvedAtFromMinutes(incident.created_at, minutes);
  const csat = computeCsat({ resolvedBy: 'human', severity: incident.severity, confidenceScore: 0.6, success: true });

  updateIncident(incidentId, {
    status: 'closed',
    resolved_by: 'human',
    resolved_at: resolvedAt,
    csat_score: csat,
    rca_text: normalized.root_cause,
    fix_text: normalized.fix,
    sop_text: normalized.sop,
    prevention_action: normalized.prevention_action || null,
    confidence_score: 0.6,
    risk_level: incident.severity === 'critical' || incident.severity === 'high' ? 'high' : 'medium',
    attachments,
  });
  incident = appendStage(incidentId, 'closed', { agent: 'LearningAgent', nodeId });
  broadcast('graphrag:update', { nodeId });
  broadcast('graphrag:activated', { nodeId });
  emit(incident);
  return incident;
}
