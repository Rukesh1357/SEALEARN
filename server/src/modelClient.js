import { v4 as uuid } from 'uuid';
import { GENAI, MODELS } from './config.js';
import { db } from './db.js';
import { recordGovernanceEvent } from './governance.js';

const insertUsage = db.prepare(`
  INSERT INTO model_usage_log
    (id, ts, agent_name, model_id, purpose, latency_ms, prompt_tokens, completion_tokens, total_tokens, success, error_text,
     retry_attempt, parse_ok, content_filtered, filter_categories)
  VALUES (@id, @ts, @agent_name, @model_id, @purpose, @latency_ms, @prompt_tokens, @completion_tokens, @total_tokens, @success, @error_text,
     @retry_attempt, @parse_ok, @content_filtered, @filter_categories)
`);

function logUsage({ agentName, modelId, purpose, latencyMs, usage, success, error, retryAttempt = 0, parseOk = 1, contentFiltered = false, filterCategories = null }) {
  try {
    insertUsage.run({
      id: uuid(),
      ts: new Date().toISOString(),
      agent_name: agentName,
      model_id: modelId,
      purpose: purpose || null,
      latency_ms: latencyMs,
      prompt_tokens: usage?.prompt_tokens ?? null,
      completion_tokens: usage?.completion_tokens ?? null,
      total_tokens: usage?.total_tokens ?? null,
      success: success ? 1 : 0,
      error_text: error || null,
      retry_attempt: retryAttempt,
      parse_ok: parseOk ? 1 : 0,
      content_filtered: contentFiltered ? 1 : 0,
      filter_categories: filterCategories ? JSON.stringify(filterCategories) : null,
    });
  } catch (e) {
    console.error('usage log failed', e.message);
  }
}

// Azure-OpenAI-compatible responses attach real moderation results to the completion —
// this reads the actual signal the API already computed rather than fabricating one.
function extractContentFilter(resp) {
  const results = resp?.choices?.[0]?.content_filter_results || resp?.prompt_filter_results?.[0]?.content_filter_results;
  if (!results) return { filtered: false, categories: null };
  const flagged = Object.entries(results).filter(([, v]) => v && (v.filtered === true || (typeof v.severity === 'string' && v.severity !== 'safe')));
  return { filtered: flagged.length > 0, categories: flagged.length ? Object.fromEntries(flagged) : null };
}

// Every attempt is logged individually — including ones that fail and are silently retried —
// so the platform's reported success rate reflects what actually happened on the wire instead
// of only the final (usually successful) outcome.
async function withRetry(fn, { retries = 2, onAttemptError } = {}) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      const result = await fn();
      return { result, attempt: i };
    } catch (e) {
      lastErr = e;
      onAttemptError?.(i, e);
      if (i < retries) await new Promise((r) => setTimeout(r, 500 * (i + 1)));
    }
  }
  throw lastErr;
}

// gpt-5-family models behind this proxy reject any temperature other than the
// implicit default (1) unless reasoning_effort is set — simplest to just omit it.
function supportsCustomTemperature(modelId) {
  return !/gpt-5/i.test(modelId);
}

export async function chatComplete({ agentName, model, messages, purpose, temperature = 0.4, maxTokens = 700, jsonMode = false }) {
  const start = Date.now();
  const modelId = model || MODELS.reconstruct;
  try {
    const body = {
      model: modelId,
      messages,
      max_tokens: maxTokens,
    };
    if (supportsCustomTemperature(modelId)) body.temperature = temperature;
    if (jsonMode) body.response_format = { type: 'json_object' };

    const { result: resp, attempt } = await withRetry(async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 45000);
      try {
        const r = await fetch(`${GENAI.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${GENAI.apiKey}`,
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        if (!r.ok) {
          const text = await r.text().catch(() => '');
          throw new Error(`HTTP ${r.status}: ${text.slice(0, 300)}`);
        }
        return r.json();
      } finally {
        clearTimeout(timeout);
      }
    }, {
      onAttemptError: (i, e) => logUsage({ agentName, modelId, purpose, latencyMs: Date.now() - start, success: false, error: e.message, retryAttempt: i }),
    });

    const latencyMs = Date.now() - start;
    const content = resp?.choices?.[0]?.message?.content ?? '';
    const { filtered, categories } = extractContentFilter(resp);
    const parseOk = jsonMode ? tryParseJson(content) !== null : true;

    logUsage({ agentName, modelId, purpose, latencyMs, usage: resp?.usage, success: true, retryAttempt: attempt, parseOk, contentFiltered: filtered, filterCategories: categories });

    if (filtered) {
      recordGovernanceEvent({ eventType: 'policy_violation', agentName, modelId, detail: { purpose, categories } });
    }
    if (jsonMode && !parseOk) {
      recordGovernanceEvent({ eventType: 'output_parse_failure', agentName, modelId, detail: { purpose, snippet: content.slice(0, 200) } });
    }

    return { content, usage: resp?.usage, latencyMs, raw: resp, parseOk, contentFiltered: filtered };
  } catch (e) {
    const latencyMs = Date.now() - start;
    logUsage({ agentName, modelId, purpose, latencyMs, success: false, error: e.message });
    recordGovernanceEvent({ eventType: 'retry_exhausted', agentName, modelId, detail: { purpose, error: e.message } });
    throw e;
  }
}

