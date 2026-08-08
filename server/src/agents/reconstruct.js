import { chatComplete, tryParseJson } from '../modelClient.js';
import { MODELS } from '../config.js';

const SYSTEM_PROMPT = `You are the Reconstruct Agent inside an enterprise retail "Learning from Customer Complaints and Internal Service Failures" platform.
You receive a raw, often informal report of a customer complaint or internal service failure from a source channel (ServiceNow, Jira, SAP, CRM, Monitoring Tools, Customer Support, DevOps, ITSM, Security Operations, Social Media, Email, Chat).
Your job: rewrite it into a precise, refined, enterprise-grade incident statement that a root-cause analysis system can act on.
Respond ONLY with strict JSON: {"refined_title": string, "refined_description": string, "refined_summary": string, "key_entities": string[], "suspected_domain": string}
Keep refined_title under 90 characters. refined_description should be 2-4 clear sentences (what happened, who/what is affected, scope/urgency) — this is used internally for matching, not shown to the user. refined_summary is the crisp, ONE-sentence version (max 20 words) shown directly to the user — plain language, no jargon. Do not invent facts not implied by the source text.`;

export async function reconstructIncident(incident) {
  const userPrompt = `Category: ${incident.category}\nChannel: ${incident.channel}\nBrand: ${incident.brand || 'N/A'}\nStore/System: ${incident.store_id || 'N/A'}\nSeverity (reported): ${incident.severity}\n\nRaw title: ${incident.title}\nRaw description: ${incident.description}`;

  const { content } = await chatComplete({
    agentName: 'ReconstructAgent',
    model: MODELS.reconstruct,
    purpose: 'reconstruct_incident',
    temperature: 0.3,
    maxTokens: 400,
    jsonMode: true,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userPrompt },
    ],
  });

  const parsed = tryParseJson(content);
  if (parsed && parsed.refined_title) {
    return {
      refinedTitle: parsed.refined_title,
      refinedDescription: parsed.refined_description || incident.description,
      refinedSummary: parsed.refined_summary || parsed.refined_title,
      keyEntities: parsed.key_entities || [],
      suspectedDomain: parsed.suspected_domain || incident.channel,
      refinedText: `${parsed.refined_title}. ${parsed.refined_description || ''}`,
    };
  }
  // Fallback if the model didn't return valid JSON
  return {
    refinedTitle: incident.title,
    refinedDescription: incident.description,
    refinedSummary: incident.title,
    keyEntities: [],
    suspectedDomain: incident.channel,
    refinedText: `${incident.title}. ${incident.description}`,
  };
}
