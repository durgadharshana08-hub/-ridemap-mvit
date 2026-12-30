import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateGeofence, REARM_FACTOR } from '../src/lib/geofence.js';

// Campus-like point. Offsets are converted with the same Earth radius as distanceKm.
const KM_PER_DEG = (2 * Math.PI * 6371.0088) / 360;
const FENCE = { id: 'f1', busNo: '20', lat: 11.9238, lon: 79.6255, radius: 1000, enabled: true, label: 'Campus' };
const NOW = 1_700_000_000_000;
const fresh = (kmNorth) => ({
  busNo: '20',
  lat: FENCE.lat + kmNorth / KM_PER_DEG,
  lon: FENCE.lon,
  systemTime: Math.floor(NOW / 1000) - 5, // 5 s old: fresh
});
const stale = (kmNorth) => ({
  busNo: '20',
  lat: FENCE.lat + kmNorth / KM_PER_DEG,
  lon: FENCE.lon,
  systemTime: Math.floor(NOW / 1000) - (16 * 60), // 16 min old: stale
});
const run = (fence, bus) => evaluateGeofence(fence, bus, NOW);

// Small stateful loop that mirrors what Monitors.jsx does with the result.
function makeLoop() {
  let fence = { ...FENCE, inside: null };
  let alerts = 0;
  return {
    feed(kmNorth, bus = fresh(kmNorth)) {
      const r = run(fence, bus);
      if (r.action === 'baseline' || r.action === 'rearm') fence = { ...fence, inside: r.inside };
      if (r.action === 'enter') {
        fence = { ...fence, inside: true, lastTriggeredAt: NOW };
        alerts += 1;
      }
      return r.action;
    },
    get alerts() {
      return alerts;
    },
    get inside() {
      return fence.inside;
    },
  };
}

test('first reading records a silent baseline, outside', () => {
  const r = run({ ...FENCE, inside: null }, fresh(2));
  assert.deepEqual(r, { action: 'baseline', inside: false });
});

test('first reading records a silent baseline, inside (no alert)', () => {
  const r = run({ ...FENCE, inside: undefined }, fresh(0.5));
  assert.deepEqual(r, { action: 'baseline', inside: true });
});

test('moving outside while already outside does nothing', () => {
  assert.equal(run({ ...FENCE, inside: false }, fresh(3)).action, 'none');
});

test('outside -> inside fires exactly one alert, with no duplicates while inside', () => {
  const loop = makeLoop();
  assert.equal(loop.feed(2), 'baseline');
  assert.equal(loop.alerts, 0);
  assert.equal(loop.feed(1.5), 'none');
  assert.equal(loop.feed(0.6), 'enter');
  assert.equal(loop.alerts, 1);
  assert.equal(loop.feed(0.4), 'none');
  assert.equal(loop.feed(0.2), 'none');
  assert.equal(loop.alerts, 1);
  assert.equal(loop.inside, true);
});

test('stale or missing data never alerts and keeps the saved state', () => {
  const armed = { ...FENCE, inside: false };
  assert.equal(run(armed, stale(0.2)).action, 'none');
  assert.equal(run(armed, { ...fresh(0.2), lat: null }).action, 'none');
  assert.equal(run(armed, null).action, 'none');
  // A stale reading inside the fence must not fire the alert.
  const loop = makeLoop();
  loop.feed(2);
  assert.equal(loop.feed(0.2, stale(0.2)), 'none');
  assert.equal(loop.alerts, 0);
  // Fresh data right after still fires once.
  assert.equal(loop.feed(0.2), 'enter');
  assert.equal(loop.alerts, 1);
});

test('disabled fence is ignored', () => {
  assert.equal(run({ ...FENCE, enabled: false, inside: false }, fresh(0.2)).action, 'none');
});

test('hysteresis: no re-arm at 1.10x radius, no alert on re-entry before re-arm', () => {
  assert.equal(REARM_FACTOR, 1.15);
  const loop = makeLoop();
  loop.feed(2); // baseline outside
  loop.feed(0.5); // enter
  assert.equal(loop.alerts, 1);
  // Just outside the 1 km radius (1.10 km) is still inside the re-arm band.
  assert.equal(loop.feed(1.1), 'none');
  assert.equal(loop.inside, true);
  // Back inside: still armed as "inside", so no second alert.
  assert.equal(loop.feed(0.5), 'none');
  assert.equal(loop.alerts, 1);
  // Just inside 1.15x radius (1.149 km) does not re-arm (rule is strictly beyond it).
  assert.equal(loop.feed(1.149), 'none');
  assert.equal(loop.inside, true);
});

test('hysteresis: re-arms beyond 1.15x radius, then the next entry fires once more', () => {
  const loop = makeLoop();
  loop.feed(2);
  loop.feed(0.5);
  assert.equal(loop.alerts, 1);
  assert.equal(loop.feed(1.1), 'none');
  assert.equal(loop.feed(1.2), 'rearm');
  assert.equal(loop.inside, false);
  assert.equal(loop.alerts, 1);
  assert.equal(loop.feed(0.6), 'enter');
  assert.equal(loop.alerts, 2);
  assert.equal(loop.feed(0.3), 'none');
  assert.equal(loop.alerts, 2);
});

test('baseline inside does not alert until the bus leaves and returns', () => {
  const loop = makeLoop();
  assert.equal(loop.feed(0.5), 'baseline');
  assert.equal(loop.alerts, 0);
  assert.equal(loop.feed(1.2), 'rearm');
  assert.equal(loop.alerts, 0);
  assert.equal(loop.feed(0.5), 'enter');
  assert.equal(loop.alerts, 1);
});
