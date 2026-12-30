import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Search, X, Info, ChevronRight } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useLive } from '../lib/live.jsx';
import { isBusAvailable, routeLabel, formatDateTime, timeAgo } from '../lib/format.js';
import { normName } from '../lib/geo.js';

// The MVIT feed has no passenger-count data. Occupancy is therefore shown as unavailable,
// never as invented live values. Capacity (seatCount) is real data from the bus record.
export default function Occupancy() {
  const { t, lang } = useApp();
  const { buses, connection } = useLive();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const now = Date.now();

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const nq = normName(q);
    return [...buses]
      .filter((b) => {
        if (!q) return true;
        if (String(b.busNo).toLowerCase().includes(q)) return true;
        if (normName(b.boarding).includes(nq)) return true;
        return (b.stops || []).some((s) => normName(s.name).includes(nq));
      })
      .sort((a, b) => String(a.busNo).localeCompare(String(b.busNo), undefined, { numeric: true }));
  }, [buses, query]);

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('occupancy.title')}</h1>
        <p className="muted">{t('occupancy.subtitle')}</p>
      </header>

      <div className="banner amber">
        <Info size={18} />
        <div>
          <strong>{t('occupancy.bannerTitle')}</strong>
          <p className="small">{t('occupancy.bannerBody')}</p>
          <p className="tiny">{t('occupancy.indicatorNote')}</p>
        </div>
      </div>

      <div className="search-box">
        <Search size={17} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('occupancy.searchPlaceholder')}
          aria-label={t('occupancy.searchPlaceholder')}
        />
        {query && (
          <button type="button" className="input-clear" aria-label={t('common.close')} onClick={() => setQuery('')}>
            <X size={16} />
          </button>
        )}
      </div>

      {connection !== 'live' && <div className="banner amber">{t('conn.cachedNote')}</div>}

      {list.length === 0 ? (
        <div className="card empty-card">
          <p className="muted">{t('occupancy.empty')}</p>
        </div>
      ) : (
        <div className="card-list">
          {list.map((bus) => {
            const fresh = isBusAvailable(bus, now);
            const reportMs = bus.systemTime ? bus.systemTime * 1000 : null;
            return (
              <article key={bus.id} className="card occ-card">
                <div className="occ-head">
                  <div className="occ-title">
                    <span className="occ-busno">{bus.busNo}</span>
                    <div>
                      <strong>{t('type.bus')} {bus.busNo}</strong>
                      <p className="small muted">{routeLabel(bus)}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => navigate(`/bus/${bus.busNo}`)}
                    aria-label={`${t('common.track')} ${bus.busNo}`}
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>

                <div className="occ-meter unavailable">
                  <div className="occ-meter-label">
                    <Users size={15} /> {t('occupancy.unavailable')}
                  </div>
                  <div className="occ-bar">
                    <span className="occ-bar-empty" />
                  </div>
                </div>

                <dl className="occ-grid">
                  <div>
                    <dt>{t('occupancy.passengers')}</dt>
                    <dd>{t('status.notAvailable')}</dd>
                  </div>
                  <div>
                    <dt>{t('occupancy.capacity')}</dt>
                    <dd>{Number.isFinite(bus.seatCount) ? `${bus.seatCount}` : t('status.notAvailable')}</dd>
                  </div>
                  <div>
                    <dt>{t('occupancy.seatsFree')}</dt>
                    <dd>{t('status.notAvailable')}</dd>
                  </div>
                  <div>
                    <dt>{t('occupancy.updated')}</dt>
                    <dd>
                      {fresh && reportMs
                        ? `${formatDateTime(reportMs, lang)}`
                        : reportMs
                          ? t('status.notReporting')
                          : t('status.notAvailable')}
                      {fresh && reportMs ? <span className="tiny muted"> · {timeAgo(reportMs, lang, now)}</span> : null}
                    </dd>
                  </div>
                </dl>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
