import { chatComplete, embedText, tryParseJson } from '../modelClient.js';
import { MODELS } from '../config.js';
import { activatePendingNode } from '../graphrag/store.js';

const SYSTEM_PROMPT = `You are the Learning Agent inside an enterprise retail service-failure learning platform.
A human expert has just resolved a previously-unseen incident and submitted free-text root cause analysis (RCA), fix, and SOP notes.
Your job has two parts:
1. Normalize the RCA/fix/SOP into clean, enterprise-grade documentation so the platform's GraphRAG learning ledger stays consistent for future automated matching.
2. Recommend a PREVENTION action — something concrete the organization should change (monitoring, process, automation, training) so this failure type is less likely to recur at all, not just resolved faster next time.
Respond ONLY with strict JSON: {"root_cause": string, "fix": string, "sop": string, "prevention_action": string}
Each field should be 1-3 concise sentences, professional tone, no placeholders. prevention_action must be a forward-looking, concrete non-recurrence action (e.g. "Add automated monitoring on X" / "Require Y approval before Z"), not a restatement of the fix.`;

export async function learnFromHuman(incident, nodeId, { rca, fix, sop }) {
  const userPrompt = `Incident: ${incident.title} - ${incident.description}\nCategory: ${incident.category} | Channel: ${incident.channel}\n\nHuman-submitted RCA: ${rca}\nHuman-submitted Fix: ${fix}\nHuman-submitted SOP: ${sop || 'N/A'}`;

  let normalized = { root_cause: rca, fix, sop: sop || fix, prevention_action: null };
  try {
    const { content } = await chatComplete({
      agentName: 'LearningAgent',
      model: MODELS.learning,
      purpose: 'normalize_learning',
      temperature: 0.3,
      maxTokens: 400,
      jsonMode: true,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
    });
    const parsed = tryParseJson(content);
    if (parsed?.root_cause) normalized = { prevention_action: null, ...parsed };
  } catch (e) {
    console.error('LearningAgent normalize failed, using raw input', e.message);
  }

  const embedding = await embedText(`${incident.title}\n${incident.description}\n${normalized.root_cause}`, {
    agentName: 'LearningAgent',
    purpose: 'new_node_embedding',
  });

  // A brand-new pattern starts cautious: critical-severity patterns require a human
  // sign-off the next few times too, until the fix has proven itself.
  activatePendingNode(nodeId, {
    rca: normalized.root_cause,
    fix: normalized.fix,
    sop: normalized.sop,
    embedding,
    riskLevel: incident.severity === 'critical' || incident.severity === 'high' ? 'high' : 'medium',
    businessImpactValue: incident.business_impact_value || 0,
    requiresApproval: incident.severity === 'critical',
    approvalTeam: incident.severity === 'critical' ? 'Operations Director' : null,
    preventionAction: normalized.prevention_action,
  });

  return normalized;
}
