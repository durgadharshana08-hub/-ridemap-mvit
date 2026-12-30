// Server-side SMS alerts for departure reminders and Geo-Fences.
// Runs on the server so the SMS still goes out when the app is closed.
// Uses the phone number and alert settings saved in the student profile.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSnapshot } from './upstream.js';
import { listStateIds, readState } from './store.js';
import { sendSms, smsConfigured } from './sms.js';
import { evaluateGeofence } from '../src/lib/geofence.js';
import { dueReminderAt } from '../src/lib/reminders.js';
import { findBusByNumber } from '../src/lib/format.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ALERT_FILE = path.join(__dirname, 'data', 'alerts.json');
const CHECK_MS = 10000;

// Last alert state per student: which fences the bus is inside, and which reminder time was sent.
let memory = { clients: {} };
let loaded = false;
let running = false;
let timer = null;
let saveTimer = null;

async function loadAlerts() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await fs.readFile(ALERT_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.clients && typeof parsed.clients === 'object') {
      memory = parsed;
    }
  } catch {
    // first run: no file yet
  }
}

function saveAlertsSoon() {
  if (saveTimer) return;
  saveTimer = setTimeout(async () => {
    saveTimer = null;
    try {
      await fs.mkdir(path.dirname(ALERT_FILE), { recursive: true });
      await fs.writeFile(ALERT_FILE, JSON.stringify(memory), 'utf8');
    } catch {
      // ignore write errors
    }
  }, 5000);
  if (typeof saveTimer.unref === 'function') saveTimer.unref();
}

function clientAlerts(clientId) {
  if (!memory.clients[clientId]) memory.clients[clientId] = { fences: {}, reminders: {} };
  const c = memory.clients[clientId];
  if (!c.fences || typeof c.fences !== 'object') c.fences = {};
  if (!c.reminders || typeof c.reminders !== 'object') c.reminders = {};
  return c;
}

export async function checkAlerts(now = Date.now()) {
  if (!smsConfigured() || running) return;
  running = true;
  try {
    await loadAlerts();
    const snap = getSnapshot();
    const ids = await listStateIds();
    for (const clientId of ids) {
      let saved;
      try {
        saved = await readState(clientId);
      } catch {
        continue;
      }
      const data = saved && saved.data;
      if (!data || !data.profile) continue;
      const phone = String(data.profile.phone || '').trim();
      if (!phone) continue;
      const prefs = data.prefs || {};
      const a = clientAlerts(clientId);

      // Geo-Fences: only with fresh live positions (evaluateGeofence checks recency).
      if (prefs.geofenceAlerts !== false && Array.isArray(data.geofences) && snap.status === 'live') {
        for (const fence of data.geofences) {
          if (!fence || !fence.enabled || !fence.id) continue;
          const bus = findBusByNumber(snap.buses, fence.busNo);
          const inside = a.fences[fence.id] === undefined ? null : a.fences[fence.id];
          const result = evaluateGeofence({ ...fence, inside }, bus, now);
          if (result.action === 'baseline' || result.action === 'rearm') {
            a.fences[fence.id] = result.inside;
            saveAlertsSoon();
          } else if (result.action === 'enter') {
            a.fences[fence.id] = true;
            saveAlertsSoon();
            const place = String(fence.label || 'your pinned area').slice(0, 60);
            await sendSms(phone, `RideMap Geo-Fence alert: Bus ${fence.busNo} entered ${place}.`);
          }
        }
      }

      // Departure reminders: each due time is sent once.
      if (prefs.reminderAlerts !== false && Array.isArray(data.reminders)) {
        for (const r of data.reminders) {
          if (!r || !r.enabled || !r.id) continue;
          const due = dueReminderAt(r, now);
          if (due === null || a.reminders[r.id] === due) continue;
          a.reminders[r.id] = due;
          saveAlertsSoon();
          const note = r.note ? ` - ${String(r.note).slice(0, 80)}` : '';
          await sendSms(phone, `RideMap reminder: Bus ${r.busNo} at ${r.time}${note}.`);
        }
      }
    }
  } catch (err) {
    console.log('Alert check error:', err && err.message);
  } finally {
    running = false;
  }
}

export function startAlertMonitor() {
  if (timer) return;
  if (!smsConfigured()) {
    console.log('SMS alerts are off. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM to send SMS.');
    return;
  }
  console.log('SMS alert monitor started.');
  timer = setInterval(() => {
    void checkAlerts();
  }, CHECK_MS);
  if (typeof timer.unref === 'function') timer.unref();
}
