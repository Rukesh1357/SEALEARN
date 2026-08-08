import { chatComplete, embedText, tryParseJson } from '../modelClient.js';
import { MODELS } from '../config.js';
import { findBestMatch } from '../graphrag/store.js';

const SYSTEM_PROMPT = `You are the Analysis Agent inside an enterprise retail service-failure learning platform.
You are given a refined incident description and, if found, a matching historical pattern from the GraphRAG learning ledger (with recurrence count, resolution success/failure history, confidence score, risk level, root cause, fix, SOP, and business impact).
Write ONE crisp sentence (max 25 words) stating whether this is a known recurring pattern and the key number that matters (recurrence count or confidence).
Respond ONLY with strict JSON: {"narrative": string}`;

export async function analyzeIncident(incident, reconstructed) {
  const embedding = await embedText(reconstructed.refinedText, { agentName: 'AnalysisAgent', purpose: 'similarity_search' });
  const { match, similarity } = findBestMatch(embedding, { category: incident.category, threshold: 0.52 });

  if (!match) {
    return {
      matched: false,
      similarity,
      embedding,
      narrative: `No match in the learning ledger (${(similarity * 100).toFixed(0)}% best similarity) — new pattern, needs human review.`,
    };
  }

  const successRate = match.confidence_score;

  const userPrompt = `Incident: ${reconstructed.refinedTitle}\n\nMatched pattern (similarity ${(similarity * 100).toFixed(1)}%): "${match.title}"\nSeen ${match.recurrence_count} times, ${(successRate * 100).toFixed(1)}% confidence, ${match.risk_level} risk.`;

  const { content } = await chatComplete({
    agentName: 'AnalysisAgent',
    model: MODELS.analysis,
    purpose: 'analyze_match',
    temperature: 0.3,
    maxTokens: 100,
    jsonMode: true,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userPrompt },
    ],
  });
  const parsed = tryParseJson(content);

  return {
    matched: true,
    similarity,
    embedding,
    node: match,
    recurrenceCount: match.recurrence_count,
    successCount: match.success_count,
    failureCount: match.failure_count,
    confidenceScore: successRate,
    riskLevel: match.risk_level,
    fixText: match.fix_text,
    sopText: match.sop_text,
    rootCause: match.root_cause,
    historicalBusinessImpact: match.business_impact_value,
    requiresApproval: !!match.requires_approval,
    approvalTeam: match.approval_team || null,
    resolutionMinutesRange: [match.resolution_minutes_min || 60, match.resolution_minutes_max || 480],
    narrative: parsed?.narrative || `Matches "${match.title}" — seen ${match.recurrence_count}× before, ${(successRate * 100).toFixed(0)}% confidence.`,
  };
}
