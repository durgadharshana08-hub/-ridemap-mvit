// Place search with OpenStreetMap Nominatim (read-only public geocoder). Also searches known bus stops locally.
const cache = new Map();

export async function searchPlaces(query, signal) {
  const q = String(query || '').trim();
  if (q.length < 3) return [];
  const key = q.toLowerCase();
  if (cache.has(key)) return cache.get(key);

  const url =
    'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=0&q=' +
    encodeURIComponent(q);
  const res = await fetch(url, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Place search failed (${res.status})`);
  const list = await res.json();
  const results = (Array.isArray(list) ? list : [])
    .map((item) => ({
      label: String(item.display_name || item.name || '').split(',').slice(0, 3).join(','),
      fullLabel: String(item.display_name || item.name || ''),
      lat: Number(item.lat),
      lon: Number(item.lon),
    }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  cache.set(key, results);
  return results;
}

// Local search over real stop names and route labels from the live feed.
export function searchLocalStops(buses, query) {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 2) return [];
  const map = new Map();
  for (const bus of buses || []) {
    for (const stop of bus.stops || []) {
      const raw = String(stop.name || '');
      if (raw.toLowerCase().includes(q) && !map.has(raw.toLowerCase())) {
        map.set(raw.toLowerCase(), { raw, busNos: [] });
      }
      if (raw.toLowerCase().includes(q)) {
        const entry = map.get(raw.toLowerCase());
        if (entry && !entry.busNos.includes(bus.busNo)) entry.busNos.push(bus.busNo);
      }
    }
  }
  return [...map.values()].slice(0, 8);
}
