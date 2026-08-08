import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { v4 as uuid } from 'uuid';
import { db } from '../db.js';
import { UPLOADS_DIR, MODELS } from '../config.js';
import { chatComplete, embedText, transcribeAudio } from '../modelClient.js';
import { classifyIntent, wantsSopDownload } from '../retrieval/router.js';
import { faqRetrieve } from '../retrieval/vectorRag.js';
import { dependencyRetrieve } from '../retrieval/graphVector.js';
import { documentRetrieve } from '../retrieval/documentSearch.js';

export const chatRouter = Router();

const TEXT_EXTENSIONS = new Set(['.txt', '.md', '.csv', '.json', '.log']);

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => cb(null, `${Date.now()}-${uuid().slice(0, 8)}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`),
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
});
const uploadVoice = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

const insertMsg = db.prepare(`INSERT INTO chat_messages (id, session_id, role, content, attachments, created_at) VALUES (?, ?, ?, ?, ?, ?)`);
const insertDocument = db.prepare(`INSERT INTO documents (id, incident_id, filename, stored_as, mime_type, content_text, embedding, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);

const SYSTEM_PROMPT = `You are the AI Assistant for an enterprise retail "Learning from Customer Complaints and Internal Service Failures" platform.
Rules — follow strictly:
1. Answer ONLY using the CONTEXT block below. Never use outside/general knowledge about retail, IT, or anything else.
2. If the CONTEXT says no relevant record was found, tell the user plainly that this isn't in the GraphRAG learning ledger yet — do not guess or improvise an answer.
3. Be crisp: 1-3 short sentences, or up to 4 short bullet points. No filler, no preamble, no "based on the context" phrasing.
4. If a matching SOP document is available and the user is asking about a fix/procedure/SOP, say the SOP is available to download below — do not paste the entire SOP text verbatim.`;

chatRouter.post('/', async (req, res) => {
  try {
    const { sessionId = 'default', message } = req.body || {};
    if (!message) return res.status(400).json({ error: 'message is required' });

    insertMsg.run(uuid(), sessionId, 'user', message, '[]', new Date().toISOString());

    const intent = classifyIntent(message);
    const embedding = await embedText(message, { agentName: 'ChatAssistant', purpose: `chat_retrieval_${intent}` });

    let retrieval;
    if (intent === 'dependency') retrieval = dependencyRetrieve(embedding);
    else if (intent === 'document') retrieval = documentRetrieve(embedding);
    else retrieval = faqRetrieve(embedding);

    // Nothing relevant found: answer deterministically, skip the LLM call entirely
    // (guarantees the assistant never hallucinates outside the GraphRAG ledger, and is instant).
    if (!retrieval.found) {
      const reply = intent === 'document'
        ? "I couldn't find that in any uploaded documents yet — try uploading the file first, or ask about a known failure pattern instead."
        : "That's not in the GraphRAG learning ledger yet. It may be a new pattern that hasn't been resolved and learned yet.";
      insertMsg.run(uuid(), sessionId, 'assistant', reply, '[]', new Date().toISOString());
      return res.json({ reply, intent, sources: { graphragNodes: [], incidents: [], documents: [] } });
    }

    let sopDownload = null;
    const primaryNode = intent === 'dependency' ? retrieval.results[0]?.node : retrieval.node;
    if (wantsSopDownload(message) && primaryNode?.sop_text) {
      sopDownload = { nodeId: primaryNode.id, title: primaryNode.title };
    }

    const history = db.prepare(`SELECT role, content FROM chat_messages WHERE session_id = ? ORDER BY created_at DESC LIMIT 6`).all(sessionId).reverse();

    const { content } = await chatComplete({
      agentName: 'ChatAssistant',
      model: MODELS.chatbot,
      purpose: `assistant_reply_${intent}`,
      temperature: 0.2,
      maxTokens: 180,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'system', content: `RETRIEVAL MODE: ${intent}\nCONTEXT:\n${retrieval.contextBlock}${sopDownload ? '\n\n(A downloadable SOP document has been attached for the user — mention it is available below.)' : ''}` },
        ...history.map((h) => ({ role: h.role, content: h.content })),
        { role: 'user', content: message },
      ],
    });

    insertMsg.run(uuid(), sessionId, 'assistant', content, '[]', new Date().toISOString());

    const graphragNodes = intent === 'dependency'
      ? retrieval.results.map((r) => ({ id: r.node.id, title: r.node.title, similarity: r.similarity }))
      : intent === 'faq' ? [{ id: retrieval.node.id, title: retrieval.node.title, similarity: retrieval.similarity }] : [];
    const documents = intent === 'document' ? retrieval.matches.map((m) => ({ id: m.doc.id, filename: m.doc.filename, similarity: m.similarity })) : [];

    res.json({ reply: content, intent, sopDownload, sources: { graphragNodes, incidents: [], documents } });
  } catch (e) {
    console.error('chat error', e);
    res.status(500).json({ error: e.message });
  }
});

chatRouter.post('/voice', uploadVoice.single('audio'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'audio is required' });
    const text = await transcribeAudio(req.file.buffer, { filename: req.file.originalname || 'voice.webm', mimeType: req.file.mimetype || 'audio/webm' });
    res.json({ text });
  } catch (e) {
    console.error('voice transcription error', e);
    res.status(500).json({ error: e.message });
  }
});

chatRouter.get('/history', (req, res) => {
  const sessionId = req.query.sessionId || 'default';
  const rows = db.prepare(`SELECT * FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC`).all(sessionId);
  res.json({ items: rows });
});

chatRouter.post('/upload', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'file is required' });
  const { incidentId } = req.body || {};
  const fileInfo = {
    id: uuid(),
    filename: req.file.originalname,
    storedAs: req.file.filename,
    url: `/uploads/${req.file.filename}`,
    size: req.file.size,
    mimeType: req.file.mimetype,
    incidentId: incidentId || null,
    uploadedAt: new Date().toISOString(),
  };
  if (incidentId) {
    const row = db.prepare(`SELECT attachments FROM incidents WHERE id = ?`).get(incidentId);
    if (row) {
      const attachments = JSON.parse(row.attachments || '[]');
      attachments.push(fileInfo);
      db.prepare(`UPDATE incidents SET attachments = ? WHERE id = ?`).run(JSON.stringify(attachments), incidentId);
    }
  }

  // Index plain-text-ish documents into the vector document-search path.
  const ext = path.extname(req.file.originalname).toLowerCase();
  if (TEXT_EXTENSIONS.has(ext)) {
    try {
      const contentText = fs.readFileSync(req.file.path, 'utf-8').slice(0, 6000);
      const embedding = await embedText(contentText, { agentName: 'DocumentIndexer', purpose: 'document_embedding' });
      insertDocument.run(uuid(), incidentId || null, req.file.originalname, req.file.filename, req.file.mimetype, contentText, JSON.stringify(embedding), new Date().toISOString());
    } catch (e) {
      console.error('document indexing failed', e.message);
    }
  }

  res.status(201).json(fileInfo);
});
