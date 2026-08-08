import React from 'react';

export function timeAgo(iso) {
  if (!iso) return '—';
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function formatMoney(v) {
  if (v === null || v === undefined) return '—';
  if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (Math.abs(v) >= 1000) return `$${(v / 1000).toFixed(1)}K`;
  return `$${Math.round(v).toLocaleString()}`;
}

export function formatPct(v) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return `${(v * 100).toFixed(1)}%`;
}

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_RE = /(\+?\d[\d\s().-]{7,}\d)/g;
const CARD_RE = /\b(?:\d[ -]?){13,19}\b/g;

// Masks emails/phone numbers/card-like digit sequences that might appear inside free-text
// incident descriptions, so the main dashboard never renders raw customer PII.
export function maskPII(text) {
  if (!text) return text;
  return text
    .replace(EMAIL_RE, (m) => `${m.slice(0, 2)}***@***`)
    .replace(CARD_RE, (m) => `${'*'.repeat(Math.max(0, m.replace(/\D/g, '').length - 4))}${m.replace(/\D/g, '').slice(-4)}`)
    .replace(PHONE_RE, (m) => `${m.slice(0, 2)}${'*'.repeat(Math.max(0, m.length - 4))}${m.slice(-2)}`);
}

// A reported customer/employee name becomes "First L." — enough for staff context without
// exposing the full identity on-screen.
export function maskName(name) {
  if (!name || typeof name !== 'string') return name;
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

export function StatusBadge({ status }) {
  return <span className={`badge status-${status}`}>{(status || '').replace(/_/g, ' ')}</span>;
}
export function CategoryBadge({ category }) {
  return <span className={`badge cat-${category}`}>{category === 'customer_complaint' ? 'Customer Complaint' : 'Internal Failure'}</span>;
}
export function RiskBadge({ risk }) {
  return <span className={`badge risk-${risk || 'unknown'}`}>{risk || 'unknown'} risk</span>;
}

export const STAGE_LABELS = {
  received: 'Received by Orchestrator',
  reconstructing: 'Reconstruct Agent working',
  reconstructed: 'Reconstructed',
  analyzing: 'Analysis Agent searching GraphRAG',
  analyzed: 'Analysis complete',
  recommending: 'Recommendation Agent deciding',
  fulfilling: 'Fulfilling — real-world action in progress',
  auto_resolved: 'Auto-resolved by Recommendation Agent',
  awaiting_approval: 'Awaiting human approval',
  approved: 'Approved by human',
  rejected: 'Rejected by human',
  awaiting_human: 'No match — awaiting human troubleshooting',
  learning: 'Learning Agent updating GraphRAG',
  closed: 'Closed & learned',
  error: 'Pipeline error',
};
