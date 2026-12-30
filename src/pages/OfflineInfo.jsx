import React, { useMemo, useState } from 'react';
import { Database, Search, X, ChevronDown, ChevronUp, Info } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useLive } from '../lib/live.jsx';
import { routeLabel, formatDateTime, prettyName } from '../lib/format.js';
import { normName } from '../lib/geo.js';

// Offline page: only static route details from the cache. Coordinates are never cached or shown here.
export default function OfflineInfo() {
  const { t, lang } = useApp();
  const { cache, connection, snapshotAt } = useLive();
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(() => new Set());

  const cachedBuses = cache?.buses || [];

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const nq = normName(q);
    return [...cachedBuses]
      .filter((b) => {
        if (!q) return true;
        if (String(b.busNo).toLowerCase().includes(q)) return true;
        if (normName(b.boarding).includes(nq)) return true;
        return (b.stops || []).some((s) => normName(s.name).includes(nq));
      })
      .sort((a, b) => String(a.busNo).localeCompare(String(b.busNo), undefined, { numeric: true }));
  }, [cachedBuses, query]);

  function toggle(busNo) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(busNo)) next.delete(busNo);
      else next.add(busNo);
      return next;
    });
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('offline.title')}</h1>
        <p className="muted">{t('offline.subtitle')}</p>
      </header>

      <div className="banner blue">
        <Info size={17} />
        <div>
          <p className="small">{t('offline.banner')}</p>
          <p className="tiny">{t('offline.ignoreCoords')}</p>
        </div>
      </div>

      <section className="card">
        <dl className="info-list">
          <div>
            <dt>{t('offline.lastUpdate')}</dt>
            <dd>{cache?.lastUpdatedAt ? formatDateTime(cache.lastUpdatedAt, lang) : '—'}</dd>
          </div>
          <div>
            <dt>{t('settings.connection')}</dt>
            <dd>
              {t(`conn.${connection}`)}
              {connection === 'live' && snapshotAt ? ` · ${formatDateTime(snapshotAt, lang)}` : ''}
            </dd>
          </div>
          <div>
            <dt>{t('offline.stops')}</dt>
            <dd>{cachedBuses.length} cached buses</dd>
          </div>
        </dl>
      </section>

      {cachedBuses.length === 0 ? (
        <div className="card empty-card large">
          <span className="empty-icon">
            <Database size={26} />
          </span>
          <p className="muted small">{t('offline.none')}</p>
        </div>
      ) : (
        <>
          <div className="search-box">
            <Search size={17} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('offline.search')}
              aria-label={t('offline.search')}
            />
            {query && (
              <button type="button" className="input-clear" aria-label={t('common.close')} onClick={() => setQuery('')}>
                <X size={16} />
              </button>
            )}
          </div>

          {list.length === 0 ? (
            <div className="card empty-card">
              <p className="muted small">{t('offline.empty')}</p>
            </div>
          ) : (
            <ul className="card-list">
              {list.map((bus) => {
                const open = expanded.has(bus.busNo);
                return (
                  <li key={bus.id || bus.busNo} className="card cached-card">
                    <div className="bus-card-head">
                      <div className="bus-thumb">
                        <span className="bus-thumb-no">{bus.busNo}</span>
                      </div>
                      <div className="bus-card-main">
                        <div className="bus-card-title">
                          <span>{t('type.bus')} {bus.busNo}</span>
                          <span className="badge amber">{t('status.cached')}</span>
                        </div>
                        <div className="bus-card-sub">
                          {routeLabel(bus)} · {t('routes.stopsCount', { n: bus.stops?.length || 0 })}
                          {Number.isFinite(bus.seatCount) ? ` · ${t('track.capacityValue', { n: bus.seatCount })}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={open ? t('routes.hideStops') : t('routes.showStops')}
                        onClick={() => toggle(bus.busNo)}
                      >
                        {open ? <ChevronUp size={19} /> : <ChevronDown size={19} />}
                      </button>
                    </div>
                    {open && (
                      <div className="bus-expand">
                        {(bus.stops || []).length === 0 ? (
                          <p className="small muted">{t('track.noStops')}</p>
                        ) : (
                          <ol className="timeline compact">
                            {bus.stops.map((s, i) => (
                              <li key={`${s.name}-${i}`}>
                                <span className="tl-dot">{i + 1}</span>
                                <span className="tl-name">{prettyName(s.name)}</span>
                              </li>
                            ))}
                          </ol>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
