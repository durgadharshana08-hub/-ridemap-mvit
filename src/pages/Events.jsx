import React, { useState } from 'react';
import { CalendarDays, Search, X } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';

// Official event transportation is not published by the current MVIT data source.
// This page intentionally shows an honest empty state instead of invented schedules.
const OFFICIAL_EVENTS = [];

export default function Events() {
  const { t } = useApp();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const results = q ? OFFICIAL_EVENTS.filter((ev) => JSON.stringify(ev).toLowerCase().includes(q)) : OFFICIAL_EVENTS;

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('events.title')}</h1>
        <p className="muted">{t('events.subtitle')}</p>
      </header>

      <div className="search-box">
        <Search size={17} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('events.searchPlaceholder')}
          aria-label={t('events.searchPlaceholder')}
        />
        {query && (
          <button type="button" className="input-clear" aria-label={t('common.close')} onClick={() => setQuery('')}>
            <X size={16} />
          </button>
        )}
      </div>

      {results.length === 0 ? (
        <div className="card empty-card large">
          <span className="empty-icon">
            <CalendarDays size={26} />
          </span>
          <strong>{q ? t('events.noMatch') : t('events.emptyTitle')}</strong>
        </div>
      ) : (
        <div className="card-list">
          {results.map((ev) => (
            <article key={ev.id} className="card event-card">
              <div className="event-head">
                <strong>{ev.name}</strong>
                <span className="badge blue">{ev.status}</span>
              </div>
              <dl className="info-list">
                <div><dt>{t('rem.date')}</dt><dd>{ev.date}</dd></div>
                <div><dt>{t('rem.time')}</dt><dd>{ev.departure}</dd></div>
                <div><dt>{t('alt.boarding')}</dt><dd>{ev.boarding}</dd></div>
                <div><dt>{t('track.route')}</dt><dd>{ev.destination}</dd></div>
                <div><dt>{t('type.bus')}</dt><dd>{ev.busNo}</dd></div>
                <div><dt>{t('track.capacity')}</dt><dd>{ev.seats}</dd></div>
              </dl>
              {ev.note && <p className="small muted">{ev.note}</p>}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
