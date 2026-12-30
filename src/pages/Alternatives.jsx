import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shuffle, Info, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useLive } from '../lib/live.jsx';
import BusCard, { AvailBadge } from '../components/BusCard.jsx';
import {
  allStopNames,
  busMatchesLocation,
  findBusByNumber,
  isBusAvailable,
  matchingStop,
  prettyName,
  routeLabel,
} from '../lib/format.js';

export default function Alternatives() {
  const { t, state, updateProfile, pushToast } = useApp();
  const { buses, connection } = useLive();
  const navigate = useNavigate();
  const now = Date.now();

  const allottedNo = state.profile.allottedBus;
  const boarding = state.profile.boardingLocation || '';
  const allotted = findBusByNumber(buses, allottedNo);
  const allottedAvailable = isBusAvailable(allotted, now);
  const stopOptions = useMemo(() => allStopNames(buses), [buses]);

  const covering = useMemo(
    () => (boarding ? buses.filter((b) => busMatchesLocation(b, boarding)) : []),
    [buses, boarding]
  );
  const alternatives = useMemo(
    () =>
      covering
        .filter((b) => b.busNo !== allottedNo && isBusAvailable(b, now))
        .sort((a, b) => String(a.busNo).localeCompare(String(b.busNo), undefined, { numeric: true })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [covering, allottedNo]
  );
  const coveringOff = covering.filter((b) => b.busNo !== allottedNo && !isBusAvailable(b, now)).length;

  function changeBoarding(value) {
    updateProfile({ boardingLocation: value });
    pushToast(`${t('alt.boarding')}: ${value}`, 'info');
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('alt.title')}</h1>
        <p className="muted">{t('alt.subtitle')}</p>
      </header>

      <section className="card">
        <div className="allotted-head">
          <div className="allotted-left">
            <div className="allotted-busno">{allottedNo}</div>
            <div className="allotted-text">
              <p className="tiny-label">{t('alt.allotted')}</p>
              <strong>{allotted ? routeLabel(allotted) : t('track.busNotFound')}</strong>
              <div className="allotted-badges">
                {allotted && <AvailBadge available={allottedAvailable} />}
              </div>
            </div>
          </div>
          {allotted && (
            <button type="button" className="btn secondary sm" onClick={() => navigate(`/bus/${allotted.busNo}`)}>
              {t('common.viewBus')}
            </button>
          )}
        </div>

        <div className="field" style={{ marginTop: 12 }}>
          <label htmlFor="alt-boarding">{t('alt.boarding')}</label>
          <select
            id="alt-boarding"
            className="input"
            value={stopOptions.includes(boarding) ? boarding : boarding ? '__current' : ''}
            onChange={(e) => {
              if (e.target.value && e.target.value !== '__current') changeBoarding(e.target.value);
            }}
          >
            {!boarding && <option value="">{t('routes.selectStop')}</option>}
            {boarding && !stopOptions.includes(boarding) && <option value="__current">{boarding}</option>}
            {stopOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <p className="tiny muted">{t('routes.myRouteHint')}</p>
        </div>
      </section>

      {connection !== 'live' && <div className="banner amber">{t('conn.cachedNote')}</div>}

      {allotted && allottedAvailable && (
        <div className="banner blue">
          <CheckCircle2 size={17} />
          <p>{t('alt.availableNow')}</p>
        </div>
      )}
      {allotted && !allottedAvailable && (
        <div className="banner red">
          <AlertTriangle size={17} />
          <p>{t('alt.unavailableNow', { bus: allottedNo, place: boarding || t('home.notSet') })}</p>
        </div>
      )}

      {!boarding ? (
        <div className="card empty-card">
          <p className="muted">{t('routes.noMineNoPlace')}</p>
          <button type="button" className="btn primary sm" onClick={() => navigate('/profile')}>
            {t('profile.edit')}
          </button>
        </div>
      ) : (
        <section>
          <div className="section-head">
            <h2>{t('alt.alternatives', { place: boarding })}</h2>
          </div>

          {alternatives.length === 0 ? (
            <div className="card empty-card">
              <Shuffle size={22} />
              <strong>{t('alt.noneTitle')}</strong>
              <p className="muted small">{t('alt.noneBody', { place: boarding })}</p>
              {coveringOff > 0 && <p className="small amber-text">{t('alt.coveredButOff', { n: coveringOff })}</p>}
              {covering.length === 0 && <p className="small muted">{t('alt.noBusesForStop')}</p>}
            </div>
          ) : (
            <div className="card-list">
              {alternatives.map((bus) => {
                const stop = matchingStop(bus, boarding);
                return (
                  <BusCard
                    key={bus.id}
                    bus={bus}
                    now={now}
                    highlightLocation={boarding}
                    extra={
                      <>
                        {stop && (
                          <p className="small teal-text cover-note">
                            <CheckCircle2 size={14} /> {t('alt.stopsInclude', { place: boarding, stop: prettyName(stop.name) })}
                          </p>
                        )}
                        <p className="small muted">{t('routes.etaNA')}</p>
                        <div className="btn-row compact">
                          <button type="button" className="btn primary sm" onClick={() => navigate(`/map?bus=${bus.busNo}`)}>
                            {t('common.track')}
                          </button>
                          <button type="button" className="btn secondary sm" onClick={() => navigate(`/bus/${bus.busNo}`)}>
                            {t('common.viewBus')}
                          </button>
                        </div>
                      </>
                    }
                  />
                );
              })}
            </div>
          )}
          {alternatives.length > 0 && coveringOff > 0 && (
            <p className="small muted center-note">{t('alt.coveredButOff', { n: coveringOff })}</p>
          )}
        </section>
      )}

      <div className="banner grey">
        <Info size={16} />
        <p className="small">{t('alt.advice')}</p>
      </div>
    </div>
  );
}
