import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Star,
  MapPin,
  Navigation,
  Clock,
  Gauge,
  Shuffle,
  LocateFixed,
  Info,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useLive } from '../lib/live.jsx';
import MapView from '../components/MapView.jsx';
import { RouteTimeline, AvailBadge, MoveBadge } from '../components/BusCard.jsx';
import {
  findBusByNumber,
  isBusAvailable,
  isMoving,
  routeLabel,
  routeParts,
  formatDistance,
  formatDateTime,
  timeAgo,
  hasStopCoords,
  nearestStopIndex,
} from '../lib/format.js';
import { distanceKm } from '../lib/geo.js';

export default function BusTracking() {
  const { busNo } = useParams();
  const navigate = useNavigate();
  const { t, state, location, enableLocation, toggleFavourite, pushToast, lang } = useApp();
  const { buses, connection, snapshotAt } = useLive();
  const [focus, setFocus] = useState(null);
  const focusedRef = useRef(false);
  const askedLocationRef = useRef(false);
  const now = Date.now();

  const bus = findBusByNumber(buses, busNo);
  const available = isBusAvailable(bus, now);
  const isAllotted = bus && state.profile.allottedBus === bus.busNo;
  const isFav = bus ? state.favourites.includes(bus.busNo) : false;

  const stopCoordsPath = useMemo(() => {
    if (!bus || !hasStopCoords(bus)) return null;
    return bus.stops.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon)).map((s) => [s.lat, s.lon]);
  }, [bus]);

  // Ask for location access when this page opens and location is not on yet.
  useEffect(() => {
    if (askedLocationRef.current) return;
    askedLocationRef.current = true;
    if (!location.coords && location.status === 'off') enableLocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (focusedRef.current || !bus) return;
    if (available) {
      focusedRef.current = true;
      setFocus({ lat: bus.lat, lon: bus.lon, zoom: 15, key: `bus-${bus.busNo}` });
    } else if (location.coords) {
      focusedRef.current = true;
      setFocus({ lat: location.coords.lat, lon: location.coords.lon, zoom: 12, key: 'bus-user' });
    }
  }, [bus, available, location.coords]);

  if (!bus) {
    return (
      <div className="page">
        <div className="page-head-row">
          <button type="button" className="icon-btn" aria-label={t('common.back')} onClick={() => navigate(-1)}>
            <ArrowLeft size={20} />
          </button>
          <h1>{t('track.title', { n: busNo })}</h1>
        </div>
        <div className="card empty-card">
          <p className="muted">{t('track.busNotFound')}</p>
          <button type="button" className="btn primary sm" onClick={() => navigate('/routes')}>
            {t('nav.routes')}
          </button>
        </div>
      </div>
    );
  }

  const nearestIdx = available && hasStopCoords(bus) ? nearestStopIndex(bus) : null;
  const dist = available && location.coords ? distanceKm(location.coords, { lat: bus.lat, lon: bus.lon }) : null;
  const { from, to } = routeParts(bus);
  const reportMs = bus.systemTime ? bus.systemTime * 1000 : null;

  const mapBuses = available ? [{ id: bus.id, busNo: bus.busNo, lat: bus.lat, lon: bus.lon }] : [];

  // Route in the phone map app from the student's place to the live bus position.
  const directionsUrl =
    dist !== null && location.coords
      ? `https://www.google.com/maps/dir/?api=1&origin=${location.coords.lat},${location.coords.lon}&destination=${bus.lat},${bus.lon}&travelmode=driving`
      : '';

  function handleFav() {
    const added = toggleFavourite(bus.busNo);
    pushToast(added ? t('fav.added') : t('fav.removed'), 'info');
  }

  return (
    <div className="page tracking-page">
      <div className="page-head-row">
        <button type="button" className="icon-btn" aria-label={t('common.back')} onClick={() => navigate(-1)}>
          <ArrowLeft size={20} />
        </button>
        <div className="head-row-title">
          <h1>{t('track.title', { n: bus.busNo })}</h1>
          <p className="muted small">{from} → {to}</p>
        </div>
        <button
          type="button"
          className={`icon-btn star ${isFav ? 'active' : ''}`}
          aria-label={isFav ? t('track.favRemove') : t('track.favAdd')}
          onClick={handleFav}
        >
          <Star size={21} fill={isFav ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="track-badges">
        <AvailBadge available={available} />
        <MoveBadge bus={bus} available={available} />
        {isAllotted && <span className="badge blue">{t('routes.allottedBadge')}</span>}
        {dist !== null && <span className="badge teal">{formatDistance(dist)}</span>}
      </div>

      {connection !== 'live' && (
        <div className="banner amber">{t('track.staleData', { time: snapshotAt ? formatDateTime(snapshotAt, lang) : '—' })}</div>
      )}

      {!available && (
        <div className="banner red">
          {t('track.unavailableBanner', { time: reportMs ? formatDateTime(reportMs, lang) : '—' })}
        </div>
      )}

      <section className="map-card track-map-card">
        {!available && (
          <div className="map-empty-note center">
            <Info size={15} /> {t('map.noPosition')}
          </div>
        )}
        <MapView
          buses={mapBuses}
          selectedBusNo={bus.busNo}
          allottedBusNo={state.profile.allottedBus}
          userPos={location.coords}
          focus={focus}
          path={stopCoordsPath}
          pathKey={`stops-${bus.busNo}`}
          height="100%"
        />
      </section>

      <section className="card">
        <h2 className="card-title">{t('track.status')}</h2>
        <div className="stat-grid">
          <div className="stat">
            <span className="stat-icon"><Navigation size={16} /></span>
            <span className="stat-label">{t('track.movement')}</span>
            <span className="stat-value">{available ? (isMoving(bus) ? `${t('status.moving')} · ${bus.speed} km/h` : t('status.stopped')) : t('status.notAvailable')}</span>
          </div>
          <div className="stat">
            <span className="stat-icon"><Clock size={16} /></span>
            <span className="stat-label">{t('track.eta')}</span>
            <span className="stat-value muted">{t('status.notAvailable')}</span>
          </div>
          <div className="stat">
            <span className="stat-icon"><MapPin size={16} /></span>
            <span className="stat-label">{t('track.distance')}</span>
            <span className="stat-value">
              {dist !== null ? formatDistance(dist) : location.coords ? t('status.notAvailable') : t('common.disabled')}
            </span>
            {!location.coords && (
              <button type="button" className="link-btn small" onClick={enableLocation}>
                <LocateFixed size={13} />{' '}
                {location.status === 'denied' || location.status === 'unavailable' ? t('common.retry') : t('common.enable')}
              </button>
            )}
          </div>
          <div className="stat">
            <span className="stat-icon"><Gauge size={16} /></span>
            <span className="stat-label">{t('track.lastUpdate')}</span>
            <span className="stat-value">
              {reportMs ? `${formatDateTime(reportMs, lang)}` : '—'}
              {reportMs && <span className="muted"> · {timeAgo(reportMs, lang, now)}</span>}
            </span>
          </div>
        </div>
        <p className="small muted stat-note">{t('map.etaNotAvailable')}</p>
      </section>

      {available && (
        <section className="card">
          <h2 className="card-title"><Navigation size={17} /> {t('track.reachTitle')}</h2>
          {dist !== null ? (
            <>
              <p className="small">{t('track.reachBody', { bus: bus.busNo, dist: formatDistance(dist) })}</p>
              <a className="btn primary sm" href={directionsUrl} target="_blank" rel="noopener noreferrer">
                <Navigation size={15} /> {t('track.directions')}
              </a>
              <p className="tiny muted">{t('track.directionsNote')}</p>
            </>
          ) : (
            <>
              <p className={`small ${location.status === 'denied' ? 'amber-text' : 'muted'}`}>
                {location.status === 'denied' ? t('map.locationBlocked') : t('routes.locationAsk')}
              </p>
              <div className="btn-row compact">
                <button type="button" className="btn primary sm" onClick={enableLocation}>
                  <LocateFixed size={15} /> {t('track.enableLocation')}
                </button>
                <button type="button" className="btn secondary sm" onClick={() => navigate('/map?manual=1')}>
                  <MapPin size={15} /> {t('map.setManual')}
                </button>
              </div>
            </>
          )}
        </section>
      )}

      <section className="card">
        <h2 className="card-title">{t('track.info')}</h2>
        <dl className="info-list">
          <div>
            <dt>{t('track.route')}</dt>
            <dd>{routeLabel(bus)}</dd>
          </div>
          <div>
            <dt>{t('track.plate')}</dt>
            <dd>{bus.plate || t('status.notAvailable')}</dd>
          </div>
          <div>
            <dt>{t('track.capacity')}</dt>
            <dd>{Number.isFinite(bus.seatCount) ? t('track.capacityValue', { n: bus.seatCount }) : t('status.notAvailable')}</dd>
          </div>
          {available && (
            <div>
              <dt>{t('track.coords')}</dt>
              <dd>{bus.lat.toFixed(5)}, {bus.lon.toFixed(5)}</dd>
            </div>
          )}
        </dl>

        <h3 className="sub-title">{t('track.fullRoute')}</h3>
        {nearestIdx === null && (bus.stops || []).length > 0 && (
          <p className="small muted">{t('track.noStopCoords')}</p>
        )}
        <RouteTimeline bus={bus} nearestIdx={nearestIdx} />
        <p className="tiny muted source-note">{t('track.liveSource')}</p>
      </section>

      <div className="btn-row">
        <button type="button" className="btn secondary" onClick={() => navigate('/alternatives')}>
          <Shuffle size={16} /> {t('track.findAlt')}
        </button>
      </div>
    </div>
  );
}
