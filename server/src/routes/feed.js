import { Router } from 'express';
import { db } from '../db.js';
import { injectManual, feedStatus, startFeed, stopFeed, resumeFeed, tickNow } from '../feed/liveFeed.js';
import { CUSTOMER_COMPLAINT_CHANNELS, INTERNAL_FAILURE_CHANNELS, categoryForChannel } from '../config.js';

export const feedRouter = Router();

feedRouter.get('/status', (req, res) => {
  res.json(feedStatus());
});

feedRouter.post('/start', (req, res) => {
  startFeed();
  res.json(feedStatus());
});

feedRouter.post('/stop', (req, res) => {
  stopFeed();
  res.json(feedStatus());
});

feedRouter.post('/resume', (req, res) => {
  resumeFeed();
  res.json(feedStatus());
});

feedRouter.post('/tick-now', async (req, res) => {
  await tickNow();
  res.json(feedStatus());
});

feedRouter.post('/manual', async (req, res) => {
  try {
    const { channel, title, description, brand, city, storeId, severity, reporter } = req.body || {};
    if (!channel || !title || !description) return res.status(400).json({ error: 'channel, title, description are required' });
    if (![...CUSTOMER_COMPLAINT_CHANNELS, ...INTERNAL_FAILURE_CHANNELS].includes(channel)) {
      return res.status(400).json({ error: 'invalid channel' });
    }
    const incident = await injectManual({
      channel,
      category: categoryForChannel(channel),
      title,
      description,
      brand,
      city,
      store_id: storeId,
      severity,
      reporter,
    });
    res.status(201).json(incident);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

feedRouter.get('/generator-stats', (req, res) => {
  const totalDataset = db.prepare(`SELECT COUNT(*) c FROM incidents WHERE origin='seed'`).get().c;
  const livePoolTotal = db.prepare(`SELECT COUNT(*) c FROM live_pool`).get().c;
  const livePoolRemaining = db.prepare(`SELECT COUNT(*) c FROM live_pool WHERE consumed=0`).get().c;
  const byChannel = db.prepare(`SELECT channel, COUNT(*) c FROM incidents WHERE origin='seed' GROUP BY channel`).all();
  const byCategory = db.prepare(`SELECT category, COUNT(*) c FROM incidents WHERE origin='seed' GROUP BY category`).all();
  const injected = db.prepare(`SELECT COUNT(*) c FROM incidents WHERE origin IN ('live','manual')`).get().c;
  const manualCount = db.prepare(`SELECT COUNT(*) c FROM incidents WHERE origin='manual'`).get().c;
  res.json({ totalDataset, livePoolTotal, livePoolRemaining, byChannel, byCategory, injected, manualCount });
});

feedRouter.get('/recent-injected', (req, res) => {
  const rows = db.prepare(`SELECT id, category, channel, brand, title, status, origin, created_at FROM incidents WHERE origin IN ('live','manual') ORDER BY created_at DESC LIMIT 30`).all();
  res.json({ items: rows });
});
