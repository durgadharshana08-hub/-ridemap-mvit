import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Languages,
  Bell,
  MapPin,
  Database,
  Info,
  RefreshCw,
  WifiOff,
  Trash2,
  LocateFixed,
  Sun,
  Moon,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useLive } from '../lib/live.jsx';
import ConnectionChip from '../components/ConnectionChip.jsx';
import { LANGUAGES, translate } from '../i18n/index.js';
import { formatDateTime } from '../lib/format.js';
import { clearOfflineCache } from '../lib/live.jsx';

export default function Settings() {
  const {
    t,
    lang,
    state,
    updateProfile,
    setPrefs,
    pushToast,
    notifPermission,
    requestNotifications,
    location,
    enableLocation,
    disableLocation,
    setManualLocation,
    useMyLocation,
    clearSavedData,
  } = useApp();
  const live = useLive();
  const navigate = useNavigate();
  const [perm, setPerm] = useState(notifPermission);
  const [confirmClear, setConfirmClear] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);

  useEffect(() => {
    setPerm(notifPermission);
  }, [notifPermission]);

  async function askPermission() {
    const res = await requestNotifications();
    setPerm(res);
    pushToast(t('settings.notifRequested'), 'info');
  }

  function changeLanguage(code) {
    updateProfile({ language: code });
    pushToast(translate(code, 'settings.languageSaved'), 'success');
  }

  const theme = state.prefs.theme === 'light' ? 'light' : 'dark';

  function changeTheme(value) {
    setPrefs({ theme: value });
    pushToast(t('settings.themeSaved'), 'success');
  }

  function handleClear() {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    clearSavedData();
    clearOfflineCache();
    setConfirmClear(false);
    pushToast(t('settings.cleared'), 'info');
  }

  const permLabel =
    perm === 'granted'
      ? t('settings.notifGranted')
      : perm === 'denied'
        ? t('settings.notifDenied')
        : perm === 'unsupported'
          ? t('settings.notifUnsupported')
          : t('settings.notifDefault');

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('settings.title')}</h1>
        <p className="muted">{t('settings.subtitle')}</p>
      </header>

      <section className="card">
        <h2 className="card-title"><Sun size={17} /> {t('settings.appearance')}</h2>
        <div className="chip-row">
          <button
            type="button"
            className={`chip ${theme === 'dark' ? 'active' : ''}`}
            onClick={() => changeTheme('dark')}
          >
            <Moon size={14} /> {t('settings.themeDark')}
          </button>
          <button
            type="button"
            className={`chip ${theme === 'light' ? 'active' : ''}`}
            onClick={() => changeTheme('light')}
          >
            <Sun size={14} /> {t('settings.themeLight')}
          </button>
        </div>
        <p className="tiny muted">{t('settings.themeHint')}</p>
      </section>

      <section className="card">
        <h2 className="card-title"><Languages size={17} /> {t('settings.language')}</h2>
        <div className="chip-row">
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="button"
              className={`chip ${state.profile.language === l.code ? 'active' : ''}`}
              onClick={() => changeLanguage(l.code)}
            >
              {l.label}
            </button>
          ))}
        </div>
        <p className="tiny muted">{t('settings.languageHint')}</p>
      </section>

      <section className="card">
        <h2 className="card-title"><Bell size={17} /> {t('settings.notifications')}</h2>
        <div className="pref-row">
          <span>{t('settings.notifBrowser')}</span>
          <span className={`badge ${perm === 'granted' ? 'green' : perm === 'denied' ? 'red' : 'slate'}`}>{permLabel}</span>
        </div>
        {perm !== 'granted' && perm !== 'unsupported' && (
          <button type="button" className="btn secondary sm" onClick={askPermission}>
            {t('settings.notifEnable')}
          </button>
        )}
        <div className="pref-row">
          <span>{t('profile.geofenceAlerts')}</span>
          <button
            type="button"
            role="switch"
            aria-checked={state.prefs.geofenceAlerts}
            aria-label={t('profile.geofenceAlerts')}
            className={`switch ${state.prefs.geofenceAlerts ? 'on' : ''}`}
            onClick={() => setPrefs({ geofenceAlerts: !state.prefs.geofenceAlerts })}
          >
            <span />
          </button>
        </div>
        <div className="pref-row">
          <span>{t('profile.reminderAlerts')}</span>
          <button
            type="button"
            role="switch"
            aria-checked={state.prefs.reminderAlerts}
            aria-label={t('profile.reminderAlerts')}
            className={`switch ${state.prefs.reminderAlerts ? 'on' : ''}`}
            onClick={() => setPrefs({ reminderAlerts: !state.prefs.reminderAlerts })}
          >
            <span />
          </button>
        </div>
        <p className="tiny muted">{t('profile.notifNote')}</p>
      </section>

      <section className="card">
        <h2 className="card-title"><MapPin size={17} /> {t('settings.location')}</h2>
        <div className="pref-row">
          <span>{t('profile.locationAllowed')}</span>
          <button
            type="button"
            role="switch"
            aria-checked={state.prefs.locationEnabled}
            aria-label={t('profile.locationAllowed')}
            className={`switch ${state.prefs.locationEnabled ? 'on' : ''}`}
            onClick={() => (state.prefs.locationEnabled ? disableLocation() : enableLocation())}
          >
            <span />
          </button>
        </div>
        {!state.prefs.locationEnabled && <p className="small muted">{t('profile.locationOffHint')}</p>}
        {state.prefs.locationEnabled && location.source === 'gps' && (
          <p className="small teal-text">
            <LocateFixed size={13} /> {location.coords.lat.toFixed(5)}, {location.coords.lon.toFixed(5)}
          </p>
        )}
        {state.prefs.locationEnabled && location.source === 'manual' && (
          <>
            <p className="small teal-text">
              {t('settings.manualLocation')}: {location.label || `${location.coords.lat.toFixed(4)}, ${location.coords.lon.toFixed(4)}`}
            </p>
            <div className="btn-row">
              <button type="button" className="btn secondary sm" onClick={useMyLocation}>
                {t('map.useMyLocation')}
              </button>
              <button type="button" className="btn ghost sm" onClick={() => setManualLocation(null)}>
                {t('settings.clearManual')}
              </button>
            </div>
          </>
        )}
        {state.prefs.locationEnabled && !location.coords && location.status === 'denied' && (
          <p className="small amber-text">{t('profile.locationDeniedHint')}</p>
        )}
      </section>

      <section className="card">
        <h2 className="card-title"><Database size={17} /> {t('settings.data')}</h2>
        <div className="pref-row">
          <span>{t('settings.connection')}</span>
          <span className={`badge ${live.connection === 'live' ? 'green' : live.connection === 'connecting' ? 'slate' : 'amber'}`}>
            {t(`conn.${live.connection}`)}
          </span>
        </div>
        <ConnectionChip />
        <p className="small muted">
          {t('settings.lastSync')}: {live.snapshotAt ? formatDateTime(live.snapshotAt, lang) : '—'}
        </p>
        <div className="btn-row">
          <button type="button" className="btn secondary sm" onClick={live.retry}>
            <RefreshCw size={15} /> {t('common.retry')}
          </button>
          <button type="button" className="btn ghost sm" onClick={() => navigate('/offline')}>
            <WifiOff size={15} /> {t('settings.offlineInfo')}
          </button>
        </div>
        <div className="divider" />
        <button type="button" className={`btn sm ${confirmClear ? 'danger' : 'danger-ghost'}`} onClick={handleClear}>
          <Trash2 size={15} /> {confirmClear ? t('settings.clearConfirm') : t('settings.clearData')}
        </button>
        {confirmClear && (
          <button type="button" className="btn ghost sm" onClick={() => setConfirmClear(false)}>
            {t('common.cancel')}
          </button>
        )}
      </section>

      <section className="card">
        <button
          type="button"
          className="card-toggle"
          aria-expanded={aboutOpen}
          aria-controls="about-ridemap-details"
          onClick={() => setAboutOpen((v) => !v)}
        >
          <span className="card-title"><Info size={17} /> {t('settings.about')}</span>
          {aboutOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
        {aboutOpen && (
          <div id="about-ridemap-details" className="card-toggle-body">
            <p className="small">{t('settings.aboutBody')}</p>
            <p className="small muted">{t('settings.availabilityNote')}</p>
            <p className="small muted">{t('settings.noTimetable')}</p>
            <p className="tiny muted">RideMap · MVIT Student Transport · v1.0.0</p>
          </div>
        )}
      </section>
    </div>
  );
}
