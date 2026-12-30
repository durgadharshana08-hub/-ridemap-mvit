import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  MapPin,
  BellRing,
  Pencil,
  Trash2,
  Crosshair,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useLive } from '../lib/live.jsx';
import MapView from '../components/MapView.jsx';
import { searchPlaces } from '../lib/places.js';
import { findBusByNumber, isBusAvailable, formatDistance, formatRadius } from '../lib/format.js';
import { distanceKm } from '../lib/geo.js';

export default function Geofence() {
  const {
    t,
    state,
    addGeofence,
    updateGeofence,
    removeGeofence,
    pushToast,
    notifPermission,
    requestNotifications,
    location,
  } = useApp();
  const { buses, connection } = useLive();
  const now = Date.now();

  const [pin, setPin] = useState(null);
  const [radius, setRadius] = useState(500);
  const [busNo, setBusNo] = useState('');
  const [label, setLabel] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [query, setQuery] = useState('');
  const [placeResults, setPlaceResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [placeError, setPlaceError] = useState('');
  const [focus, setFocus] = useState(null);
  const [perm, setPerm] = useState(notifPermission);
  const focusKeyRef = useRef(0);

  useEffect(() => {
    setPerm(notifPermission);
  }, [notifPermission]);

  const liveBuses = useMemo(
    () =>
      buses
        .filter((b) => isBusAvailable(b, now) && Number.isFinite(b.lat) && Number.isFinite(b.lon))
        .map((b) => ({ id: b.id, busNo: b.busNo, lat: b.lat, lon: b.lon })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [buses]
  );

  const sortedBuses = useMemo(
    () => [...buses].sort((a, b) => String(a.busNo).localeCompare(String(b.busNo), undefined, { numeric: true })),
    [buses]
  );

  // Place search (debounced).
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setPlaceResults([]);
      setPlaceError('');
      setSearching(false);
      return undefined;
    }
    const controller = new AbortController();
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchPlaces(q, controller.signal);
        if (!controller.signal.aborted) {
          setPlaceResults(results);
          setPlaceError(results.length === 0 ? t('geofence.searchNoResult') : '');
        }
      } catch (err) {
        if (!controller.signal.aborted && err.name !== 'AbortError') {
          setPlaceResults([]);
          setPlaceError(t('geofence.searchFailed'));
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 600);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, t]);

  function moveFocus(lat, lon, zoom = 14) {
    focusKeyRef.current += 1;
    setFocus({ lat, lon, zoom, key: `gf-${focusKeyRef.current}` });
  }

  function pickPlace(place) {
    setPin({ lat: place.lat, lon: place.lon });
    setLabel((prev) => prev.trim() || place.label);
    setQuery('');
    setPlaceResults([]);
    moveFocus(place.lat, place.lon, 15);
  }

  function handleMapClick(latlng) {
    setPin({ lat: latlng.lat, lon: latlng.lng });
  }

  function startEdit(fence) {
    setEditingId(fence.id);
    setPin({ lat: fence.lat, lon: fence.lon });
    setRadius(fence.radius);
    setBusNo(fence.busNo);
    setLabel(fence.label || '');
    moveFocus(fence.lat, fence.lon, 15);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function resetForm() {
    setEditingId(null);
    setPin(null);
    setRadius(500);
    setBusNo('');
    setLabel('');
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!pin) {
      pushToast(t('geofence.needPin'), 'warning');
      return;
    }
    if (!busNo) {
      pushToast(t('geofence.needBus'), 'warning');
      return;
    }
    const finalLabel = label.trim() || t('geofence.defaultLabel');
    if (editingId) {
      updateGeofence(editingId, {
        label: finalLabel,
        lat: pin.lat,
        lon: pin.lon,
        radius: Number(radius),
        busNo,
        inside: null,
      });
      pushToast(t('geofence.updatedMsg'), 'success');
    } else {
      addGeofence({ label: finalLabel, lat: pin.lat, lon: pin.lon, radius: Number(radius), busNo });
      pushToast(t('geofence.created'), 'success');
    }
    resetForm();
    // Ask for browser notifications here, while the save click is still active.
    if (perm === 'default') {
      const res = await requestNotifications();
      setPerm(res);
    }
  }

  function handleDelete(fence) {
    removeGeofence(fence.id);
    if (editingId === fence.id) resetForm();
    pushToast(t('geofence.deleted'), 'info');
  }

  async function askPermission() {
    const res = await requestNotifications();
    setPerm(res);
    pushToast(
      res === 'granted' ? t('geofence.notifGranted') : res === 'denied' ? t('geofence.notifDenied') : t('geofence.notifDefault'),
      'info'
    );
  }

  const permText =
    perm === 'granted'
      ? t('geofence.notifGranted')
      : perm === 'denied'
        ? t('geofence.notifDenied')
        : perm === 'unsupported'
          ? t('geofence.notifUnsupported')
          : t('geofence.notifDefault');

  const fences = state.geofences || [];

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('geofence.title')}</h1>
        <p className="muted">{t('geofence.subtitle')}</p>
      </header>

      <section className="card notif-perm-card">
        <div className="perm-row">
          <BellRing size={18} />
          <span className="small">{permText}</span>
        </div>
        {perm !== 'granted' && perm !== 'unsupported' && (
          <button type="button" className="btn secondary sm" onClick={askPermission}>
            {t('geofence.notifPerm')}
          </button>
        )}
      </section>

      <section className="card form-card">
        <div className="search-box">
          <Search size={17} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('geofence.searchPlaceholder')}
            aria-label={t('geofence.searchPlaceholder')}
          />
          {query && (
            <button type="button" className="input-clear" aria-label={t('common.close')} onClick={() => setQuery('')}>
              <X size={16} />
            </button>
          )}
        </div>
        {query.trim().length >= 3 && (
          <div className="search-dropdown inline">
            {searching && <p className="dropdown-note">{t('common.loading')}</p>}
            {!searching && placeError && placeResults.length === 0 && <p className="dropdown-note">{placeError}</p>}
            {placeResults.map((p, i) => (
              <button key={`${p.lat}-${p.lon}-${i}`} type="button" className="dropdown-item place" onClick={() => pickPlace(p)}>
                <MapPin size={16} />
                <span className="dropdown-main">
                  <span>{p.label}</span>
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="map-card gf-map-card">
          <MapView
            buses={liveBuses}
            selectedBusNo={busNo || null}
            allottedBusNo={state.profile.allottedBus}
            userPos={location.coords}
            focus={focus}
            fence={pin ? { lat: pin.lat, lon: pin.lon, radius } : null}
            onMapClick={handleMapClick}
            onFenceMove={(p) => setPin((prev) => ({ lat: p.lat, lon: p.lng }))}
            height="100%"
          />
          {!pin && (
            <div className="map-empty-note center">
              <Crosshair size={15} /> {t('geofence.tapHint')}
            </div>
          )}
        </div>
        <p className="small muted">{t('geofence.tapHint')}</p>

        <form className="form" onSubmit={handleSave}>
          <div className="field">
            <label htmlFor="gf-bus">{t('geofence.bus')}</label>
            <select id="gf-bus" className="input" value={busNo} onChange={(e) => setBusNo(e.target.value)}>
              <option value="">{t('geofence.selectBus')}</option>
              {sortedBuses.map((b) => (
                <option key={b.id} value={b.busNo}>
                  Bus {b.busNo} — {b.boarding}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="gf-radius">
              {t('geofence.radiusLabel', { r: formatRadius(Number(radius)) })}
            </label>
            <input
              id="gf-radius"
              className="range"
              type="range"
              min="100"
              max="2000"
              step="50"
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
            />
            <div className="range-scale small muted">
              <span>100 m</span>
              <span>1 km</span>
              <span>2 km</span>
            </div>
          </div>

          <div className="field">
            <label htmlFor="gf-label">{t('geofence.label')}</label>
            <input
              id="gf-label"
              className="input"
              type="text"
              value={label}
              maxLength={60}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={t('geofence.labelPlaceholder')}
            />
          </div>

          {pin && (
            <p className="small muted">
              <MapPin size={13} /> {pin.lat.toFixed(5)}, {pin.lon.toFixed(5)}
            </p>
          )}

          <div className="btn-row">
            <button type="submit" className="btn primary" disabled={!pin || !busNo}>
              {editingId ? t('geofence.update') : t('geofence.save')}
            </button>
            {editingId && (
              <button type="button" className="btn secondary" onClick={resetForm}>
                {t('geofence.cancelEdit')}
              </button>
            )}
          </div>
        </form>
      </section>

      <section>
        <div className="section-head">
          <h2>{t('geofence.saved')}</h2>
        </div>
        {fences.length === 0 ? (
          <div className="card empty-card">
            <MapPin size={22} />
            <p className="muted small">{t('geofence.empty')}</p>
          </div>
        ) : (
          <ul className="card-list">
            {fences.map((fence) => {
              const bus = findBusByNumber(buses, fence.busNo);
              const live = bus && isBusAvailable(bus, now);
              const dist = live ? distanceKm({ lat: bus.lat, lon: bus.lon }, fence) : null;
              const inside = dist !== null && dist <= fence.radius / 1000;
              return (
                <li key={fence.id} className="card fence-card">
                  <div className="fence-head">
                    <div>
                      <strong>{fence.label || t('geofence.defaultLabel')}</strong>
                      <p className="small muted">
                        Bus {fence.busNo} · {t('geofence.radius')} {formatRadius(fence.radius)}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={fence.enabled}
                      aria-label={fence.enabled ? t('geofence.alertOn') : t('geofence.alertOff')}
                      className={`switch ${fence.enabled ? 'on' : ''}`}
                      onClick={() => updateGeofence(fence.id, { enabled: !fence.enabled })}
                    >
                      <span />
                    </button>
                  </div>
                  <p className={`small fence-status ${inside ? 'inside' : ''}`}>
                    {live && dist !== null
                      ? t('geofence.busDistance', {
                          bus: fence.busNo,
                          dist: formatDistance(dist),
                          state: inside ? t('geofence.inside') : t('geofence.outside'),
                        })
                      : connection === 'live'
                        ? t('geofence.noBusData', { bus: fence.busNo })
                        : t('conn.cachedNote')}
                  </p>
                  {fence.enabled && inside && (
                    <p className="small amber-text">{t('geofence.arming', { bus: fence.busNo })}</p>
                  )}
                  <div className="fence-actions">
                    <span className={`badge ${fence.enabled ? 'green' : 'slate'}`}>
                      {fence.enabled ? t('geofence.alertOn') : t('geofence.alertOff')}
                    </span>
                    <span className="spacer" />
                    <button type="button" className="btn ghost sm" onClick={() => startEdit(fence)}>
                      <Pencil size={14} /> {t('common.edit')}
                    </button>
                    <button type="button" className="btn danger-ghost sm" onClick={() => handleDelete(fence)}>
                      <Trash2 size={14} /> {t('common.delete')}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
