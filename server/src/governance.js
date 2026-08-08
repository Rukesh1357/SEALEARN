import { v4 as uuid } from 'uuid';
import { db } from './db.js';

const insertEvent = db.prepare(`
  INSERT INTO governance_events (id, ts, event_type, agent_name, model_id, incident_id, category, detail)
  VALUES (@id, @ts, @event_type, @agent_name, @model_id, @incident_id, @category, @detail)
`);

// event_type values in use across the platform:
//   correlation_detected, policy_violation, output_parse_failure, human_override,
//   auto_recovery, retry_exhausted
export function recordGovernanceEvent({ eventType, agentName = null, modelId = null, incidentId = null, category = null, detail = null }) {
  try {
    insertEvent.run({
      id: uuid(),
      ts: new Date().toISOString(),
      event_type: eventType,
      agent_name: agentName,
      model_id: modelId,
      incident_id: incidentId,
      category,
      detail: detail ? JSON.stringify(detail) : null,
    });
  } catch (e) {
    console.error('governance event log failed', e.message);
  }
}
