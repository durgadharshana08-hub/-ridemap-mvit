import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, LocateFixed, Star, Shuffle, ChevronRight, Map as MapIcon, Bus as BusIcon, Sun, Moon } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useLive } from '../lib/live.jsx';
import MapView from '../components/MapView.jsx';
import ConnectionChip from '../components/ConnectionChip.jsx';
import { AvailBadge, MoveBadge, BusThumb } from '../components/BusCard.jsx';
import { findBusByNumber, isBusAvailable, routeLabel, formatDistance, timeAgo } from '../lib/format.js';
import { distanceKm } from '../lib/geo.js';

export default function Home() {
  const { t, state, location, enableLocation, lang, toggleFavourite, pushToast, setPrefs } = useApp();
  const { buses, connection, snapshotAt } = useLive();
  const navigate = useNavigate();
  const [focus, setFocus] = useState(null);
  const focusedRef = useRef(false);
  const now = Date.now();

  const allottedNo = state.profile.allottedBus;
  const allotted = findBusByNumber(buses, allottedNo);
  const allottedAvailable = isBusAvailable(allotted, now);
  const allottedPos = allottedAvailable ? { lat: allotted.lat, lon: allotted.lon } : null;
  const userPos = location.coords;

  // Map shows only live (fresh) bus positions, never stale or made-up positions.
  const liveBuses = useMemo(
    () =>
      buses
        .filter((b) => isBusAvailable(b, now) && Number.isFinite(b.lat) && Number.isFinite(b.lon))
        .map((b) => ({ id: b.id, busNo: b.busNo, lat: b.lat, lon: b.lon })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [buses, snapshotAt]
  );

  useEffect(() => {
    if (focusedRef.current) return;
    if (allottedPos) {
      focusedRef.current = true;
      setFocus({ lat: allottedPos.lat, lon: allottedPos.lon, zoom: 14, key: 'home-initial-allotted' });
    } else if (userPos) {
      focusedRef.current = true;
      setFocus({ lat: userPos.lat, lon: userPos.lon, zoom: 13, key: 'home-initial-user' });
    }
  }, [allottedPos, userPos]);

  const studentName = state.profile.name.trim() || t('home.studentFallback');

  const nearby = useMemo(() => {
    if (!location.coords) return [];
    return liveBuses
      .map((b) => ({ ...b, d: distanceKm(location.coords, { lat: b.lat, lon: b.lon }) }))
      .filter((b) => b.d !== null)
      .sort((a, b) => a.d - b.d)
      .slice(0, 5);
  }, [liveBuses, location.coords]);

  const showSetup = !state.profile.name.trim() || !String(allottedNo || '').trim();

  function handleFav() {
    if (!allotted) return;
    const added = toggleFavourite(allotted.busNo);
    pushToast(added ? t('fav.added') : t('fav.removed'), 'info');
  }

  const isFav = allotted ? state.favourites.includes(allotted.busNo) : false;

  const theme = state.prefs.theme === 'light' ? 'light' : 'dark';

  function changeTheme(value) {
    if (value === theme) return;
    setPrefs({ theme: value });
    pushToast(t('settings.themeSaved'), 'success');
  }

  return (
    <div className="page home-page">
      <section className="welcome">
        <div className="chip-row home-theme-row">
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
        <p className="eyebrow">{t('home.welcome')}</p>
        <h1>{t('home.greetingWelcome', { name: studentName })}</h1>
        <ConnectionChip />
      </section>

      {showSetup && (
        <section className="card setup-card">
          <div>
            <strong>{t('home.setupTitle')}</strong>
            <p className="small muted">{t('home.setupBody')}</p>
          </div>
          <button type="button" className="btn primary sm" onClick={() => navigate('/profile')}>
            {t('home.setupCta')}
          </button>
        </section>
      )}

      <section className="map-card home-map-card">
        {liveBuses.length === 0 && (
          <div className="map-empty-note">
            <BusIcon size={16} /> {connection === 'live' ? t('map.nearbyEmpty') : t('conn.cachedNote')}
          </div>
        )}
        <MapView
          buses={liveBuses}
          allottedBusNo={allottedNo}
          selectedBusNo={allottedNo}
          userPos={userPos}
          focus={focus}
          onMapClick={() => navigate('/map')}
          onMarkerClick={(bus) => navigate(`/bus/${bus.busNo}`)}
          height="100%"
        />
        <button type="button" className="map-open-btn" onClick={() => navigate('/map')}>
          <MapIcon size={15} /> {t('map.title')}
        </button>
      </section>

      <section className="card allotted-card">
        <div className="allotted-head">
          <div className="allotted-left">
            <div className="allotted-busno">{allottedNo || '—'}</div>
            <div className="allotted-text">
              <p className="tiny-label">{t('home.allottedBus')}</p>
              <strong>{allotted ? routeLabel(allotted) : allottedNo ? t('track.busNotFound') : t('home.notSet')}</strong>
              <div className="allotted-badges">
                {allotted && <AvailBadge available={allottedAvailable} />}
                {allotted && <MoveBadge bus={allotted} available={allottedAvailable} />}
              </div>
            </div>
          </div>
          {allotted && (
            <button
              type="button"
              className={`icon-btn star ${isFav ? 'active' : ''}`}
              aria-label={isFav ? t('track.favRemove') : t('track.favAdd')}
              onClick={handleFav}
            >
              <Star size={20} fill={isFav ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>
        <div className="allotted-meta">
          <span>
            <MapPin size={14} /> {t('home.boardAt', { place: state.profile.boardingLocation || t('home.notSet') })}
          </span>
          <span>
            {allottedAvailable
              ? `${t('status.lastUpdated')}: ${timeAgo(allotted.systemTime * 1000, lang, now)}`
              : allotted && allotted.systemTime
                ? `${t('status.notReporting')} · ${timeAgo(allotted.systemTime * 1000, lang, now)}`
                : t('status.notReporting')}
          </span>
        </div>
        <div className="allotted-actions">
          {allottedNo ? (
            <>
              <button type="button" className="btn primary" onClick={() => navigate(`/bus/${allottedNo}`)}>
                {t('common.track')}
              </button>
              <button
                type="button"
                className={`btn ${allotted && !allottedAvailable ? 'amber' : 'secondary'}`}
                onClick={() => navigate('/alternatives')}
              >
                <Shuffle size={16} /> {t('track.findAlt')}
              </button>
            </>
          ) : (
            <button type="button" className="btn primary" onClick={() => navigate('/profile')}>
              {t('home.setupCta')}
            </button>
          )}
        </div>
      </section>

      <section className="nearby-section">
        <div className="section-head">
          <div>
            <h2>{t('home.nearby')}</h2>
            <p className="muted small">{t('home.nearbySub')}</p>
          </div>
          {location.coords && (
            <button type="button" className="link-btn" onClick={() => navigate('/map')}>
              {t('home.seeOnMap')} <ChevronRight size={14} />
            </button>
          )}
        </div>

        {!location.coords ? (
          <div className="card empty-card">
            <LocateFixed size={22} />
            <p className="muted small">
              {location.status === 'denied'
                ? t('map.locationBlocked')
                : location.status === 'unavailable'
                  ? t('map.locationUnavailable')
                  : location.status === 'requesting'
                    ? t('map.locationRequesting')
                    : t('home.nearbyNoLocation')}
            </p>
            <div className="btn-row">
              <button type="button" className="btn primary sm" onClick={enableLocation}>
                <LocateFixed size={15} />{' '}
                {location.status === 'denied' || location.status === 'unavailable' ? t('common.retry') : t('common.enable')}
              </button>
              <button type="button" className="btn secondary sm" onClick={() => navigate('/map?manual=1')}>
                <MapPin size={15} /> {t('map.setManual')}
              </button>
            </div>
          </div>
        ) : nearby.length === 0 ? (
          <div className="card empty-card">
            <p className="muted small">{t('home.nearbyNoBuses')}</p>
          </div>
        ) : (
          <ul className="nearby-list">
            {nearby.map((item) => {
              const bus = buses.find((b) => b.id === item.id);
              if (!bus) return null;
              return (
                <li key={item.id}>
                  <button type="button" className="nearby-item" onClick={() => navigate(`/bus/${bus.busNo}`)}>
                    <BusThumb bus={bus} />
                    <span className="nearby-main">
                      <span className="nearby-title">
                        {t('type.bus')} {bus.busNo}
                        <span className="badge teal">{formatDistance(item.d)}</span>
                      </span>
                      <span className="nearby-sub">{routeLabel(bus)}</span>
                      <span className="nearby-sub">
                        {Number(bus.speed) > 0 ? t('status.moving') : t('status.stopped')} · {t('status.available')}
                      </span>
                    </span>
                    <span className="nearby-go">
                      <ChevronRight size={18} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
