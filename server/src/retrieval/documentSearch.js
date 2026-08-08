// Vector search restricted to indexed uploaded documents (not the GraphRAG ledger).
import { db } from '../db.js';
import { cosineSim } from '../graphrag/store.js';

export function documentRetrieve(embedding, { k = 3 } = {}) {
  const rows = db.prepare(`SELECT * FROM documents WHERE embedding IS NOT NULL`).all();
  if (rows.length === 0) return { found: false };
  const scored = rows
    .map((r) => ({ doc: r, similarity: cosineSim(embedding, JSON.parse(r.embedding)) }))
    .sort((a, b) => b.similarity - a.similarity)
    .filter((s) => s.similarity >= 0.35)
    .slice(0, k);
  if (scored.length === 0) return { found: false };

  const contextBlock = scored.map(({ doc, similarity }) =>
    `Document "${doc.filename}" [${(similarity * 100).toFixed(0)}% match]:\n${(doc.content_text || '').slice(0, 800)}`
  ).join('\n\n');

  return { found: true, matches: scored, contextBlock };
}
