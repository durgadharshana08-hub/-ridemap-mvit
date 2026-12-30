import React, { useMemo, useState } from 'react';
import {
  Megaphone,
  MapPin,
  AlarmClock,
  BellOff,
  Check,
  CheckCheck,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { formatDateTime } from '../lib/format.js';

const FILTERS = [
  { id: 'all', key: 'ann.filterAll' },
  { id: 'geofence', key: 'ann.filterGeofence' },
  { id: 'reminder', key: 'ann.filterReminder' },
];

export default function Announcements() {
  const { t, state, lang, markNotificationRead, removeNotification, markAllRead, clearNotifications, pushToast } = useApp();
  const [filter, setFilter] = useState('all');

  const all = state.notifications || [];
  const unread = all.filter((n) => !n.read).length;

  const list = useMemo(() => {
    const sorted = [...all].sort((a, b) => b.createdAt - a.createdAt);
    if (filter === 'all') return sorted;
    return sorted.filter((n) => n.category === filter);
  }, [all, filter]);

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('ann.title')}</h1>
        <p className="muted">{t('ann.subtitle')}</p>
      </header>

      <div className="ann-toolbar">
        <div className="segmented small" role="tablist" aria-label={t('ann.title')}>
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              className={`segmented-item ${filter === f.id ? 'active' : ''}`}
              onClick={() => setFilter(f.id)}
            >
              {t(f.key)}
            </button>
          ))}
        </div>
      </div>

      <div className="ann-actions">
        <span className="small muted">{t('ann.unreadCount', { n: unread })}</span>
        <span className="spacer" />
        <button type="button" className="btn ghost sm" onClick={markAllRead} disabled={unread === 0}>
          <CheckCheck size={15} /> {t('ann.markAllRead')}
        </button>
        <button
          type="button"
          className="btn danger-ghost sm"
          onClick={() => {
            clearNotifications();
            pushToast(t('ann.cleared'), 'info');
          }}
          disabled={all.length === 0}
        >
          <Trash2 size={15} /> {t('ann.clearAll')}
        </button>
      </div>

      {list.length === 0 ? (
        <div className="card empty-card large">
          <span className="empty-icon">
            <BellOff size={26} />
          </span>
          <strong>{t('ann.emptyTitle')}</strong>
          <p className="muted small">{t('ann.emptyBody')}</p>
        </div>
      ) : (
        <ul className="card-list">
          {list.map((n) => {
            const Icon = n.category === 'reminder' ? AlarmClock : n.category === 'geofence' ? MapPin : Megaphone;
            return (
              <li key={n.id} className={`card ann-card ${n.read ? '' : 'unread'}`}>
                <div className="ann-icon">
                  <Icon size={19} />
                </div>
                <div className="ann-body">
                  <div className="ann-top">
                    <span className="ann-title">{n.title}</span>
                    {!n.read && <span className="unread-dot" aria-label={t('ann.unreadCount', { n: 1 })} />}
                  </div>
                  <p className="small ann-text">{n.body}</p>
                  <p className="tiny muted ann-meta">
                    {n.category === 'geofence' ? t('ann.typeGeofence') : n.category === 'reminder' ? t('ann.typeReminder') : n.category}
                    {' · '}
                    {formatDateTime(n.createdAt, lang)}
                  </p>
                </div>
                <div className="ann-item-actions">
                  {!n.read && (
                    <button
                      type="button"
                      className="icon-btn sm"
                      aria-label={t('ann.markRead')}
                      title={t('ann.markRead')}
                      onClick={() => markNotificationRead(n.id)}
                    >
                      <Check size={16} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn sm danger"
                    aria-label={t('ann.delete')}
                    title={t('ann.delete')}
                    onClick={() => {
                      removeNotification(n.id);
                      pushToast(t('ann.deleted'), 'info');
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
