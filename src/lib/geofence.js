import { distanceKm } from './geo.js';
import { isBusAvailable } from './format.js';

// A fence re-arms only after the bus is clearly outside: more than 1.15 x the radius.
export const REARM_FACTOR = 1.15;

// Decide what one Geo-Fence check should do for one bus fix.
// Uses only fresh data: stale or missing fixes return "none" and keep the saved state.
// Returns one of:
//   { action: 'none' }
//   { action: 'baseline', inside }   first reading: save position silently, no alert
//   { action: 'enter', inside: true } outside -> inside: fire the alert once
//   { action: 'rearm', inside: false } clearly outside: ready for the next entry alert
export function evaluateGeofence(fence, bus, now = Date.now()) {
  if (!fence || !fence.enabled) return { action: 'none' };
  if (!bus || !isBusAvailable(bus, now)) return { action: 'none' };
  const d = distanceKm({ lat: bus.lat, lon: bus.lon }, fence);
  if (d === null) return { action: 'none' };
  const radiusKm = fence.radius / 1000;
  const inside = d <= radiusKm;

  if (fence.inside === null || fence.inside === undefined) {
    return { action: 'baseline', inside };
  }
  if (inside && fence.inside === false) {
    return { action: 'enter', inside: true };
  }
  if (!inside && fence.inside === true && d > radiusKm * REARM_FACTOR) {
    return { action: 'rearm', inside: false };
  }
  return { action: 'none' };
}
