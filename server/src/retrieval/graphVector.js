// Graph + Vector path — dependency / relationship queries.
// Vector search finds the anchor pattern(s); graph traversal over graphrag_edges
// pulls the actual incidents that reinforced each pattern (the "relationship" data
// a pure vector search can't answer: "how many times", "which incidents", "trend").
import { db } from '../db.js';
import { topKNodes } from '../graphrag/store.js';

export function dependencyRetrieve(embedding, { category, k = 3 } = {}) {
  let candidates = topKNodes(embedding, k + 3);
  if (category) candidates = candidates.filter((c) => c.node.category === category);
  candidates = candidates.filter((c) => c.similarity >= 0.4).slice(0, k);
  if (candidates.length === 0) return { found: false };

  const results = candidates.map(({ node, similarity }) => {
    const linkedIncidents = db.prepare(`
      SELECT ge.incident_id, ge.similarity, ge.matched_at, i.title, i.brand, i.channel, i.status, i.created_at
      FROM graphrag_edges ge JOIN incidents i ON i.id = ge.incident_id
      WHERE ge.node_id = ? ORDER BY ge.matched_at DESC LIMIT 6
    `).all(node.id);
    return { node, similarity, linkedIncidents };
  });

  const contextBlock = results.map(({ node, similarity, linkedIncidents }) => {
    const incidentLines = linkedIncidents.length
      ? linkedIncidents.map((i) => `    - ${i.brand || 'N/A'} / ${i.channel}: "${i.title}" (${i.status}, ${new Date(i.matched_at).toLocaleDateString()})`).join('\n')
      : '    (no individually-linked live incidents recorded yet — recurrence count reflects historical seed data)';
    return `Pattern "${node.title}" [${(similarity * 100).toFixed(0)}% match] — seen ${node.recurrence_count}× total, ${(node.confidence_score * 100).toFixed(0)}% fix confidence, ${node.risk_level} risk.\n  Root cause: ${node.root_cause}\n  Recently linked incidents:\n${incidentLines}`;
  }).join('\n\n');

  return { found: true, results, contextBlock };
}
