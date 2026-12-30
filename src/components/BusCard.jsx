import React, { useState } from 'react';
import { Bus, Star, MapPin } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useLive } from '../lib/live.jsx';
import { isBusAvailable, isMoving, routeLabel, routeParts, prettyName, formatDistance, timeAgo } from '../lib/format.js';
import { normName } from '../lib/geo.js';

export function AvailBadge({ available }) {
  const { t } = useApp();
  return (
    <span className={`badge ${available ? 'green' : 'red'}`}>
      <span className="dot" />
      {available ? t('status.available') : t('status.unavailable')}
    </span>
  );
}

export function MoveBadge({ bus, available }) {
  const { t } = useApp();
  if (!available) return null;
  const moving = isMoving(bus);
  return (
    <span className={`badge ${moving ? 'blue' : 'slate'}`}>
      {moving ? t('status.moving') : t('status.stopped')}
    </span>
  );
}

export function BusThumb({ bus }) {
  const [failed, setFailed] = useState(false);
  const showImg = bus?.busImage && !failed;
  return (
    <div className="bus-thumb" aria-hidden="true">
      {showImg ? (
        <img src={bus.busImage} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <Bus size={20} />
      )}
      <span className="bus-thumb-no">{bus?.busNo}</span>
    </div>
  );
}

/**
 * Route stops timeline. Highlights passed / nearest / next stops only when the source provides stop coordinates.
 */
export function RouteTimeline({ bus, highlightLocation = '', nearestIdx = null, compact = false }) {
  const { t } = useApp();
  const stops = bus?.stops || [];
  if (stops.length === 0) return <p className="muted small">{t('track.noStops')}</p>;
  const q = normName(highlightLocation);
  const hasIdx = nearestIdx !== null && nearestIdx !== undefined;
  return (
    <ol className={`timeline ${compact ? 'compact' : ''}`}>
      {stops.map((stop, i) => {
        const passed = hasIdx && i < nearestIdx;
        const nearest = hasIdx && i === nearestIdx;
        const next = hasIdx && i === nearestIdx + 1;
        const matches = q && normName(stop.name).includes(q);
        return (
          <li
            key={`${stop.name}-${i}`}
            className={[
              passed ? 'passed' : '',
              nearest ? 'nearest' : '',
              next ? 'next' : '',
              matches ? 'matched' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <span className="tl-dot">{i + 1}</span>
            <span className="tl-name">{prettyName(stop.name)}</span>
            {nearest && <span className="tl-tag blue">{t('track.nearestStop')}</span>}
            {next && <span className="tl-tag teal">{t('track.nextStop')}</span>}
            {matches && !nearest && !next && <span className="tl-tag amber"><MapPin size={11} /> {t('alt.youAreHere')}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Compact, expandable bus card used in lists.
 */
export default function BusCard({
  bus,
  highlightLocation = '',
  extra = null,
  showExpand = true,
  expanded = false,
  onToggleExpand = null,
  distance = null,
  now = Date.now(),
}) {
  const { t, state, toggleFavourite, pushToast, lang } = useApp();
  const { connection } = useLive();
  const available = isBusAvailable(bus, now);
  const isAllotted = state.profile.allottedBus === bus.busNo;
  const isFav = state.favourites.includes(bus.busNo);
  const { from, to } = routeParts(bus);
  const reportMs = bus.systemTime ? bus.systemTime * 1000 : null;

  function handleFav(e) {
    e.stopPropagation();
    const added = toggleFavourite(bus.busNo);
    pushToast(added ? t('fav.added') : t('fav.removed'), 'info');
  }

  return (
    <article className={`bus-card ${isAllotted ? 'allotted' : ''}`}>
      <div className="bus-card-head">
        <BusThumb bus={bus} />
        <div className="bus-card-main">
          <div className="bus-card-title">
            <span>{t('type.bus')} {bus.busNo}</span>
            {isAllotted && <span className="badge blue">{t('routes.allottedBadge')}</span>}
          </div>
          <div className="bus-card-sub">
            {from} → {to} · {t('routes.stopsCount', { n: bus.stops?.length || 0 })}
          </div>
        </div>
        <button
          type="button"
          className={`icon-btn star ${isFav ? 'active' : ''}`}
          aria-label={isFav ? t('track.favRemove') : t('track.favAdd')}
          onClick={handleFav}
        >
          <Star size={20} fill={isFav ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="bus-badges">
        <AvailBadge available={available} />
        <MoveBadge bus={bus} available={available} />
        {distance !== null && distance !== undefined && (
          <span className="badge teal">{formatDistance(distance)}</span>
        )}
      </div>

      <div className="bus-meta">
        {available ? (
          <span>{t('status.lastUpdated')}: {timeAgo(reportMs, lang, now)}</span>
        ) : (
          <span>{t('status.notReporting')}{reportMs ? ` · ${timeAgo(reportMs, lang, now)}` : ''}</span>
        )}
        <span>·</span>
        <span>{t('routes.etaNA')}</span>
        {connection !== 'live' && (
          <>
            <span>·</span>
            <span className="amber-text">{t('status.cached')}</span>
          </>
        )}
      </div>

      {extra}

      {expanded && (
        <div className="bus-expand">
          <RouteTimeline bus={bus} highlightLocation={highlightLocation} />
        </div>
      )}

      <div className="bus-card-actions">
        <button type="button" className="btn secondary sm" onClick={() => onToggleExpand && onToggleExpand(bus.busNo)}>
          {expanded ? t('routes.hideStops') : t('common.viewRoute')}
        </button>
      </div>
    </article>
  );
}
