// Separate storage for the new RideMap student app. Nothing here touches the existing RideMap backend.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const STATE_DIR = path.join(DATA_DIR, 'students');
const FEEDBACK_FILE = path.join(DATA_DIR, 'feedback.json');

const ALLOWED_STATE_KEYS = [
  'profile',
  'prefs',
  'favourites',
  'geofences',
  'reminders',
  'notifications',
  'manualLocation',
  'feedback',
];
const MAX_STATE_BYTES = 300000;

const writeQueues = new Map();

async function ensureDirs() {
  await fs.mkdir(STATE_DIR, { recursive: true });
}

export function isValidClientId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(id);
}

function statePath(clientId) {
  return path.join(STATE_DIR, `${clientId}.json`);
}

function queueWrite(key, task) {
  const prev = writeQueues.get(key) || Promise.resolve();
  const next = prev.then(task, task);
  writeQueues.set(key, next.catch(() => {}));
  return next;
}

export async function listStateIds() {
  try {
    const files = await fs.readdir(STATE_DIR);
    return files
      .filter((f) => f.endsWith('.json'))
      .map((f) => f.slice(0, -5))
      .filter(isValidClientId);
  } catch {
    return [];
  }
}

export async function readState(clientId) {
  if (!isValidClientId(clientId)) return null;
  try {
    const raw = await fs.readFile(statePath(clientId), 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (err) {
    if (err && err.code === 'ENOENT') return null;
    throw err;
  }
}

export async function writeState(clientId, incoming) {
  if (!isValidClientId(clientId)) throw new Error('Invalid client id');
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) throw new Error('Invalid state');
  const clean = {};
  for (const key of ALLOWED_STATE_KEYS) {
    if (key in incoming) clean[key] = incoming[key];
  }
  const payload = JSON.stringify({ data: clean, updatedAt: new Date().toISOString() });
  if (Buffer.byteLength(payload, 'utf8') > MAX_STATE_BYTES) throw new Error('State is too large');
  await ensureDirs();
  await queueWrite(statePath(clientId), async () => {
    await fs.writeFile(statePath(clientId), payload, 'utf8');
  });
  return JSON.parse(payload);
}

async function readFeedbackFile() {
  try {
    const raw = await fs.readFile(FEEDBACK_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (err && err.code === 'ENOENT') return [];
    throw err;
  }
}

const CATEGORIES = new Set([
  'incorrect_route',
  'incorrect_timings',
  'availability_issue',
  'location_inaccuracy',
  'occupancy_issue',
  'other',
]);

export async function addFeedback(input) {
  const clientId = String(input.clientId || '');
  if (!isValidClientId(clientId)) throw new Error('Invalid client id');
  const category = String(input.category || '');
  if (!CATEGORIES.has(category)) throw new Error('Invalid feedback category');
  const description = String(input.description || '').trim();
  if (category === 'other' && description.length < 5) throw new Error('Description must be at least 5 characters');
  if (description.length > 1500) throw new Error('Description must be 1500 characters or less');
  const busNo = input.busNo ? String(input.busNo).trim().slice(0, 12) : null;

  const entry = {
    id: crypto.randomUUID(),
    clientId,
    category,
    description,
    busNo,
    createdAt: new Date().toISOString(),
  };
  await ensureDirs();
  await queueWrite(FEEDBACK_FILE, async () => {
    const all = await readFeedbackFile();
    all.push(entry);
    await fs.writeFile(FEEDBACK_FILE, JSON.stringify(all, null, 2), 'utf8');
  });
  return { id: entry.id, createdAt: entry.createdAt };
}

export async function listFeedback(clientId) {
  if (!isValidClientId(clientId)) throw new Error('Invalid client id');
  const all = await readFeedbackFile();
  return all.filter((f) => f.clientId === clientId);
}
