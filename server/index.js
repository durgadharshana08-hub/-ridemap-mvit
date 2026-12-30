import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { startUpstream, getSnapshot, onSnapshot } from './upstream.js';
import { readState, writeState, addFeedback, listFeedback, isValidClientId } from './store.js';
import { sendSms } from './sms.js';
import { startAlertMonitor } from './alerts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

// Load optional .env files (project root or server/). Existing environment values are kept.
function loadEnvFile(file) {
  try {
    if (!fs.existsSync(file)) return;
    const text = fs.readFileSync(file, 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const m = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!m) continue;
      const key = m[1];
      let val = m[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = val;
    }
  } catch {
    // ignore a bad .env file
  }
}
loadEnvFile(path.join(ROOT, '.env'));
loadEnvFile(path.join(__dirname, '.env'));
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT) || 8787;
// Cloud hosts (Render, Railway, etc.) set PORT and need the server on all interfaces.
const ON_CLOUD = Boolean(process.env.PORT || process.env.RENDER || process.env.NODE_ENV === 'production');
const HOST = process.env.HOST || (ON_CLOUD ? '0.0.0.0' : '127.0.0.1');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '400kb' }));

// CORS for the Android app (WebView origin is not the server origin).
app.use('/api', (req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// ---------- REST API (app-specific storage only) ----------

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: Date.now() });
});

app.get('/api/live', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ ...getSnapshot(), serverTime: Date.now() });
});

app.get('/api/state/:clientId', async (req, res) => {
  const { clientId } = req.params;
  if (!isValidClientId(clientId)) return res.status(400).json({ error: 'Invalid client id' });
  try {
    const saved = await readState(clientId);
    res.json(saved || { data: null, updatedAt: null });
  } catch (err) {
    res.status(500).json({ error: 'Could not read saved data' });
  }
});

app.put('/api/state/:clientId', async (req, res) => {
  const { clientId } = req.params;
  if (!isValidClientId(clientId)) return res.status(400).json({ error: 'Invalid client id' });
  try {
    const saved = await writeState(clientId, req.body && req.body.data ? req.body.data : req.body);
    res.json(saved);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not save data' });
  }
});

app.post('/api/feedback', async (req, res) => {
  try {
    const result = await addFeedback({ ...req.body, clientId: req.body?.clientId });
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not save feedback' });
  }
});

app.get('/api/feedback/:clientId', async (req, res) => {
  try {
    const items = await listFeedback(req.params.clientId);
    res.json({ items });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not load feedback' });
  }
});

// SMS alert for a Geo-Fence or departure reminder. Uses the phone number saved in the profile.
const smsLastAt = new Map();
app.post('/api/sms', async (req, res) => {
  const { clientId, message } = req.body || {};
  if (!isValidClientId(clientId)) return res.status(400).json({ error: 'Invalid client id' });
  const body = String(message || '').trim();
  if (!body || body.length > 300) return res.status(400).json({ error: 'Invalid message' });
  const now = Date.now();
  if (now - (smsLastAt.get(clientId) || 0) < 15000) return res.json({ sent: false, reason: 'rate_limited' });
  smsLastAt.set(clientId, now);
  let phone = '';
  try {
    const saved = await readState(clientId);
    phone = (saved && saved.data && saved.data.profile && saved.data.profile.phone) || '';
  } catch {
    // no saved state
  }
  if (!phone) return res.json({ sent: false, reason: 'no_phone' });
  const result = await sendSms(phone, body);
  res.json(result);
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

// ---------- Static frontend (production build) ----------

if (fs.existsSync(path.join(DIST, 'index.html'))) {
  app.use(express.static(DIST, { index: false, maxAge: '1h' }));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(DIST, 'index.html'));
  });
} else {
  app.get('*', (_req, res) => {
    res.status(200).type('text/plain').send('RideMap API is running. Start the frontend with "npm run dev".');
  });
}

// ---------- HTTP + WebSocket ----------

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/api/live' });

const MAX_BUFFERED = 512 * 1024;

function safeSend(client, message) {
  if (client.readyState !== 1) return;
  if (client.bufferedAmount > MAX_BUFFERED) return; // slow client; skip this frame
  try {
    client.send(message);
  } catch {
    // ignore
  }
}

function broadcastSnapshot() {
  const message = JSON.stringify({ type: 'snapshot', ...getSnapshot(), serverTime: Date.now() });
  for (const client of wss.clients) safeSend(client, message);
}

wss.on('connection', (client) => {
  client.isAlive = true;
  client.on('pong', () => {
    client.isAlive = true;
  });
  // Clients only receive. Any inbound data is ignored.
  client.on('message', () => {});
  client.on('error', () => {});
  safeSend(client, JSON.stringify({ type: 'snapshot', ...getSnapshot(), serverTime: Date.now() }));
});

// Throttle downstream pushes (at most every 1.5 s) to keep mobile data use low.
let pendingBroadcast = null;
onSnapshot(() => {
  if (pendingBroadcast) return;
  pendingBroadcast = setTimeout(() => {
    pendingBroadcast = null;
    broadcastSnapshot();
  }, 1500);
});

const heartbeat = setInterval(() => {
  for (const client of wss.clients) {
    if (client.isAlive === false) {
      client.terminate();
      continue;
    }
    client.isAlive = false;
    try {
      client.ping();
    } catch {
      // ignore
    }
  }
}, 25000);
heartbeat.unref?.();

startUpstream();
startAlertMonitor();

server.listen(PORT, HOST, () => {
  console.log(`RideMap server listening on http://${HOST}:${PORT}`);
  console.log('Live source (read-only listener):', process.env.RIDEMAP_UPSTREAM_WS || 'wss://map.ridemap365.in/bus/mvit');
});

function shutdown() {
  clearInterval(heartbeat);
  for (const client of wss.clients) {
    try {
      client.close();
    } catch {
      // ignore
    }
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
