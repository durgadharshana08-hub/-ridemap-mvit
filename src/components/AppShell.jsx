import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  X,
  Bell,
  Home,
  Map as MapIcon,
  Route,
  MapPin,
  CalendarDays,
  Users,
  Shuffle,
  Megaphone,
  UserRound,
  Star,
  MessageSquare,
  Settings as SettingsIcon,
  AlarmClock,
  WifiOff,
  ArrowLeft,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import Chatbot from './Chatbot.jsx';

const MAIN_NAV = [
  { to: '/', key: 'nav.home', icon: Home, end: true },
  { to: '/map', key: 'nav.map', icon: MapIcon },
  { to: '/routes', key: 'nav.routes', icon: Route },
  { to: '/geofence', key: 'nav.geofence', icon: MapPin },
  { to: '/events', key: 'nav.events', icon: CalendarDays },
  { to: '/occupancy', key: 'nav.occupancy', icon: Users },
  { to: '/alternatives', key: 'nav.alternatives', icon: Shuffle },
  { to: '/announcements', key: 'nav.announcements', icon: Megaphone },
  { to: '/profile', key: 'nav.profile', icon: UserRound },
  { to: '/favourites', key: 'nav.favourites', icon: Star },
  { to: '/feedback', key: 'nav.feedback', icon: MessageSquare },
  { to: '/settings', key: 'nav.settings', icon: SettingsIcon },
];

const EXTRA_NAV = [
  { to: '/reminders', key: 'nav.reminders', icon: AlarmClock },
  { to: '/offline', key: 'nav.offline', icon: WifiOff },
];

export function initialsOf(name) {
  const s = String(name || '').trim();
  if (!s) return 'S';
  const parts = s.split(/\s+/);
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
}

export default function AppShell() {
  const { t, state, unreadCount, toasts, removeToast } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.body.classList.toggle('drawer-open', drawerOpen);
    return () => document.body.classList.remove('drawer-open');
  }, [drawerOpen]);

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') setDrawerOpen(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const isHome = location.pathname === '/';
  const isBusPage = location.pathname.startsWith('/bus/');
  const showBack = !isHome && !isBusPage;

  function goBack() {
    if (location.key !== 'default') navigate(-1);
    else navigate('/');
  }

  function renderItem(item) {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        className={({ isActive }) => `drawer-item ${isActive ? 'active' : ''}`}
        onClick={() => setDrawerOpen(false)}
      >
        <span className="drawer-item-icon">
          <Icon size={19} />
        </span>
        <span>{t(item.key)}</span>
      </NavLink>
    );
  }

  return (
    <div className="app-shell">
      <header className={`topbar ${showBack ? 'has-back' : ''}`}>
        {showBack && (
          <button
            type="button"
            className="icon-btn"
            aria-label={t('common.back')}
            title={t('common.back')}
            onClick={goBack}
          >
            <ArrowLeft size={22} />
          </button>
        )}
        <button
          type="button"
          className="icon-btn"
          aria-label={t('nav.menu')}
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(true)}
        >
          <Menu size={24} />
        </button>
        <button type="button" className="brand" onClick={() => navigate('/')} aria-label="RideMap">
          <img className="brand-img" src="/ridemap-logo.png?v=3" alt="RideMap" width="133" height="30" />
          <span className="brand-chip">MVIT</span>
        </button>
        <div className="topbar-actions">
          <button
            type="button"
            className="icon-btn bell"
            aria-label={t('nav.announcements')}
            onClick={() => navigate('/announcements')}
          >
            <Bell size={22} />
            {unreadCount > 0 && <span className="bell-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>}
          </button>
          <button
            type="button"
            className="avatar-btn"
            aria-label={t('nav.profile')}
            onClick={() => navigate('/profile')}
          >
            {initialsOf(state.profile.name)}
          </button>
        </div>
      </header>

      {drawerOpen && <div className="drawer-overlay" onClick={() => setDrawerOpen(false)} aria-hidden="true" />}
      <aside className={`drawer ${drawerOpen ? 'open' : ''}`} aria-hidden={!drawerOpen}>
        <div className="drawer-head">
          <div className="brand">
            <img className="brand-img drawer-logo" src="/ridemap-logo.png?v=3" alt="RideMap" width="160" height="36" />
            <span className="brand-chip">MVIT</span>
          </div>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={() => setDrawerOpen(false)}>
            <X size={22} />
          </button>
        </div>
        <nav className="drawer-nav" aria-label={t('nav.menu')}>
          <p className="drawer-section">{t('nav.section.transport')}</p>
          {MAIN_NAV.slice(0, 8).map(renderItem)}
          <p className="drawer-section">{t('nav.section.account')}</p>
          {MAIN_NAV.slice(8).map(renderItem)}
          {EXTRA_NAV.map(renderItem)}
        </nav>
      </aside>

      <main className="content">
        <Outlet />
      </main>

      <Chatbot />

      <div className="toast-wrap" aria-live="polite">
        {toasts.map((toast) => (
          <button
            key={toast.id}
            type="button"
            className={`toast ${toast.type || 'info'}`}
            onClick={() => removeToast(toast.id)}
          >
            {toast.message}
          </button>
        ))}
      </div>
    </div>
  );
}

