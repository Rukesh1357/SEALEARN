import { chatComplete, tryParseJson } from '../modelClient.js';
import { MODELS } from '../config.js';

const SYSTEM_PROMPT = `You are the Recommendation Agent inside an enterprise retail service-failure learning platform.
Given an incident and the Analysis Agent's findings against the GraphRAG learning ledger, produce ONE crisp recommended action following the known SOP.
If the Analysis Agent flagged that this incident is correlated with other incidents on different channels sharing the same root cause, your recommendation should address the shared root cause (not just this one symptom) and note that fixing it should resolve the linked incidents too.
Respond ONLY with strict JSON: {"action_summary": string, "action_steps": string[]}
action_summary: max 120 characters, one plain sentence, no jargon. action_steps: exactly 2 short steps (max 12 words each).`;

export async function recommendAction(incident, analysis, correlations = []) {
  if (!analysis.matched) {
    return {
      needsHuman: true,
      autoResolvable: false,
      message: 'No known fix in the learning ledger. Routing to a human expert to diagnose and document it.',
    };
  }

  // Known-fix policy:
  // 1. If this failure type inherently requires sign-off from another team (finance,
  //    security, legal, etc.) — regardless of confidence — it must go through approval.
  // 2. Otherwise, high confidence + acceptable risk => the agent acts autonomously.
  const autoResolvable = !analysis.requiresApproval && analysis.confidenceScore >= 0.8 && analysis.riskLevel !== 'high';

  const correlationNote = correlations.length
    ? `\nCorrelated with ${correlations.length} incident(s) on other channels (${correlations.map((c) => c.relatedChannel).join(', ')}) sharing the same root cause: ${correlations[0].reason}`
    : '';
  const userPrompt = `Incident: ${incident.title}\nKnown fix: ${analysis.fixText}\nConfidence: ${(analysis.confidenceScore * 100).toFixed(0)}% | Risk: ${analysis.riskLevel}${analysis.requiresApproval ? ` | Requires approval from: ${analysis.approvalTeam}` : ''}${correlationNote}`;

  const { content } = await chatComplete({
    agentName: 'RecommendationAgent',
    model: MODELS.recommendation,
    purpose: 'recommend_action',
    temperature: 0.3,
    maxTokens: 160,
    jsonMode: true,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userPrompt },
    ],
  });
  const parsed = tryParseJson(content);

  return {
    needsHuman: false,
    autoResolvable,
    requiresApproval: analysis.requiresApproval,
    approvalTeam: analysis.approvalTeam,
    actionSummary: parsed?.action_summary || `Apply known fix for "${analysis.node.title}".`,
    actionSteps: (parsed?.action_steps || [analysis.fixText]).slice(0, 2),
    correlated: correlations.length > 0,
    correlationCount: correlations.length,
  };
}
