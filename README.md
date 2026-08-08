# Learning from Customer Complaints & Internal Service Failures

An AI-agent-powered enterprise platform built for **Jack Furniture** — a single furniture manufacturer & retailer (manufacturing plants, distribution centers, and showrooms) — that turns every customer complaint and internal service failure — arriving live from 12 enterprise channels — into a closed-loop learning process: **reported → reconstructed → analyzed against a GraphRAG learning ledger → fairly resolved (auto or human-approved) → converted into prevention/SOP → learned for next time.**

## What's included

Four independent web apps sharing one backend:

| App | Port | Purpose |
|---|---|---|
| **Backend API + WebSocket + Agents** | `4000` | Express + SQLite + 5-agent pipeline + GraphRAG learning ledger |
| **Data Generator** | `5176` | Synthetic dataset controls + live feed simulator + manual demo entry (use this to drive the live jury demo) |
| **AI Solution Dashboard** | `5174` | The main enterprise dashboard: incoming failures, GraphRAG learning ledger, analytics, AI assistant chatbot |
| **Model Monitoring** | `5175` | Usage, health, latency, and token metrics for every model powering the platform |

## Channel taxonomy

- **Customer Complaint channels:** Customer Support, Social Media, Email, Chat, CRM
- **Internal Service Failure channels:** ServiceNow, Jira, SAP, Monitoring Tools, DevOps, ITSM, Security Operations

## The 5-agent pipeline

1. **Orchestrator** — listens to the live feed / manual entries, routes each incident through the pipeline, and persists every stage transition (visible in the dashboard's per-incident pipeline trace).
2. **Reconstruct Agent** — rephrases the raw channel report into a refined, enterprise-grade incident statement.
3. **Analysis Agent** — embeds the refined text and searches the GraphRAG learning ledger for the closest historical pattern (recurrence count, success/failure history, confidence, risk, business impact).
4. **Recommendation Agent** — if a known pattern matches with high confidence and acceptable risk, applies the known fix and **auto-closes** the incident; otherwise it queues it for human sign-off, or (if no match at all) the Orchestrator opens a new pending GraphRAG record and routes it to a human for RCA/Fix/SOP.
5. **Learning Agent** — normalizes a human's RCA/Fix/SOP submission and activates the new GraphRAG node, so the same failure auto-resolves next time.

GraphRAG here is implemented as an embedding-indexed learning ledger (SQLite + `text-embedding-3-large` cosine similarity) rather than a graph database, to stay dependency-light for a demo while remaining a fully real, queryable semantic memory — edges (`graphrag_edges`) record every incident that reinforced a learned pattern.

## Models used (TCS GenAI Lab, `https://genailab.tcs.in`)

| Role | Model |
|---|---|
| Reconstruct Agent | `azure/genailab-maas-gpt-4.1-mini` |
| Analysis Agent | `azure/genailab-maas-gpt-4.1` |
| Recommendation Agent | `azure/genailab-maas-gpt-4.1` |
| Learning Agent | `azure/genailab-maas-gpt-4.1-mini` |
| AI Assistant (chat) | `genailab-maas-gpt-35-turbo` (fast, crisp answers) |
| AI Assistant (voice) | `azure/genailab-maas-whisper` |
| Embeddings / GraphRAG / document search | `azure/genailab-maas-text-embedding-3-large` |

## AI Assistant: hybrid retriever

The chatbot never answers from general knowledge — every reply is grounded in a retrieval result, and if nothing relevant is found it says so instead of guessing (and skips the LLM call entirely, so refusals are instant). A lightweight keyword router picks one of three retrieval paths per message, no extra LLM round-trip:

- **FAQ → pure Vector RAG**: simple questions ("what causes X", "what's the SOP for Y") — single best GraphRAG node match by cosine similarity.
- **Document query → Vector search over uploaded files**: mentions "document/file/attachment/uploaded" — searches only text extracted from files uploaded via the chat 📎 button or an incident's resolution form.
- **Dependency/relationship query → Graph + Vector**: mentions "related/linked/how many times/recurring/trend/etc." — vector search finds the anchor pattern(s), then traverses `graphrag_edges` to pull the actual incidents that reinforced each pattern.

If the user asks for an SOP/procedure, the assistant offers a real downloadable **PDF** (generated on the fly with `pdfkit`, streamed with `Content-Disposition: attachment` — a genuine file download, not a rendered text page) instead of pasting the full text inline. The same PDF is available with one click from any Learning Ledger node card ("⬇ Download SOP PDF").

Voice: the 🎙 button records via the browser's MediaRecorder, sends the clip to `/api/chat/voice`, which transcribes it with Whisper and feeds the text straight into the same pipeline above.

## Dashboard UI

- **Glassy icon sidebar** (always visible, left edge) — hover an icon to see its label, click to navigate. Frosted-glass finish (`backdrop-filter: blur`) over soft background gradients.
- **Dark / light theme toggle** in the top bar — persists across sessions (`localStorage`), re-themes the whole app via CSS custom properties.
- **Back button** — replaces the sidebar-context brand label whenever you're off the Overview page; one click returns to the main page.

Change any of these in `server/.env`. All model call latency/tokens/success are logged and shown live in the Model Monitoring dashboard.

## Running it

```bash
npm install        # installs the backend + all 3 frontends (npm workspaces)
npm run seed        # generates 5,000+ synthetic retail records and embeds the GraphRAG ledger (one-time; ~1-2 min)
npm run dev          # boots the API/WebSocket server + all 3 frontends together
```

Then open:
- Data Generator: http://localhost:5176
- AI Solution Dashboard: http://localhost:5174
- Model Monitoring: http://localhost:5175

Re-run `npm run seed` any time to regenerate a fresh dataset (this clears and rebuilds the learning ledger).

### Corporate network / TLS note

This environment sits behind a TLS-inspecting corporate proxy (`aiproxy.tcs.in`) whose certificate chain isn't in Node's default trust store. `server/certs/tcs-corporate-ca-bundle.pem` contains the TCS internal root + sub-CA (exported from the machine's own trusted Windows certificate store) and is wired into the `seed`/`server` npm scripts via `cross-env NODE_EXTRA_CA_CERTS=...`, so `npm install`/`npm run seed`/`npm run server` work out of the box without weakening TLS verification. If you run on a different network, this is a no-op.

## Demo flow suggestion

1. Open the **Data Generator** — start the live feed (drips 2-6 incidents every 60s across all 12 channels), or submit a **manual entry** for a scripted live moment.
2. Open the **AI Solution Dashboard** → watch the incident land in **Incoming Failures**, click it to see the pipeline trace update in real time (Reconstruct → Analyze → Recommend → Resolve).
3. Submit a manual entry that's deliberately novel (e.g. mention a brand-new AI feature) to show the **"no match found → human troubleshoot → Learning Agent teaches the ledger"** path.
4. Show **Learning Ledger** tab (recurrence/confidence growth) and **Analytics** tab (business value protected, automation rate trending up, channel/brand breakdowns, timeframe filters).
5. Use the floating **AI Assistant** to ask a grounded question (e.g. "What's our SOP for POS terminals going offline?") and upload a supporting file.
6. Open **Model Monitoring** to show live latency/health/usage across every model in the stack.

## Project layout

```
server/            Express API + WebSocket + SQLite + agents + GraphRAG + synthetic data generator
apps/generator/     Data Generator frontend (port 5176)
apps/dashboard/     AI Solution Dashboard frontend (port 5174)
apps/models/        Model Monitoring frontend (port 5175)
```
