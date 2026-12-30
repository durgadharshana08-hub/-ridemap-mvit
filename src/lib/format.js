import { normName } from './geo.js';

export { formatDistance, formatRadius } from './geo.js';

// A bus is "Available" when it has a valid position and its GPS report is at most 15 minutes old.
export const AVAILABILITY_WINDOW_MS = 15 * 60 * 1000;

export function isBusAvailable(bus, now = Date.now()) {
  if (!bus) return false;
  if (!Number.isFinite(bus.lat) || !Number.isFinite(bus.lon)) return false;
  if (!bus.systemTime) return false;
  const fixMs = bus.systemTime * 1000;
  return now - fixMs <= AVAILABILITY_WINDOW_MS && fixMs - now < 10 * 60 * 1000;
}

export function busLastReportMs(bus) {
  return bus && bus.systemTime ? bus.systemTime * 1000 : null;
}

export function isMoving(bus) {
  return Boolean(bus && Number(bus.speed) > 0);
}

export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// "KOTTAKUPPAM" -> "Kottakuppam", "VILLIANUR(M.G.Rsq)" -> "Villianur (M.G.Rsq)"
export function prettyName(raw) {
  const s = String(raw ?? '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  return s
    .split(' ')
    .map((word) =>
      word
        .split('(')
        .map((part, idx) => {
          if (!part) return part;
          const letters = part.replace(/[^A-Za-z]/g, '');
          const isShort = letters.length <= 4 && letters === letters.toUpperCase();
          const core = isShort ? part : part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
          return idx > 0 ? `(${core}` : core;
        })
        .join('')
    )
    .join(' ')
    .replace(/\( /g, '(');
}

export function routeParts(bus) {
  const label = String(bus?.boarding || '').trim();
  let from = label;
  let to = 'MVIT';
  const idx = label.indexOf(' - ');
  if (idx > 0) {
    from = label.slice(0, idx).trim();
    to = label.slice(idx + 3).trim();
  }
  from = prettyName(from) || 'MVIT';
  to = to.toUpperCase() === 'MIT' ? 'MVIT' : prettyName(to);
  return { from, to };
}

export function routeLabel(bus) {
  const { from, to } = routeParts(bus);
  return `${from} → ${to}`;
}

export function busLabel(busNo) {
  return `Bus ${busNo}`;
}

export function sortBuses(buses) {
  return [...buses].sort((a, b) =>
    String(a.busNo).localeCompare(String(b.busNo), undefined, { numeric: true })
  );
}

export function findBusByNumber(buses, busNo) {
  const target = String(busNo ?? '').trim().toLowerCase();
  if (!target) return null;
  const exact = buses.find((b) => String(b.busNo).trim().toLowerCase() === target);
  if (exact) return exact;
  const stripped = target.replace(/^0+/, '');
  return (
    buses.find((b) => String(b.busNo).trim().toLowerCase().replace(/^0+/, '') === stripped) || null
  );
}

// Does this bus route cover a boarding location (by stop name or route label)?
export function busMatchesLocation(bus, location) {
  const q = normName(location);
  if (!q) return false;
  if (bus.stops?.some((s) => normName(s.name).includes(q))) return true;
  if (normName(bus.boarding).includes(q)) return true;
  return false;
}

export function matchingStop(bus, location) {
  const q = normName(location);
  if (!q) return null;
  return (bus.stops || []).find((s) => normName(s.name).includes(q)) || null;
}

export function allStopNames(buses) {
  const map = new Map();
  for (const bus of buses) {
    for (const stop of bus.stops || []) {
      const key = normName(stop.name);
      if (key && !map.has(key)) map.set(key, prettyName(stop.name));
    }
  }
  return [...map.values()].sort((a, b) => a.localeCompare(b));
}

export function formatTime(ts, lang = 'en') {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString(lang === 'ta' ? 'ta-IN' : 'en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export function formatShortTime(ts, lang = 'en') {
  if (!ts) return '—';
  const d = new Date(ts);
  return d.toLocaleTimeString(lang === 'ta' ? 'ta-IN' : 'en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatDateTime(ts, lang = 'en') {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  const loc = lang === 'ta' ? 'ta-IN' : 'en-IN';
  const sameDay = new Date().toDateString() === d.toDateString();
  if (sameDay) return formatTime(ts, lang);
  return `${d.toLocaleDateString(loc, { day: '2-digit', month: 'short' })}, ${formatShortTime(ts, lang)}`;
}

export function timeAgo(ts, lang = 'en', now = Date.now()) {
  if (!ts) return '';
  const diff = Math.max(0, now - ts);
  const s = Math.round(diff / 1000);
  if (s < 60) return lang === 'ta' ? `${s} வினாடி முன்` : `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return lang === 'ta' ? `${m} நிமிடம் முன்` : `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return lang === 'ta' ? `${h} மணி முன்` : `${h} h ago`;
  const d = Math.round(h / 24);
  return lang === 'ta' ? `${d} நாள் முன்` : `${d} d ago`;
}

export function hasStopCoords(bus) {
  return (bus?.stops || []).filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon)).length >= 2;
}

// Nearest stop index from real stop coordinates, only when the source provides them.
export function nearestStopIndex(bus) {
  if (!bus || !Number.isFinite(bus.lat) || !Number.isFinite(bus.lon)) return null;
  const stops = bus.stops || [];
  const coordsStops = stops.map((s, i) => ({ s, i })).filter(({ s }) => Number.isFinite(s.lat) && Number.isFinite(s.lon));
  if (coordsStops.length < 2) return null;
  let best = null;
  for (const { s, i } of coordsStops) {
    const dx = (s.lat - bus.lat) * 111.32;
    const dy = (s.lon - bus.lon) * 111.32 * Math.cos((bus.lat * Math.PI) / 180);
    const d = Math.hypot(dx, dy);
    if (!best || d < best.d) best = { d, i };
  }
  return best ? best.i : null;
}
