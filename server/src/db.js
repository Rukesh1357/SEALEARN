import Database from 'better-sqlite3';
import fs from 'node:fs';
import { DATA_DIR, DB_PATH, UPLOADS_DIR } from './config.js';

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS incidents (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  channel TEXT NOT NULL,
  brand TEXT,
  city TEXT,
  store_id TEXT,
  archetype_id TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  reporter TEXT,
  severity TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  origin TEXT NOT NULL DEFAULT 'live',
  reconstructed_text TEXT,
  matched_node_id TEXT,
  match_similarity REAL,
  recurrence_count INTEGER,
  recurrence_rate REAL,
  resolution_success_rate REAL,
  confidence_score REAL,
  risk_level TEXT,
  business_impact_value REAL,
  recommended_action TEXT,
  auto_resolvable INTEGER DEFAULT 0,
  rca_text TEXT,
  fix_text TEXT,
  sop_text TEXT,
  resolved_by TEXT,
  requires_approval INTEGER DEFAULT 0,
  approval_team TEXT,
  csat_score REAL,
  prevention_action TEXT,
  correlated_incident_ids TEXT NOT NULL DEFAULT '[]',
  correlation_reason TEXT,
  fulfillment_due_at TEXT,
  stage_history TEXT NOT NULL DEFAULT '[]',
  attachments TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  resolved_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_incidents_category ON incidents(category);
CREATE INDEX IF NOT EXISTS idx_incidents_channel ON incidents(channel);
CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents(status);
CREATE INDEX IF NOT EXISTS idx_incidents_created ON incidents(created_at);

CREATE TABLE IF NOT EXISTS graphrag_nodes (
  id TEXT PRIMARY KEY,
  archetype_id TEXT,
  category TEXT NOT NULL,
  channels TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  root_cause TEXT,
  fix_text TEXT,
  sop_text TEXT,
  embedding TEXT NOT NULL,
  recurrence_count INTEGER NOT NULL DEFAULT 0,
  success_count INTEGER NOT NULL DEFAULT 0,
  failure_count INTEGER NOT NULL DEFAULT 0,
  confidence_score REAL NOT NULL DEFAULT 0,
  risk_level TEXT NOT NULL DEFAULT 'medium',
  business_impact_value REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  brands TEXT,
  requires_approval INTEGER DEFAULT 0,
  approval_team TEXT,
  resolution_minutes_min INTEGER DEFAULT 60,
  resolution_minutes_max INTEGER DEFAULT 480,
  prevention_action TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_nodes_category ON graphrag_nodes(category);

-- Cross-channel correlations the Analysis Agent has detected between incidents that
-- likely share the same underlying root cause (e.g. an AD outage causing a wave of
-- login-failure complaints). Also doubles as the learning-memory record of which
-- archetype pairs tend to co-occur, so future correlation checks get faster/smarter.
CREATE TABLE IF NOT EXISTS correlations (
  id TEXT PRIMARY KEY,
  primary_incident_id TEXT NOT NULL,
  related_incident_id TEXT NOT NULL,
  primary_archetype_id TEXT,
  related_archetype_id TEXT,
  reason TEXT,
  confidence REAL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_correlations_primary ON correlations(primary_incident_id);
CREATE INDEX IF NOT EXISTS idx_correlations_archetypes ON correlations(primary_archetype_id, related_archetype_id);

CREATE TABLE IF NOT EXISTS graphrag_edges (
  id TEXT PRIMARY KEY,
  node_id TEXT NOT NULL,
  incident_id TEXT NOT NULL,
  similarity REAL,
  matched_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_edges_node ON graphrag_edges(node_id);

CREATE TABLE IF NOT EXISTS model_usage_log (
  id TEXT PRIMARY KEY,
  ts TEXT NOT NULL,
  agent_name TEXT NOT NULL,
  model_id TEXT NOT NULL,
  purpose TEXT,
  latency_ms INTEGER,
  prompt_tokens INTEGER,
  completion_tokens INTEGER,
  total_tokens INTEGER,
  success INTEGER NOT NULL DEFAULT 1,
  error_text TEXT,
  retry_attempt INTEGER NOT NULL DEFAULT 0,
  parse_ok INTEGER NOT NULL DEFAULT 1,
  content_filtered INTEGER NOT NULL DEFAULT 0,
  filter_categories TEXT
);
CREATE INDEX IF NOT EXISTS idx_usage_ts ON model_usage_log(ts);
CREATE INDEX IF NOT EXISTS idx_usage_model ON model_usage_log(model_id);

-- Governance & recovery event stream — backs the SEALEARN AI Governance and Recovery
-- Actions sections: retries, human overrides of AI recommendations, safety-guardrail
-- flags, format/schema (hallucination-proxy) failures, and self-healing auto-restarts.
CREATE TABLE IF NOT EXISTS governance_events (
  id TEXT PRIMARY KEY,
  ts TEXT NOT NULL,
  event_type TEXT NOT NULL,
  agent_name TEXT,
  model_id TEXT,
  incident_id TEXT,
  category TEXT,
  detail TEXT
);
CREATE INDEX IF NOT EXISTS idx_governance_ts ON governance_events(ts);
CREATE INDEX IF NOT EXISTS idx_governance_type ON governance_events(event_type);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  attachments TEXT DEFAULT '[]',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chat_session ON chat_messages(session_id);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  incident_id TEXT,
  filename TEXT NOT NULL,
  stored_as TEXT NOT NULL,
  mime_type TEXT,
  content_text TEXT,
  embedding TEXT,
  uploaded_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_documents_incident ON documents(incident_id);

CREATE TABLE IF NOT EXISTS live_pool (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL,
  channel TEXT NOT NULL,
  brand TEXT,
  city TEXT,
  store_id TEXT,
  archetype_id TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  reporter TEXT,
  severity TEXT,
  business_impact_value REAL,
  consumed INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff', -- 'executive' | 'staff'
  department TEXT,
  avatar_initials TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_users_department ON users(department);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS password_resets (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);
`);

// Lightweight migration for columns added after a DB was first created — CREATE TABLE IF
// NOT EXISTS above is a no-op on an existing table, so new columns need an explicit ALTER.
const incidentColumns = new Set(db.prepare(`PRAGMA table_info(incidents)`).all().map((c) => c.name));
if (!incidentColumns.has('fulfillment_due_at')) {
  db.exec(`ALTER TABLE incidents ADD COLUMN fulfillment_due_at TEXT`);
}

export function getMeta(key, fallback = null) {
  const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(key);
  return row ? row.value : fallback;
}
export function setMeta(key, value) {
  db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, String(value));
}
