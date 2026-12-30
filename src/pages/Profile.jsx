import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pencil, Star, MapPin, Star as StarIcon, Languages, Bell } from 'lucide-react';
import { useApp, DEPARTMENTS, YEARS } from '../context/AppContext.jsx';
import { useLive } from '../lib/live.jsx';
import { allStopNames, formatRadius } from '../lib/format.js';
import { LANGUAGES } from '../i18n/index.js';
import { initialsOf } from '../components/AppShell.jsx';

function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`switch ${checked ? 'on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

export default function Profile() {
  const {
    t,
    state,
    updateProfile,
    setPrefs,
    pushToast,
    toggleFavourite,
    lang,
    location,
    enableLocation,
    disableLocation,
    useMyLocation,
    geo,
  } = useApp();
  const { buses } = useLive();
  const navigate = useNavigate();
  const profile = state.profile;
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');

  const sortedBuses = useMemo(
    () => [...buses].sort((a, b) => String(a.busNo).localeCompare(String(b.busNo), undefined, { numeric: true })),
    [buses]
  );
  const stopOptions = useMemo(() => allStopNames(buses), [buses]);

  function openEdit() {
    const inStops = stopOptions.includes(profile.boardingLocation);
    setForm({
      name: profile.name,
      department: DEPARTMENTS.includes(profile.department) ? profile.department : '',
      year: YEARS.includes(String(profile.year)) ? String(profile.year) : '',
      allottedBus: profile.allottedBus || '',
      boardingChoice: inStops ? profile.boardingLocation : profile.boardingLocation ? '__other' : '',
      boardingCustom: inStops ? '' : profile.boardingLocation,
      phone: profile.phone || '',
      language: profile.language,
    });
    setError('');
    setEditing(true);
  }

  function handleSave(e) {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) {
      setError(t('profile.nameRequired'));
      return;
    }
    if (name.length > 60) {
      setError(t('profile.nameRequired'));
      return;
    }
    if (!form.department || !DEPARTMENTS.includes(form.department)) {
      setError(t('profile.departmentRequired'));
      return;
    }
    if (!form.year || !YEARS.includes(String(form.year))) {
      setError(t('profile.yearRequired'));
      return;
    }
    const validNos = sortedBuses.map((b) => b.busNo);
    if (!form.allottedBus || (validNos.length > 0 && !validNos.includes(form.allottedBus))) {
      setError(t('profile.busInvalid'));
      return;
    }
    const boarding =
      form.boardingChoice === '__other' ? form.boardingCustom.trim().slice(0, 60) : form.boardingChoice;
    if (!boarding) {
      setError(t('profile.boardingRequired'));
      return;
    }
    const phone = String(form.phone || '').replace(/[\s-]/g, '');
    if (phone && !/^\+?\d{10,15}$/.test(phone)) {
      setError(t('profile.phoneInvalid'));
      return;
    }
    updateProfile({
      name,
      department: form.department,
      year: form.year,
      allottedBus: form.allottedBus,
      boardingLocation: boarding,
      phone,
      language: form.language,
    });
    pushToast(t('profile.saved'), 'success');
    setEditing(false);
  }

  const favBuses = state.favourites
    .map((no) => sortedBuses.find((b) => b.busNo === no))
    .filter(Boolean);

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('profile.title')}</h1>
        <p className="muted">{t('profile.subtitle')}</p>
      </header>

      {!editing ? (
        <>
          <section className="card profile-card">
            <div className="profile-top">
              <span className="profile-avatar">{initialsOf(profile.name)}</span>
              <div className="profile-name">
                <strong>{profile.name || t('home.notSet')}</strong>
                <span className="muted small">
                  {profile.department || t('home.notSet')} · {profile.year ? t('profile.yearOption', { n: profile.year }) : t('home.notSet')}
                </span>
              </div>
              <button type="button" className="btn secondary sm" onClick={openEdit}>
                <Pencil size={15} /> {t('profile.edit')}
              </button>
            </div>

            <dl className="info-list">
              <div>
                <dt>{t('profile.bus')}</dt>
                <dd>{profile.allottedBus ? `Bus ${profile.allottedBus}` : t('home.notSet')}</dd>
              </div>
              <div>
                <dt>{t('profile.boarding')}</dt>
                <dd>{profile.boardingLocation || t('home.notSet')}</dd>
              </div>
              <div>
                <dt>{t('profile.phone')}</dt>
                <dd>{profile.phone || t('home.notSet')}</dd>
              </div>
              <div>
                <dt>{t('profile.language')}</dt>
                <dd>{LANGUAGES.find((l) => l.code === profile.language)?.label || 'English'}</dd>
              </div>
            </dl>
          </section>

          <section className="card">
            <h2 className="card-title"><Star size={17} /> {t('profile.favourites')}</h2>
            {favBuses.length === 0 ? (
              <p className="small muted">{t('profile.noFavs')}</p>
            ) : (
              <div className="chip-row">
                {favBuses.map((b) => (
                  <button key={b.id} type="button" className="chip" onClick={() => navigate(`/bus/${b.busNo}`)}>
                    Bus {b.busNo}
                  </button>
                ))}
              </div>
            )}
            <button type="button" className="btn ghost sm" onClick={() => navigate('/favourites')}>
              {t('profile.viewFavourites')}
            </button>
          </section>

          <section className="card">
            <h2 className="card-title"><MapPin size={17} /> {t('profile.geofences')}</h2>
            {state.geofences.length === 0 ? (
              <p className="small muted">{t('profile.noFences')}</p>
            ) : (
              <ul className="plain-list">
                {state.geofences.slice(0, 4).map((f) => (
                  <li key={f.id}>
                    <span>{f.label || t('geofence.defaultLabel')}</span>
                    <span className="small muted">Bus {f.busNo} · {formatRadius(f.radius)}</span>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className="btn ghost sm" onClick={() => navigate('/geofence')}>
              {t('profile.viewGeofences')}
            </button>
          </section>

          <section className="card">
            <h2 className="card-title"><Bell size={17} /> {t('profile.notifPrefs')}</h2>
            <div className="pref-row">
              <span>{t('profile.geofenceAlerts')}</span>
              <Toggle
                label={t('profile.geofenceAlerts')}
                checked={state.prefs.geofenceAlerts}
                onChange={(v) => setPrefs({ geofenceAlerts: v })}
              />
            </div>
            <div className="pref-row">
              <span>{t('profile.reminderAlerts')}</span>
              <Toggle
                label={t('profile.reminderAlerts')}
                checked={state.prefs.reminderAlerts}
                onChange={(v) => setPrefs({ reminderAlerts: v })}
              />
            </div>
            <div className="pref-row">
              <span>{t('profile.announcementAlerts')}</span>
              <Toggle
                label={t('profile.announcementAlerts')}
                checked={state.prefs.announcementAlerts}
                onChange={(v) => setPrefs({ announcementAlerts: v })}
              />
            </div>
            <p className="tiny muted">{t('profile.notifNote')}</p>
          </section>

          <section className="card">
            <h2 className="card-title"><Languages size={17} /> {t('profile.locationPrefs')}</h2>
            <div className="pref-row">
              <span>{t('profile.locationAllowed')}</span>
              <Toggle
                label={t('profile.locationAllowed')}
                checked={state.prefs.locationEnabled}
                onChange={(v) => (v ? enableLocation() : disableLocation())}
              />
            </div>
            {!state.prefs.locationEnabled && <p className="small muted">{t('profile.locationOffHint')}</p>}
            {state.prefs.locationEnabled && location.source === 'manual' && (
              <p className="small teal-text">{t('profile.locationManualHint', { label: location.label || `${location.coords.lat.toFixed(3)}, ${location.coords.lon.toFixed(3)}` })}</p>
            )}
            {state.prefs.locationEnabled && !location.coords && geo.status === 'denied' && (
              <p className="small amber-text">{t('profile.locationDeniedHint')}</p>
            )}
            {state.prefs.locationEnabled && location.source === 'manual' && (
              <button type="button" className="btn secondary sm" onClick={useMyLocation}>
                {t('map.useMyLocation')}
              </button>
            )}
          </section>

          <section className="card">
            <h2 className="card-title"><StarIcon size={17} /> {t('profile.language')}</h2>
            <div className="chip-row">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  className={`chip ${profile.language === l.code ? 'active' : ''}`}
                  onClick={() => updateProfile({ language: l.code })}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </section>
        </>
      ) : (
        <section className="card form-card">
          <form className="form" onSubmit={handleSave}>
            <div className="field">
              <label htmlFor="pf-name">{t('profile.name')}</label>
              <input
                id="pf-name"
                className="input"
                type="text"
                value={form.name}
                maxLength={60}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder={t('profile.namePlaceholder')}
                autoComplete="name"
              />
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="pf-dept">{t('profile.department')}</label>
                <select
                  id="pf-dept"
                  className="input"
                  value={form.department}
                  onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                >
                  <option value="">{t('profile.selectDepartment')}</option>
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="pf-year">{t('profile.year')}</label>
                <select
                  id="pf-year"
                  className="input"
                  value={form.year}
                  onChange={(e) => setForm((f) => ({ ...f, year: e.target.value }))}
                >
                  <option value="">{t('profile.selectYear')}</option>
                  {YEARS.map((y) => (
                    <option key={y} value={y}>{t('profile.yearOption', { n: y })}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="pf-bus">{t('profile.bus')}</label>
              <select
                id="pf-bus"
                className="input"
                value={form.allottedBus}
                onChange={(e) => setForm((f) => ({ ...f, allottedBus: e.target.value }))}
              >
                <option value="">{t('profile.selectBus')}</option>
                {sortedBuses.map((b) => (
                  <option key={b.id} value={b.busNo}>
                    Bus {b.busNo} — {b.boarding}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="pf-boarding">{t('profile.boarding')}</label>
              <select
                id="pf-boarding"
                className="input"
                value={form.boardingChoice}
                onChange={(e) => setForm((f) => ({ ...f, boardingChoice: e.target.value }))}
              >
                <option value="">{t('profile.boardingPlaceholder')}</option>
                {stopOptions.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
                <option value="__other">{t('profile.boardingCustom')}</option>
              </select>
            </div>
            {form.boardingChoice === '__other' && (
              <div className="field">
                <label htmlFor="pf-boarding-custom">{t('profile.boarding')}</label>
                <input
                  id="pf-boarding-custom"
                  className="input"
                  type="text"
                  value={form.boardingCustom}
                  maxLength={60}
                  onChange={(e) => setForm((f) => ({ ...f, boardingCustom: e.target.value }))}
                  placeholder={t('profile.boardingPlaceholder')}
                />
              </div>
            )}
            <div className="field">
              <label htmlFor="pf-phone">{t('profile.phone')}</label>
              <input
                id="pf-phone"
                className="input"
                type="tel"
                inputMode="tel"
                value={form.phone}
                maxLength={16}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder={t('profile.phonePlaceholder')}
                autoComplete="tel"
              />
              <p className="tiny muted">{t('profile.phoneHint')}</p>
            </div>
            <div className="field">
              <label htmlFor="pf-lang">{t('profile.language')}</label>
              <select
                id="pf-lang"
                className="input"
                value={form.language}
                onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))}
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>{l.label}</option>
                ))}
              </select>
            </div>

            {error && <p className="form-error">{error}</p>}

            <div className="btn-row">
              <button type="submit" className="btn primary">{t('common.save')}</button>
              <button type="button" className="btn secondary" onClick={() => setEditing(false)}>
                {t('common.cancel')}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