export async function embedText(input, { agentName = 'graphrag', purpose = 'embedding' } = {}) {
  const start = Date.now();
  const modelId = MODELS.embedding;
  try {
    const { result: resp, attempt } = await withRetry(async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 45000);
      try {
        const r = await fetch(`${GENAI.baseUrl}/embeddings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${GENAI.apiKey}`,
          },
          body: JSON.stringify({ model: modelId, input }),
          signal: controller.signal,
        });
        if (!r.ok) {
          const text = await r.text().catch(() => '');
          throw new Error(`HTTP ${r.status}: ${text.slice(0, 300)}`);
        }
        return r.json();
      } finally {
        clearTimeout(timeout);
      }
    }, {
      onAttemptError: (i, e) => logUsage({ agentName, modelId, purpose, latencyMs: Date.now() - start, success: false, error: e.message, retryAttempt: i }),
    });
    const latencyMs = Date.now() - start;
    logUsage({ agentName, modelId, purpose, latencyMs, usage: resp?.usage, success: true, retryAttempt: attempt });
    if (Array.isArray(input)) return resp.data.map((d) => d.embedding);
    return resp.data[0].embedding;
  } catch (e) {
    const latencyMs = Date.now() - start;
    logUsage({ agentName, modelId, purpose, latencyMs, success: false, error: e.message });
    recordGovernanceEvent({ eventType: 'retry_exhausted', agentName, modelId, detail: { purpose, error: e.message } });
    throw e;
  }
}

export async function transcribeAudio(buffer, { filename = 'voice.webm', mimeType = 'audio/webm', agentName = 'VoiceAssistant', purpose = 'voice_transcription' } = {}) {
  const start = Date.now();
  const modelId = MODELS.voice;
  try {
    const { result: resp, attempt } = await withRetry(async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 45000);
      try {
        const form = new FormData();
        form.append('model', modelId);
        form.append('file', new Blob([buffer], { type: mimeType }), filename);
        const r = await fetch(`${GENAI.baseUrl}/audio/transcriptions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${GENAI.apiKey}` },
          body: form,
          signal: controller.signal,
        });
        if (!r.ok) {
          const text = await r.text().catch(() => '');
          throw new Error(`HTTP ${r.status}: ${text.slice(0, 300)}`);
        }
        return r.json();
      } finally {
        clearTimeout(timeout);
      }
    }, {
      retries: 1,
      onAttemptError: (i, e) => logUsage({ agentName, modelId, purpose, latencyMs: Date.now() - start, success: false, error: e.message, retryAttempt: i }),
    });
    const latencyMs = Date.now() - start;
    logUsage({ agentName, modelId, purpose, latencyMs, success: true, retryAttempt: attempt });
    return resp.text || '';
  } catch (e) {
    const latencyMs = Date.now() - start;
    logUsage({ agentName, modelId, purpose, latencyMs, success: false, error: e.message });
    recordGovernanceEvent({ eventType: 'retry_exhausted', agentName, modelId, detail: { purpose, error: e.message } });
    throw e;
  }
}

export function tryParseJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch {
        return null;
      }
    }
    return null;
  }
}
