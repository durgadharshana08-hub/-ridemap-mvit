// Geographic helpers. All distances use real coordinates only.
const EARTH_RADIUS_KM = 6371.0088;

export function isValidCoords(lat, lon) {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

export function distanceKm(a, b) {
  if (!a || !b) return null;
  const lat1 = Number(a.lat);
  const lon1 = Number(a.lon ?? a.lng);
  const lat2 = Number(b.lat);
  const lon2 = Number(b.lon ?? b.lng);
  if (!isValidCoords(lat1, lon1) || !isValidCoords(lat2, lon2)) return null;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function formatDistance(km) {
  if (km === null || km === undefined || !Number.isFinite(km)) return '—';
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

export function formatRadius(m) {
  return m >= 1000 ? `${(m / 1000).toFixed(m % 1000 === 0 ? 0 : 1)} km` : `${m} m`;
}

// Normalise a location name for case/underscore/punctuation tolerant matching.
export function normName(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[_\-.,()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
