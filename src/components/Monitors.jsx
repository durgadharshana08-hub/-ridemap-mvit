import { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { useLive } from '../lib/live.jsx';
import { findBusByNumber } from '../lib/format.js';
import { evaluateGeofence } from '../lib/geofence.js';
import { dueReminderAt } from '../lib/reminders.js';
import { showBrowserNotification } from '../lib/notify.js';
import { sendSmsAlert } from '../lib/api.js';

// Runs Geo-Fence and departure-reminder checks while the app is open.
// Geo-Fence alerts use only fresh (verified by recency) live bus coordinates.
export default function Monitors() {
  const app = useApp();
  const { buses } = useLive();
  const stateRef = useRef(app.state);
  stateRef.current = app.state;
  const tRef = useRef(app.t);
  tRef.current = app.t;
  const [tick, setTick] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 10000);
    return () => clearInterval(id);
  }, []);

  // ----- Geo-Fence evaluation on each new snapshot -----
  useEffect(() => {
    const st = stateRef.current;
    if (!st.geofences || st.geofences.length === 0) return;
    const tt = tRef.current;
    const now = Date.now();

    for (const fence of st.geofences) {
      if (!fence || !fence.enabled) continue;
      const bus = findBusByNumber(buses, fence.busNo);
      const result = evaluateGeofence(fence, bus, now);

      if (result.action === 'baseline') {
        // First evaluation: record the baseline position without alerting.
        app.updateGeofence(fence.id, { inside: result.inside });
      } else if (result.action === 'enter') {
        app.updateGeofence(fence.id, { inside: true, lastTriggeredAt: now });
        if (st.prefs.geofenceAlerts) {
          const title = tt('geofence.alertTitle');
          const body = tt('geofence.alertBody', {
            bus: fence.busNo,
            place: fence.label || tt('geofence.defaultLabel'),
          });
          app.addNotification({ category: 'geofence', title, body, busNo: fence.busNo });
          void sendSmsAlert(`${title} ${body}`);
          showBrowserNotification(title, body, `geofence-${fence.id}`);
          app.pushToast(title, 'success');
        }
      } else if (result.action === 'rearm') {
        // Hysteresis: re-arm only after the bus clearly leaves the radius.
        app.updateGeofence(fence.id, { inside: false });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buses]);

  // ----- Departure reminders -----
  useEffect(() => {
    const st = stateRef.current;
    if (!st.reminders || st.reminders.length === 0) return;
    const tt = tRef.current;
    const now = Date.now();

    for (const r of st.reminders) {
      if (!r.enabled) continue;
      const due = dueReminderAt(r, now);
      if (due === null || r.lastFiredAt === due) continue;
      app.updateReminder(r.id, { lastFiredAt: due, ...(r.repeatDaily ? {} : { enabled: false }) });
      if (st.prefs.reminderAlerts) {
        const title = tt('ann.reminderTitle');
        const body = r.note
          ? tt('ann.reminderBody', { bus: r.busNo, note: r.note, time: r.time })
          : tt('ann.reminderBodyNoNote', { bus: r.busNo, time: r.time });
        app.addNotification({ category: 'reminder', title, body, busNo: r.busNo });
        void sendSmsAlert(`${title} ${body}`);
        showBrowserNotification(title, body, `reminder-${r.id}`);
        app.pushToast(title, 'success');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

  return null;
}
