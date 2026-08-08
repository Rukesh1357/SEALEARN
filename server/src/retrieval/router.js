// Lightweight, zero-latency intent classifier for the hybrid retriever.
// Keeps the chat assistant fast (no extra LLM round-trip just to route the query).

const DEPENDENCY_KEYWORDS = [
  'related', 'relationship', 'depend', 'linked', 'connected', 'connection',
  'similar pattern', 'recurrence', 'recurring', 'chain', 'trend', 'how many times',
  'root cause chain', 'which incidents', 'history of', 'over time', 'across brands',
  'across stores', 'correlat', 'cascad', 'impact of', 'downstream', 'upstream',
];

const DOCUMENT_KEYWORDS = [
  'document', 'attachment', 'uploaded', 'the file', 'my file', 'pdf', ' doc ',
  'screenshot', 'report i uploaded', 'what does the file say', 'attached file',
];

export function classifyIntent(message) {
  const m = ` ${message.toLowerCase()} `;
  if (DEPENDENCY_KEYWORDS.some((k) => m.includes(k))) return 'dependency';
  if (DOCUMENT_KEYWORDS.some((k) => m.includes(k))) return 'document';
  return 'faq';
}

const SOP_KEYWORDS = ['sop', 'procedure', 'standard operating', 'download', 'runbook', 'playbook'];
export function wantsSopDownload(message) {
  const m = message.toLowerCase();
  return SOP_KEYWORDS.some((k) => m.includes(k));
}
