import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Star } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useLive } from '../lib/live.jsx';
import BusCard from '../components/BusCard.jsx';
import { sortBuses } from '../lib/format.js';

export default function Favourites() {
  const { t, state } = useApp();
  const { buses, connection } = useLive();
  const navigate = useNavigate();
  const now = Date.now();

  const favourites = useMemo(() => {
    const sorted = sortBuses(buses);
    return state.favourites.map((no) => sorted.find((b) => b.busNo === no)).filter(Boolean);
  }, [buses, state.favourites]);

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('fav.title')}</h1>
        <p className="muted">{t('fav.subtitle')}</p>
      </header>

      {connection !== 'live' && <div className="banner amber">{t('conn.cachedNote')}</div>}

      {favourites.length === 0 ? (
        <div className="card empty-card large">
          <span className="empty-icon">
            <Star size={26} />
          </span>
          <strong>{t('fav.emptyTitle')}</strong>
          <p className="muted small">{t('fav.emptyBody')}</p>
          <button type="button" className="btn primary sm" onClick={() => navigate('/routes')}>
            {t('fav.emptyCta')}
          </button>
        </div>
      ) : (
        <div className="card-list">
          {favourites.map((bus) => (
            <BusCard
              key={bus.id}
              bus={bus}
              now={now}
              extra={
                <div className="bus-card-actions top">
                  <button type="button" className="btn primary sm" onClick={() => navigate(`/bus/${bus.busNo}`)}>
                    {t('common.track')}
                  </button>
                  <button type="button" className="btn secondary sm" onClick={() => navigate(`/map?bus=${bus.busNo}`)}>
                    {t('alt.viewOnMap')}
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
