import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  X,
  LocateFixed,
  Crosshair,
  ZoomIn,
  ZoomOut,
  ChevronUp,
  ChevronDown,
  MapPin,
  Navigation,
  Bus as BusIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useLive } from '../lib/live.jsx';
import MapView from '../components/MapView.jsx';
import { AvailBadge, MoveBadge } from '../components/BusCard.jsx';
import { searchPlaces } from '../lib/places.js';
import {
  findBusByNumber,
  isBusAvailable,
  routeLabel,
  formatDistance,
  formatDateTime,
  timeAgo,
  routeParts,
} from '../lib/format.js';
import { normName, distanceKm } from '../lib/geo.js';

export default function LiveMap() {
  const { t, state, location, enableLocation, setManualLocation, pushToast, lang } = useApp();
  const { buses, connection, snapshotAt } = useLive();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const mapApiRef = useRef(null);
  const pendingRecenterRef = useRef(false);

  const allottedNo = state.profile.allottedBus;
  const [selectedNo, setSelectedNo] = useState(allottedNo);
  const [follow, setFollow] = useState(true);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [manualMode, setManualMode] = useState(params.get('manual') === '1');
  const [focus, setFocus] = useState(null);
  const [query, setQuery] = useState('');
  const [placeResults, setPlaceResults] = useState([]);
  const [placeError, setPlaceError] = useState('');
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [foundPlace, setFoundPlace] = useState(null);
  const focusKeyRef = useRef(0);
  const now = Date.now();

  const nextFocus = (lat, lon, zoom, prefix = 'lm') => {
    focusKeyRef.current += 1;
    setFocus({ lat, lon, zoom, key: `${prefix}-${focusKeyRef.current}` });
  };

  const liveBuses = useMemo(
    () =>
      buses
        .filter((b) => isBusAvailable(b, now) && Number.isFinite(b.lat) && Number.isFinite(b.lon))
        .map((b) => ({ id: b.id, busNo: b.busNo, lat: b.lat, lon: b.lon })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [buses, snapshotAt]
  );

  const selectedBus = findBusByNumber(buses, selectedNo);
  const allottedBus = findBusByNumber(buses, allottedNo);
  const allottedAvailable = isBusAvailable(allottedBus, now);
  const selectedAvailable = isBusAvailable(selectedBus, now);

  // Initial view: allotted bus if live, else student position.
  const initialDoneRef = useRef(false);
  useEffect(() => {
    if (initialDoneRef.current) return;
    if (allottedAvailable) {
      initialDoneRef.current = true;
      nextFocus(allottedBus.lat, allottedBus.lon, 14, 'init');
    } else if (location.coords) {
      initialDoneRef.current = true;
      nextFocus(location.coords.lat, location.coords.lon, 13, 'init');
    }
  }, [allottedAvailable, allottedBus, location.coords]);

  // Follow My Bus: keep the map centred on the allotted bus while it moves.
  useEffect(() => {
    if (!follow) return;
    if (!allottedAvailable) return;
    nextFocus(allottedBus.lat, allottedBus.lon, 15, 'follow');
  }, [follow, allottedAvailable, allottedBus?.lat, allottedBus?.lon]); // eslint-disable-line react-hooks/exhaustive-deps

  // Recenter after location permission is granted.
  useEffect(() => {
    if (pendingRecenterRef.current && location.coords) {
      pendingRecenterRef.current = false;
      setFollow(false);
      nextFocus(location.coords.lat, location.coords.lon, 15, 'me');
    }
  }, [location.coords]);

  // Place search (OpenStreetMap Nominatim) with debounce.
  useEffect(() => {
    const q = query.trim();
    setFoundPlace(null);
    if (q.length < 3) {
      setPlaceResults([]);
      setPlaceError('');
      setSearchingPlaces(false);
      return undefined;
    }
    const controller = new AbortController();
    setSearchingPlaces(true);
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
        if (!controller.signal.aborted) setSearchingPlaces(false);
      }
    }, 600);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, t]);

  const busResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const nq = normName(q);
    return buses
      .filter((b) => {
        if (String(b.busNo).toLowerCase().includes(q)) return true;
        if (routeLabel(b).toLowerCase().includes(q)) return true;
        if ((b.stops || []).some((s) => normName(s.name).includes(nq))) return true;
        return false;
      })
      .sort((a, b) => String(a.busNo).localeCompare(String(b.busNo), undefined, { numeric: true }))
      .slice(0, 8);
  }, [buses, query]);

  function selectBus(bus, { fromSearch = false } = {}) {
    setSelectedNo(bus.busNo);
    setFollow(false);
    if (fromSearch) {
      setQuery('');
      setPlaceResults([]);
    }
    if (isBusAvailable(bus, now)) {
      setSheetExpanded(true);
      nextFocus(bus.lat, bus.lon, 15, 'select');
    } else {
      pushToast(`${t('type.bus')} ${bus.busNo}: ${t('map.noPosition')}`, 'info');
    }
  }

  function handleMarkerClick(liveBus) {
    const bus = findBusByNumber(buses, liveBus.busNo);
    if (bus) selectBus(bus);
  }

  function handleMapClick(latlng) {
    if (!manualMode) return;
    applyManualLocation({
      lat: latlng.lat,
      lon: latlng.lng,
      label: `${latlng.lat.toFixed(4)}, ${latlng.lng.toFixed(4)}`,
    });
    setManualMode(false);
    setParams({}, { replace: true });
  }

  function applyManualLocation(loc) {
    setManualLocation({ lat: loc.lat, lon: loc.lon, label: loc.label });
    if (!state.prefs.locationEnabled) enableLocation();
    setFoundPlace(null);
    nextFocus(loc.lat, loc.lon, 15, 'manual');
    pushToast(t('map.manualSet', { label: loc.label || `${loc.lat.toFixed(3)}, ${loc.lon.toFixed(3)}` }), 'success');
  }

  function toggleFollow() {
    if (follow) {
      setFollow(false);
      return;
    }
    setSelectedNo(allottedNo);
    if (allottedAvailable) {
      setFollow(true);
      pushToast(t('map.followOn'), 'info');
    } else {
      pushToast(t('map.myBusUnavailable'), 'warning');
    }
  }

  function locateMe() {
    if (location.coords) {
      setFollow(false);
      nextFocus(location.coords.lat, location.coords.lon, 15, 'me');
      return;
    }
    if (location.source === 'manual') return;
    if (location.status === 'denied') {
      pushToast(t('map.locationDenied'), 'warning');
      setManualMode(true);
      return;
    }
    pendingRecenterRef.current = true;
    enableLocation();
  }

  function toggleManualMode() {
    setManualMode((v) => !v);
    if (!manualMode) setParams({ manual: '1' }, { replace: true });
    else setParams({}, { replace: true });
  }

  const nearby = useMemo(() => {
    const live = buses.filter((b) => isBusAvailable(b, now) && Number.isFinite(b.lat) && Number.isFinite(b.lon));
    if (location.coords) {
      return live
        .map((b) => ({ bus: b, d: distanceKm(location.coords, { lat: b.lat, lon: b.lon }) }))
        .filter((x) => x.d !== null)
        .sort((a, b) => a.d - b.d);
    }
    return live
      .map((b) => ({ bus: b, d: null }))
      .sort((a, b) => String(a.bus.busNo).localeCompare(String(b.bus.busNo), undefined, { numeric: true }));
  }, [buses, location.coords, now]);

  // Deep link from other pages: /map?bus=20 selects that bus.
  const handledParamRef = useRef(false);
  useEffect(() => {
    if (handledParamRef.current) return;
    const wanted = params.get('bus');
    if (!wanted || buses.length === 0) return;
    handledParamRef.current = true;
    const bus = findBusByNumber(buses, wanted);
    if (bus) {
      setSelectedNo(bus.busNo);
      setFollow(false);
      if (isBusAvailable(bus, Date.now())) {
        setSheetExpanded(true);
        nextFocus(bus.lat, bus.lon, 15, 'deeplink');
      }
    }
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buses, params]);

  const selectedDist = selectedAvailable && location.coords
    ? distanceKm(location.coords, { lat: selectedBus.lat, lon: selectedBus.lon })
    : null;

  return (
    <div className="live-map-page">
      <div className="lm-map">
        <MapView
          buses={liveBuses}
          selectedBusNo={selectedNo}
          allottedBusNo={allottedNo}
          userPos={location.coords}
          focus={focus}
          onMapClick={handleMapClick}
          onMarkerClick={handleMarkerClick}
          apiRef={mapApiRef}
          height="100%"
        />
      </div>

      <div className="lm-search">
        <div className={`search-box ${manualMode ? 'dim' : ''}`}>
          <Search size={17} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('map.searchPlaceholder')}
            aria-label={t('map.searchPlaceholder')}
          />
          {query && (
            <button type="button" className="input-clear" aria-label={t('common.close')} onClick={() => setQuery('')}>
              <X size={16} />
            </button>
          )}
        </div>

        {query.trim().length > 0 && (
          <div className="search-dropdown">
            {busResults.length > 0 && (
              <>
                <p className="dropdown-label">{t('type.bus')}</p>
                {busResults.map((bus) => {
                  const av = isBusAvailable(bus, now);
                  return (
                    <button key={bus.id} type="button" className="dropdown-item" onClick={() => selectBus(bus, { fromSearch: true })}>
                      <span className="dropdown-busno">{bus.busNo}</span>
                      <span className="dropdown-main">
                        <span>{routeLabel(bus)}</span>
                        <span className="small muted">{av ? t('status.available') : t('status.unavailable')}</span>
                      </span>
                      <span className={`dot-status ${av ? 'green' : 'red'}`} />
                    </button>
                  );
                })}
              </>
            )}
            {!busResults.length && query.trim().length >= 3 && (
              <p className="dropdown-note">{searchingPlaces ? t('common.loading') : t('map.noResults')}</p>
            )}
            {query.trim().length >= 3 && (
              <>
                <p className="dropdown-label">{t('map.placeResults')}{searchingPlaces ? '…' : ''}</p>
                {placeResults.map((p, i) => (
                  <button
                    key={`${p.lat}-${p.lon}-${i}`}
                    type="button"
                    className="dropdown-item place"
                    onClick={() => setFoundPlace(p)}
                  >
                    <MapPin size={16} />
                    <span className="dropdown-main">
                      <span>{p.label}</span>
                    </span>
                  </button>
                ))}
                {placeError && placeResults.length === 0 && !searchingPlaces && (
                  <p className="dropdown-note">{placeError}</p>
                )}
              </>
            )}
          </div>
        )}

        {foundPlace && (
          <div className="place-card">
            <div className="place-card-text">
              <MapPin size={16} />
              <span>{foundPlace.label}</span>
            </div>
            <div className="btn-row">
              <button
                type="button"
                className="btn primary sm"
                onClick={() => {
                  nextFocus(foundPlace.lat, foundPlace.lon, 15, 'place');
                  setQuery('');
                  setPlaceResults([]);
                }}
              >
                {t('common.search')}
              </button>
              <button type="button" className="btn secondary sm" onClick={() => applyManualLocation(foundPlace)}>
                {t('map.setAsLocation')}
              </button>
            </div>
          </div>
        )}

        {manualMode && (
          <div className="manual-banner">
            <Crosshair size={15} /> {t('map.manualMode')}
            <button type="button" className="link-btn" onClick={toggleManualMode}>
              {t('common.cancel')}
            </button>
          </div>
        )}
        <div className="lm-status-line">
          <span className={`conn-dot ${connection}`} />
          <span>
            {t(`conn.${connection}`)}
            {snapshotAt ? ` · ${formatDateTime(snapshotAt, lang)}` : ''}
          </span>
        </div>
      </div>

      <div className="lm-controls">
        <button
          type="button"
          className={`map-ctl ${follow ? 'active' : ''}`}
          onClick={toggleFollow}
          aria-label={follow ? t('map.following') : t('map.follow')}
          title={follow ? t('map.following') : t('map.follow')}
        >
          <Navigation size={19} />
        </button>
        <button type="button" className="map-ctl" onClick={locateMe} aria-label={t('map.locate')} title={t('map.locate')}>
          <LocateFixed size={19} />
        </button>
        <button
          type="button"
          className={`map-ctl ${manualMode ? 'active' : ''}`}
          onClick={toggleManualMode}
          aria-label={t('map.setManual')}
          title={t('map.setManual')}
        >
          <Crosshair size={19} />
        </button>
        <button
          type="button"
          className="map-ctl"
          onClick={() => mapApiRef.current && mapApiRef.current.zoomIn()}
          aria-label={t('map.zoomIn')}
        >
          <ZoomIn size={19} />
        </button>
        <button
          type="button"
          className="map-ctl"
          onClick={() => mapApiRef.current && mapApiRef.current.zoomOut()}
          aria-label={t('map.zoomOut')}
        >
          <ZoomOut size={19} />
        </button>
      </div>

      <section className={`lm-sheet ${sheetExpanded ? 'expanded' : ''}`}>
        <button
          type="button"
          className="sheet-handle"
          onClick={() => setSheetExpanded((v) => !v)}
          aria-label={sheetExpanded ? t('common.close') : t('map.nearby')}
        >
          <span className="sheet-grip" />
          <span className="sheet-handle-row">
            <span>{sheetExpanded ? t('common.close') : `${t('map.nearby')} (${nearby.length})`}</span>
            {sheetExpanded ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
          </span>
        </button>

        <div className="sheet-body">
          {selectedBus ? (
            <div className="selected-box">
              <div className="selected-head">
                <div className="allotted-left">
                  <div className="allotted-busno small">{selectedBus.busNo}</div>
                  <div className="allotted-text">
                    <strong>{routeLabel(selectedBus)}</strong>
                    <div className="allotted-badges">
                      <AvailBadge available={selectedAvailable} />
                      <MoveBadge bus={selectedBus} available={selectedAvailable} />
                      {selectedDist !== null && <span className="badge teal">{formatDistance(selectedDist)}</span>}
                    </div>
                  </div>
                </div>
                <button type="button" className="btn primary sm" onClick={() => navigate(`/bus/${selectedBus.busNo}`)}>
                  {t('common.track')}
                </button>
              </div>
              <p className="small muted selected-meta">
                {selectedAvailable
                  ? `${t('status.lastUpdated')}: ${formatDateTime(selectedBus.systemTime * 1000, lang)} (${timeAgo(selectedBus.systemTime * 1000, lang, now)})`
                  : t('map.noPosition')}
                {' · '}
                {t('map.eta')}: {t('status.notAvailable')}
              </p>
            </div>
          ) : (
            <p className="muted small">{t('map.noPosition')}</p>
          )}

          {sheetExpanded && (
            <>
              <div className="nearby-head">
                <h3>{t('map.nearby')}</h3>
                {!location.coords && (
                  <button type="button" className="link-btn" onClick={locateMe}>
                    {t('common.enable')}
                  </button>
                )}
              </div>
              {!location.coords && <p className="small muted">{t('home.nearbyNoLocation')}</p>}
              {nearby.length === 0 ? (
                <p className="small muted">{t('map.nearbyEmpty')}</p>
              ) : (
                <ul className="nearby-list compact">
                  {nearby.map(({ bus, d }) => (
                    <li key={bus.id}>
                      <button
                        type="button"
                        className={`nearby-item ${bus.busNo === selectedNo ? 'selected' : ''}`}
                        onClick={() => selectBus(bus)}
                      >
                        <span className="nearby-busno">
                          <BusIcon size={14} /> {bus.busNo}
                        </span>
                        <span className="nearby-main">
                          <span className="nearby-title">
                            {routeParts(bus).from} → {routeParts(bus).to}
                            {d !== null && <span className="badge teal">{formatDistance(d)}</span>}
                          </span>
                          <span className="nearby-sub">
                            {t('status.available')} · {Number(bus.speed) > 0 ? t('status.moving') : t('status.stopped')}
                            {bus.busNo === allottedNo ? ` · ${t('routes.allottedBadge')}` : ''}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="tiny muted lm-eta-note">
                {t('map.eta')}: {t('map.etaNotAvailable')}
              </p>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
