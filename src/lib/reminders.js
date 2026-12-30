// Reminder time helpers. Times come from the student; no timetable is assumed.
export function parseTime(str) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(str || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return { h, min };
}

function atTime(dayDate, time) {
  const d = new Date(dayDate);
  d.setHours(time.h, time.min, 0, 0);
  return d.getTime();
}

// Next future occurrence (ms) strictly after `now`, or null if invalid.
export function nextReminderAt(reminder, now = Date.now()) {
  const time = parseTime(reminder?.time);
  if (!time) return null;
  if (reminder.repeatDaily) {
    const today = atTime(now, time);
    return today > now ? today : today + 24 * 60 * 60 * 1000;
  }
  if (!reminder.date) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(reminder.date);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const ts = atTime(d, time);
  return ts > now ? ts : null;
}

// Returns the occurrence timestamp if this reminder should fire now.
export function dueReminderAt(reminder, now = Date.now()) {
  const time = parseTime(reminder?.time);
  if (!time) return null;
  if (reminder.repeatDaily) {
    const today = atTime(now, time);
    for (const ts of [today, today - 24 * 60 * 60 * 1000]) {
      if (now >= ts && now - ts < 60000) return ts;
    }
    return null;
  }
  if (!reminder.date) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(reminder.date);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const ts = atTime(d, time);
  if (now >= ts && now - ts < 5 * 60 * 1000) return ts;
  return null;
}

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function todayDateString(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
