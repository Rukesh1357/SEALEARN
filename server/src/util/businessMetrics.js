// Shared helpers so historical seed data and the live agent pipeline compute
// realistic resolution timing and CSAT the same way.

const DEFAULT_RESOLUTION_RANGE = [180, 1440]; // 3h - 1 day, used when no archetype match exists
const NOVEL_RESOLUTION_RANGE = [1440, 4320]; // 1-3 days: brand-new pattern, first-time human troubleshooting

export function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Picks a realistic fulfillment duration (in minutes) for a resolved incident.
// AI diagnosis/recommendation itself takes seconds — this models the real-world
// time for the fix to actually land (refund posting, replacement shipped & delivered,
// approval review, technician dispatch, etc.), which is what the business cares about.
export function pickResolutionMinutes(range) {
  const [min, max] = Array.isArray(range) && range.length === 2 ? range : DEFAULT_RESOLUTION_RANGE;
  return randInt(min, max);
}

export function novelResolutionMinutes() {
  return randInt(...NOVEL_RESOLUTION_RANGE);
}

export function resolvedAtFromMinutes(createdAtIso, minutes) {
  return new Date(new Date(createdAtIso).getTime() + minutes * 60 * 1000).toISOString();
}

// The AI's decision (analysis + recommendation) genuinely takes only seconds — that part
// should stay fast. But the real-world fulfillment those minutes/hours represent (refund
// posting, technician dispatch, approval review, replacement shipped) should NOT appear to
// complete in that same instant on the live workflow view. This maps the realistic
// resolution-minutes figure (used for MTTR/business reporting) onto a short but genuinely
// observable wall-clock window, so the incident visibly sits in a "fulfilling" state before
// flipping to resolved — proportional to how long the real fix is claimed to take, capped so
// a demo watching it never waits more than ~2 minutes.
const FULFILLMENT_MIN_SECONDS = 10;
const FULFILLMENT_MAX_SECONDS = 120;
const FULFILLMENT_SECONDS_PER_MINUTE = 0.15;

export function simulatedFulfillmentSeconds(minutes) {
  const seconds = Math.round((minutes || 0) * FULFILLMENT_SECONDS_PER_MINUTE);
  return Math.min(FULFILLMENT_MAX_SECONDS, Math.max(FULFILLMENT_MIN_SECONDS, seconds));
}

export function fulfillmentDueAtFromMinutes(minutes) {
  return new Date(Date.now() + simulatedFulfillmentSeconds(minutes) * 1000).toISOString();
}

// Synthetic CSAT (0-100) — grounded in real drivers: how the incident was resolved,
// how confident the fix was, and how severe the original issue was.
export function computeCsat({ resolvedBy, severity = 'medium', confidenceScore = 0.75, success = true }) {
  let base;
  if (resolvedBy === 'ai_auto') base = 93;
  else if (resolvedBy === 'human_approved') base = 86;
  else if (resolvedBy === 'human') base = 78; // novel pattern, more friction/back-and-forth
  else base = 80;

  const severityPenalty = { low: 0, medium: 2, high: 6, critical: 12 }[severity] ?? 3;
  const confidencePenalty = (1 - confidenceScore) * 10;
  const failurePenalty = success ? 0 : 20;
  const jitter = (Math.random() - 0.5) * 10;

  const score = base - severityPenalty - confidencePenalty - failurePenalty + jitter;
  return Math.max(30, Math.min(100, Math.round(score)));
}
