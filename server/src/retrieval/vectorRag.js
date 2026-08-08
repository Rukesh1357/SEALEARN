// Pure Vector RAG path — simple FAQs. Single best GraphRAG node match, no graph traversal.
import { findBestMatch } from '../graphrag/store.js';

export function faqRetrieve(embedding, category) {
  const { match, similarity } = findBestMatch(embedding, { category, threshold: 0.35 });
  if (!match) return { found: false, similarity };
  return {
    found: true,
    similarity,
    node: match,
    contextBlock: `Pattern: "${match.title}" (category: ${match.category}, recurrence: ${match.recurrence_count}, confidence: ${(match.confidence_score * 100).toFixed(0)}%, risk: ${match.risk_level})\nRoot cause: ${match.root_cause}\nFix: ${match.fix_text}\nSOP: ${match.sop_text}\nBusiness impact to date: $${Math.round(match.business_impact_value).toLocaleString()}`,
  };
}
