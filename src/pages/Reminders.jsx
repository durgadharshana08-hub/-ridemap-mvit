import React, { useEffect, useMemo, useState } from 'react';
import { AlarmClock, BellRing, Pencil, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useLive } from '../lib/live.jsx';
import { sortBuses, formatDateTime, formatShortTime } from '../lib/format.js';
import { nextReminderAt, todayDateString } from '../lib/reminders.js';

const EMPTY_FORM = { busNo: '', time: '', repeatDaily: true, date: '', note: '' };

export default function Reminders() {
  const {
    t,
    lang,
    state,
    addReminder,
    updateReminder,
    removeReminder,
    pushToast,
    notifPermission,
    requestNotifications,
  } = useApp();
  const { buses } = useLive();
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');
  const [perm, setPerm] = useState(notifPermission);
  const [tick, setTick] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    setPerm(notifPermission);
  }, [notifPermission]);

  const sortedBuses = useMemo(() => sortBuses(buses), [buses]);
  const now = tick;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.busNo) {
      setError(t('rem.invalidBus'));
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(form.time)) {
      setError(t('rem.invalidTime'));
      return;
    }
    if (!form.repeatDaily && !form.date) {
      setError(t('rem.invalidDate'));
      return;
    }
    const payload = {
      busNo: form.busNo,
      time: form.time,
      repeatDaily: form.repeatDaily,
      date: form.repeatDaily ? '' : form.date,
      note: form.note.trim(),
    };
    if (editingId) {
      updateReminder(editingId, { ...payload, enabled: true, lastFiredAt: 0 });
      pushToast(t('rem.updated'), 'success');
    } else {
      addReminder(payload);
      pushToast(t('rem.added'), 'success');
    }
    setForm(EMPTY_FORM);
    setEditingId(null);
    setError('');
    // Ask for browser notifications here, while the submit click is still active.
    if (perm === 'default') {
      const res = await requestNotifications();
      setPerm(res);
    }
  }

  function startEdit(r) {
    setEditingId(r.id);
    setForm({ busNo: r.busNo, time: r.time, repeatDaily: r.repeatDaily, date: r.date || '', note: r.note || '' });
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function askPermission() {
    const res = await requestNotifications();
    setPerm(res);
  }

  const list = useMemo(() => {
    const withNext = (state.reminders || []).map((r) => ({
      r,
      next: nextReminderAt(r, now),
    }));
    return withNext.sort((a, b) => {
      if (a.next && b.next) return a.next - b.next;
      if (a.next) return -1;
      if (b.next) return 1;
      return String(a.r.busNo).localeCompare(String(b.r.busNo), undefined, { numeric: true });
    });
  }, [state.reminders, now]);

  const labelFor = (r) => `${formatShortTime(r.time ? nextOccurrenceTime(r) : null, lang)}`;

  function nextOccurrenceTime(r) {
    // local today time for compact label
    const [h, m] = r.time.split(':').map(Number);
    const d = new Date();
    d.setHours(h, m, 0, 0);
    return d.getTime();
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('rem.title')}</h1>
        <p className="muted">{t('rem.subtitle')}</p>
      </header>

      {perm !== 'granted' && perm !== 'unsupported' && (
        <div className="card notif-perm-card">
          <div className="perm-row">
            <BellRing size={18} />
            <span className="small">
              {perm === 'denied' ? t('geofence.notifDenied') : t('geofence.notifDefault')}
            </span>
          </div>
          <button type="button" className="btn secondary sm" onClick={askPermission}>
            {t('rem.enableNotif')}
          </button>
        </div>
      )}

      <section className="card form-card">
        <form className="form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="rm-bus">{t('rem.bus')}</label>
            <select
              id="rm-bus"
              className="input"
              value={form.busNo}
              onChange={(e) => setForm((f) => ({ ...f, busNo: e.target.value }))}
            >
              <option value="">{t('geofence.selectBus')}</option>
              {sortedBuses.map((b) => (
                <option key={b.id} value={b.busNo}>
                  Bus {b.busNo} — {b.boarding}
                </option>
              ))}
            </select>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="rm-time">{t('rem.time')}</label>
              <input
                id="rm-time"
                className="input"
                type="time"
                value={form.time}
                onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))}
              />
            </div>
            {!form.repeatDaily && (
              <div className="field">
                <label htmlFor="rm-date">{t('rem.date')}</label>
                <input
                  id="rm-date"
                  className="input"
                  type="date"
                  min={todayDateString()}
                  value={form.date}
                  onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                />
              </div>
            )}
          </div>

          <div className="pref-row">
            <span>{t('rem.repeat')}</span>
            <button
              type="button"
              role="switch"
              aria-checked={form.repeatDaily}
              aria-label={t('rem.repeat')}
              className={`switch ${form.repeatDaily ? 'on' : ''}`}
              onClick={() => setForm((f) => ({ ...f, repeatDaily: !f.repeatDaily }))}
            >
              <span />
            </button>
          </div>
          <p className="tiny muted">{t('rem.noDateHint')}</p>

          <div className="field">
            <label htmlFor="rm-note">{t('rem.noteLabel')}</label>
            <input
              id="rm-note"
              className="input"
              type="text"
              maxLength={80}
              value={form.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              placeholder={t('rem.notePlaceholder')}
            />
          </div>

          {error && <p className="form-error">{error}</p>}

          <div className="btn-row">
            <button type="submit" className="btn primary">
              {editingId ? t('rem.update') : t('rem.add')}
            </button>
            {editingId && (
              <button
                type="button"
                className="btn secondary"
                onClick={() => {
                  setEditingId(null);
                  setForm(EMPTY_FORM);
                  setError('');
                }}
              >
                {t('common.cancel')}
              </button>
            )}
          </div>
        </form>
      </section>

      <section>
        <div className="section-head">
          <h2>{t('rem.upcoming')}</h2>
        </div>
        {list.length === 0 ? (
          <div className="card empty-card">
            <AlarmClock size={22} />
            <p className="muted small">{t('rem.empty')}</p>
          </div>
        ) : (
          <ul className="card-list">
            {list.map(({ r, next }) => (
              <li key={r.id} className={`card reminder-card ${r.enabled ? '' : 'off'}`}>
                <div className="reminder-head">
                  <span className="reminder-busno">{r.busNo}</span>
                  <div className="reminder-main">
                    <strong>{labelFor(r)} · {r.repeatDaily ? t('rem.daily') : t('rem.oneOff')}</strong>
                    <p className="small muted">
                      Bus {r.busNo}
                      {r.note ? ` · ${r.note}` : ''}
                    </p>
                    <p className="tiny muted">
                      {next
                        ? t('rem.next', { time: formatDateTime(next, lang) })
                        : r.repeatDaily
                          ? '—'
                          : r.date
                            ? `${r.date} ${r.time}`
                            : '—'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={r.enabled}
                    aria-label={t('rem.repeat')}
                    className={`switch ${r.enabled ? 'on' : ''}`}
                    onClick={() => updateReminder(r.id, { enabled: !r.enabled })}
                  >
                    <span />
                  </button>
                </div>
                <div className="fence-actions">
                  <span className="spacer" />
                  <button type="button" className="btn ghost sm" onClick={() => startEdit(r)}>
                    <Pencil size={14} /> {t('common.edit')}
                  </button>
                  <button
                    type="button"
                    className="btn danger-ghost sm"
                    onClick={() => {
                      removeReminder(r.id);
                      if (editingId === r.id) {
                        setEditingId(null);
                        setForm(EMPTY_FORM);
                      }
                      pushToast(t('rem.deleted'), 'info');
                    }}
                  >
                    <Trash2 size={14} /> {t('common.delete')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
