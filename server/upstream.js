// Read-only listener for the public MVIT RideMap feed.
// This module ONLY opens a WebSocket and listens. It never calls send() on the upstream socket.

const UPSTREAM_URL = process.env.RIDEMAP_UPSTREAM_WS || 'wss://map.ridemap365.in/bus/mvit';
const MAX_TRAIL_POINTS = 40;
const WATCHDOG_MS = 30000;

const listeners = new Set();
const trails = new Map(); // busID -> [{ lat, lon, t }]

let ws = null;
let stopped = false;
let attempts = 0;
let backoff = 2000;
let reconnectTimer = null;

const state = {
  status: 'connecting', // connecting | live | reconnecting
  snapshotAt: 0, // ms, when the server last received a valid snapshot
  lastMessageAt: 0, // ms, last valid message
  lastError: null,
  buses: [],
  upstreamUrl: UPSTREAM_URL,
};

function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeStops(stops) {
  if (!Array.isArray(stops)) return [];
  return stops
    .filter((s) => s && typeof s === 'object' && s.name)
    .map((s) => ({
      name: String(s.name).trim(),
      lat: num(s.lat),
      lon: num(s.lon ?? s.lng),
    }));
}

function normalizeBus(id, raw, now) {
  const lat = num(raw.latitude);
  const lon = num(raw.longitude);
  const bus = {
    id,
    busNo: String(raw.busNo ?? '').trim() || id.slice(0, 4),
    boarding: raw.boarding ? String(raw.boarding).trim() : '',
    plate: raw.trackNumber ? String(raw.trackNumber).trim() : raw.platenumber ? String(raw.platenumber).trim() : '',
    lat,
    lon,
    speed: num(raw.speed) ?? 0,
    course: num(raw.course) ?? 0,
    systemTime: num(raw.systemtime) ?? 0, // seconds, GPS fix time reported by source
    seatCount: num(raw.seatCount),
    busImage: raw.busImage ? String(raw.busImage) : null,
    dataStatus: num(raw.datastatus),
    accStatus: num(raw.accstatus),
    isOverspeed: Boolean(raw.isOverspeed),
    stops: normalizeStops(raw.stops),
    receivedAt: now,
  };

  if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
    const trail = trails.get(id) || [];
    const last = trail[trail.length - 1];
    if (!last || last.lat !== lat || last.lon !== lon) {
      trail.push({ lat, lon, t: bus.systemTime ? bus.systemTime * 1000 : now });
      if (trail.length > MAX_TRAIL_POINTS) trail.splice(0, trail.length - MAX_TRAIL_POINTS);
      trails.set(id, trail);
    }
  }

  return bus;
}

function parseSnapshot(text) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;

  const now = Date.now();
  const buses = [];
  for (const [id, raw] of Object.entries(obj)) {
    if (!raw || typeof raw !== 'object') continue;
    if (!('busNo' in raw) && !('latitude' in raw)) continue;
    buses.push(normalizeBus(id, raw, now));
  }
  if (buses.length === 0) return null;
  return buses;
}

export function getSnapshot() {
  return {
    status: state.status,
    snapshotAt: state.snapshotAt,
    lastMessageAt: state.lastMessageAt,
    lastError: state.lastError,
    upstreamUrl: state.upstreamUrl,
    buses: state.buses.map((b) => ({ ...b, trail: trails.get(b.id) || [] })),
  };
}

export function onSnapshot(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  const snap = getSnapshot();
  for (const fn of listeners) {
    try {
      fn(snap);
    } catch {
      // ignore listener errors
    }
  }
}

function setStatus(next, error) {
  const changed = state.status !== next || (error !== undefined && state.lastError !== error);
  state.status = next;
  if (error !== undefined) state.lastError = error;
  if (changed) emit();
}

function handleMessage(text) {
  const buses = parseSnapshot(text);
  if (!buses) return;
  const now = Date.now();
  state.buses = buses;
  state.snapshotAt = now;
  state.lastMessageAt = now;
  state.lastError = null;
  if (state.status !== 'live') state.status = 'live';
  emit();
}

function scheduleReconnect() {
  if (stopped) return;
  attempts += 1;
  const delay = backoff;
  backoff = Math.min(30000, Math.round(backoff * 1.7));
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(connect, delay);
}

function connect() {
  if (stopped) return;
  clearTimeout(reconnectTimer);
  setStatus(attempts === 0 && state.snapshotAt === 0 ? 'connecting' : 'reconnecting');

  let socket;
  try {
    socket = new WebSocket(UPSTREAM_URL);
  } catch (err) {
    setStatus('reconnecting', err && err.message ? err.message : 'Unable to open live source');
    scheduleReconnect();
    return;
  }
  ws = socket;

  socket.addEventListener('open', () => {
    if (ws !== socket) return;
    attempts = 0;
    backoff = 2000;
    setStatus('live');
  });

  socket.addEventListener('message', (ev) => {
    if (ws !== socket) return;
    handleMessage(typeof ev.data === 'string' ? ev.data : String(ev.data));
  });

  socket.addEventListener('error', () => {
    // 'close' follows; the reconnect logic lives there.
  });

  socket.addEventListener('close', () => {
    if (ws !== socket) return;
    ws = null;
    if (stopped) return;
    setStatus('reconnecting', 'Live source connection closed');
    scheduleReconnect();
  });
}

// If the socket stays open but stops delivering data, drop it and reconnect.
const watchdog = setInterval(() => {
  if (stopped) return;
  if (state.status === 'live' && Date.now() - state.lastMessageAt > WATCHDOG_MS) {
    const socket = ws;
    ws = null;
    try {
      if (socket) socket.close();
    } catch {
      // ignore
    }
    setStatus('reconnecting', 'Live source stopped sending data');
    scheduleReconnect();
  }
}, 5000);
if (typeof watchdog.unref === 'function') watchdog.unref();

export function startUpstream() {
  stopped = false;
  if (!ws) connect();
}

export function stopUpstream() {
  stopped = true;
  clearTimeout(reconnectTimer);
  try {
    if (ws) ws.close();
  } catch {
    // ignore
  }
  ws = null;
}
