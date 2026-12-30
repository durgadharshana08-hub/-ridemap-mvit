import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, LocateFixed } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { useLive } from '../lib/live.jsx';
import BusCard from '../components/BusCard.jsx';
import { prettyName } from '../lib/format.js';
import { distanceKm } from '../lib/geo.js';
import {
  allStopNames,
  busMatchesLocation,
  findBusByNumber,
  isBusAvailable,
  normNameLoose,
} from '../lib/routesHelpers.js';

// Students travel within this distance of a stop. Farther stops are not used as the nearest stop.
const NEAR_STOP_KM = 25;

const FILTERS = [
  { id: 'all', key: 'routes.filterAll' },
  { id: 'available', key: 'routes.filterAvailable' },
  { id: 'mine', key: 'routes.filterMine' },
];

export default function BusRoutes() {
  const { t, state, updateProfile, pushToast, location, enableLocation } = useApp();
  const { buses, connection } = useLive();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(() => new Set());
  const now = Date.now();

  const boarding = state.profile.boardingLocation || '';
  const allottedNo = state.profile.allottedBus;
  const stopOptions = useMemo(() => allStopNames(buses), [buses]);

  // Stop positions that exist in the live source (only some stops have coordinates).
  const stopCoords = useMemo(() => {
    const map = new Map();
    for (const bus of buses) {
      for (const s of bus.stops || []) {
        if (!Number.isFinite(s.lat) || !Number.isFinite(s.lon)) continue;
        const name = prettyName(s.name);
        if (name && !map.has(name)) map.set(name, { lat: s.lat, lon: s.lon });
      }
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buses]);

  const locatedRef = useRef('');

  // After the student allows location, pick the nearest stop once for these coordinates.
  useEffect(() => {
    if (filter !== 'mine' || !location.coords) return;
    const sig = `${location.coords.lat.toFixed(3)},${location.coords.lon.toFixed(3)}`;
    if (locatedRef.current === sig) return;
    locatedRef.current = sig;
    let best = null;
    for (const [name, c] of stopCoords) {
      const d = distanceKm(location.coords, c);
      if (d !== null && d <= NEAR_STOP_KM && (!best || d < best.d)) best = { name, d };
    }
    if (!state.profile.boardingLocation) {
      if (best) {
        updateProfile({ boardingLocation: best.name });
        pushToast(t('routes.nearStop', { stop: best.name }), 'info');
      } else {
        pushToast(t('routes.noNearStop'), 'warning');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, location.coords, stopCoords]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = [...buses];
    if (filter === 'available') list = list.filter((b) => isBusAvailable(b, now));
    if (filter === 'mine') list = boarding ? list.filter((b) => busMatchesLocation(b, boarding)) : [];

    if (q) {
      const nq = normNameLoose(q);
      list = list.filter((b) => {
        if (String(b.busNo).toLowerCase().includes(q)) return true;
        if (String(b.busNo).replace(/^0+/, '') === q) return true;
        if (normNameLoose(b.boarding).includes(nq)) return true;
        return (b.stops || []).some((s) => normNameLoose(s.name).includes(nq));
      });
    }

    list.sort((a, b) => {
      const aAllot = a.busNo === allottedNo ? 0 : 1;
      const bAllot = b.busNo === allottedNo ? 0 : 1;
      if (aAllot !== bAllot) return aAllot - bAllot;
      const aAvail = isBusAvailable(a, now) ? 0 : 1;
      const bAvail = isBusAvailable(b, now) ? 0 : 1;
      if (filter === 'mine' && aAvail !== bAvail) return aAvail - bAvail;
      return String(a.busNo).localeCompare(String(b.busNo), undefined, { numeric: true });
    });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buses, filter, query, boarding, allottedNo]);

  function toggleExpand(busNo) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(busNo)) next.delete(busNo);
      else next.add(busNo);
      return next;
    });
  }

  function handleBoardingChange(value) {
    if (!value) return;
    updateProfile({ boardingLocation: value });
    pushToast(t('routes.boardingLabel') + ': ' + value, 'info');
  }

  function selectFilter(id) {
    setFilter(id);
    // Ask for location access only when the student taps My Route, and only if it is not blocked.
    if (id === 'mine' && !location.coords && location.status !== 'denied') enableLocation();
  }

  const hasBoarding = Boolean(boarding.trim());

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('routes.title')}</h1>
        <p className="muted">{t('routes.subtitle')}</p>
      </header>

      <div className="search-box">
        <Search size={17} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('routes.searchPlaceholder')}
          aria-label={t('routes.searchPlaceholder')}
        />
        {query && (
          <button type="button" className="input-clear" aria-label={t('common.close')} onClick={() => setQuery('')}>
            <X size={16} />
          </button>
        )}
      </div>

      <div className="segmented" role="tablist" aria-label={t('routes.title')}>
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filter === f.id}
            className={`segmented-item ${filter === f.id ? 'active' : ''}`}
            onClick={() => selectFilter(f.id)}
          >
            {t(f.key)}
          </button>
        ))}
      </div>

      {filter === 'mine' && (
        <div className="card stop-picker">
          <label htmlFor="boarding-select" className="tiny-label">
            {t('routes.boardingLabel')}
          </label>
          <select
            id="boarding-select"
            className="input"
            value={stopOptions.includes(boarding) ? boarding : hasBoarding ? '__current' : ''}
            onChange={(e) => {
              if (e.target.value !== '__current') handleBoardingChange(e.target.value);
            }}
          >
            {!hasBoarding && <option value="">{t('routes.selectStop')}</option>}
            {hasBoarding && !stopOptions.includes(boarding) && <option value="__current">{boarding}</option>}
            {stopOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <div className="btn-row compact" style={{ marginTop: 8 }}>
            {location.status !== 'denied' && !location.coords && (
              <button type="button" className="btn secondary sm" onClick={enableLocation}>
                <LocateFixed size={15} /> {t('map.useMyLocation')}
              </button>
            )}
          </div>
          {!location.coords && location.status === 'denied' && (
            <p className="small amber-text">{t('routes.locationDenied')}</p>
          )}
          {!location.coords && location.status !== 'denied' && (
            <p className="small muted">{t('routes.locationAsk')}</p>
          )}
          <p className="small muted">{t('routes.myRouteHint')}</p>
        </div>
      )}

      {connection !== 'live' && <div className="banner amber">{t('conn.cachedNote')}</div>}

      {filter === 'mine' && !hasBoarding ? (
        <div className="card empty-card">
          <p className="muted">{t('routes.noMineNoPlace')}</p>
          <button type="button" className="btn primary sm" onClick={() => navigate('/profile')}>
            {t('profile.edit')}
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card empty-card">
          <p className="muted">
            {filter === 'mine' ? t('routes.noMine', { place: boarding }) : t('routes.empty')}
          </p>
        </div>
      ) : (
        <div className="card-list">
          {filtered.map((bus) => (
            <BusCard
              key={bus.id}
              bus={bus}
              now={now}
              highlightLocation={filter === 'mine' ? boarding : ''}
              expanded={expanded.has(bus.busNo)}
              onToggleExpand={toggleExpand}
              extra={
                <div className="bus-card-actions top">
                  <button type="button" className="btn primary sm" onClick={() => navigate(`/bus/${bus.busNo}`)}>
                    {t('common.track')}
                  </button>
                </div>
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
