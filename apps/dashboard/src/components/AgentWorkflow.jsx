import React from 'react';

const MATCHED_STAGES = [
  { key: 'orchestrator', label: 'Orchestrator', icon: '🧭' },
  { key: 'reconstruct', label: 'Reconstruct', icon: '✏️' },
  { key: 'analysis', label: 'Analysis', icon: '🔍' },
  { key: 'recommendation', label: 'Recommendation', icon: '⚙️' },
  { key: 'fulfilling', label: 'Fulfilling', icon: '⏳' },
  { key: 'outcome', label: 'Outcome', icon: '🏁' },
];

const NOMATCH_STAGES = [
  { key: 'orchestrator', label: 'Orchestrator', icon: '🧭' },
  { key: 'reconstruct', label: 'Reconstruct', icon: '✏️' },
  { key: 'analysis', label: 'Analysis', icon: '🔍' },
  { key: 'human', label: 'Human Expert', icon: '🧑‍💻' },
  { key: 'learning', label: 'Learning Agent', icon: '🧠' },
];

const MATCHED_STATUS_INDEX = {
  new: 1, reconstructing: 1, analyzing: 2, recommending: 3,
  awaiting_approval: 4, fulfilling: 4, resolved: 5, closed: 5,
};
const NOMATCH_STATUS_INDEX = {
  new: 1, reconstructing: 1, analyzing: 2, awaiting_human: 3, closed: 4,
};

function outcomeLabel(incident) {
  if (incident.status === 'resolved' || incident.status === 'closed') {
    return incident.resolved_by === 'ai_auto' ? 'Auto-Resolved' : incident.resolved_by === 'human_approved' ? 'Approved & Resolved' : 'Resolved';
  }
  return 'Outcome';
}

function fulfillingLabel(incident) {
  if (incident.status === 'awaiting_approval') return `Awaiting ${incident.approval_team || 'Approval'}`;
  if (incident.status === 'fulfilling') return 'Fulfilling…';
  return 'Fulfilling';
}

export default function AgentWorkflow({ incident }) {
  const isNoMatchPath = incident.status === 'awaiting_human' || (incident.matched_node_id && incident.resolved_by === 'human') || (incident.status === 'closed' && incident.resolved_by === 'human');
  const stages = isNoMatchPath ? [...NOMATCH_STAGES] : [...MATCHED_STAGES];
  const statusIndexMap = isNoMatchPath ? NOMATCH_STATUS_INDEX : MATCHED_STATUS_INDEX;
  const isTerminal = ['resolved', 'closed'].includes(incident.status);
  const isError = incident.status === 'error';

  let activeIndex = statusIndexMap[incident.status] ?? 0;
  let errorIndex = -1;
  if (isError) {
    // Find how far the pipeline actually got before failing, from the stage log.
    const stageKeys = (incident.stage_history || []).map((h) => h.stage);
    if (stageKeys.includes('recommending')) errorIndex = 3;
    else if (stageKeys.includes('analyzing') || stageKeys.includes('awaiting_human')) errorIndex = 2;
    else if (stageKeys.includes('reconstructing') || stageKeys.includes('reconstructed')) errorIndex = 1;
    else errorIndex = 0;
  }

  if (!isNoMatchPath) {
    stages[4] = { ...stages[4], label: fulfillingLabel(incident), icon: incident.status === 'awaiting_approval' ? '🧑‍⚖️' : '⏳' };
    stages[5] = { ...stages[5], label: outcomeLabel(incident), icon: isTerminal ? '✅' : '🏁' };
  } else {
    stages[4] = { ...stages[4], icon: isTerminal ? '✅' : '🧠' };
  }

  return (
    <div className="workflow-track">
      {stages.map((s, i) => {
        let state = 'pending';
        if (isError && i === errorIndex) state = 'error';
        else if (isError && i < errorIndex) state = 'done';
        else if (isError) state = 'pending';
        else if (i < activeIndex) state = 'done';
        else if (i === activeIndex) state = isTerminal ? 'done' : 'active';
        else state = 'pending';

        return (
          <React.Fragment key={s.key}>
            {i > 0 && <div className={`workflow-connector ${state === 'active' || (i - 1 < activeIndex && !isError) ? 'filled' : ''} ${i === activeIndex && !isTerminal && !isError ? 'animated' : ''}`} />}
            <div className={`workflow-node ${state}`}>
              <div className="workflow-node-icon">{state === 'done' ? '✓' : state === 'error' ? '✕' : s.icon}</div>
              <div className="workflow-node-label">{s.label}</div>
              {state === 'active' && <div className="workflow-pulse" />}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}
