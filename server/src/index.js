import express from 'express';
import cors from 'cors';
import http from 'node:http';
import { PORT, CORS_ORIGINS, UPLOADS_DIR } from './config.js';
import './db.js';
import { getMeta, setMeta } from './db.js';
import { initWs } from './ws.js';
import { incidentsRouter } from './routes/incidents.js';
import { graphragRouter } from './routes/graphrag.js';
import { analyticsRouter } from './routes/analytics.js';
import { modelsRouter } from './routes/models.js';
import { feedRouter } from './routes/feed.js';
import { chatRouter } from './routes/chat.js';
import { searchRouter } from './routes/search.js';
import { governanceRouter } from './routes/governance.js';
import { authRouter } from './routes/auth.js';
import { startFeed } from './feed/liveFeed.js';
import { runSeed } from './dataset/seedGraphRAG.js';
import { seedUsers } from './dataset/seedUsers.js';
import { startRecoverySweep } from './recovery.js';
import { startFulfillmentSweep } from './fulfillment.js';

const app = express();
app.use(cors({ origin: CORS_ORIGINS, credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

app.get('/api/health', (req, res) => res.json({ ok: true, seededAt: getMeta('seeded_at') }));

app.use('/api/incidents', incidentsRouter);
app.use('/api/graphrag', graphragRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/models', modelsRouter);
app.use('/api/feed', feedRouter);
app.use('/api/chat', chatRouter);
app.use('/api/search', searchRouter);
app.use('/api/governance', governanceRouter);
app.use('/api/auth', authRouter);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

const server = http.createServer(app);
initWs(server);

async function boot() {
  const seededAt = getMeta('seeded_at');
  if (!seededAt) {
    console.log('[boot] No seed data found. Running initial seed (this generates 5000+ synthetic records and embeds the GraphRAG learning ledger)...');
    await runSeed();
  } else {
    console.log(`[boot] Using existing seed data from ${seededAt}. Run "npm run seed" to regenerate.`);
  }

  if (!getMeta('users_seeded_at')) {
    console.log('[boot] No user directory found. Seeding 1000 synthetic user accounts (5 executives, 3 department leads, rest distributed across departments)...');
    const result = seedUsers();
    setMeta('users_seeded_at', new Date().toISOString());
    console.log(`[boot] Seeded ${result.total} users (${result.executives} executive, ${result.departmentLeads} named department leads, ${result.synthetic} synthetic staff).`);
  }

  startFeed();
  startRecoverySweep();
  startFulfillmentSweep();
  server.listen(PORT, () => {
    console.log(`[boot] Server listening on http://localhost:${PORT}`);
    console.log(`[boot] WebSocket available at ws://localhost:${PORT}/ws`);
  });
}

boot().catch((e) => {
  console.error('Failed to boot server', e);
  process.exit(1);
});
