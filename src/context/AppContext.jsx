import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { translate } from '../i18n/index.js';
import { getClientId, apiGet, apiPut, apiPost } from '../lib/api.js';
import {
  requestNotificationPermission,
  notificationSupport,
  nativeNotificationState,
  isNativeApp,
} from '../lib/notify.js';

const STATE_KEY = 'ridemap.state.v1';
const AppContext = createContext(null);

export const DEPARTMENTS = ['CSE', 'ECE', 'EEE', 'Mechanical', 'Civil', 'IT', 'AI & DS', 'MBA', 'Other'];
export const YEARS = ['1', '2', '3', '4'];

const DEFAULT_STATE = {
  profile: {
    name: '',
    department: '',
    year: '',
    allottedBus: '',
    boardingLocation: '',
    phone: '',
    language: 'en',
  },
  prefs: {
    geofenceAlerts: true,
    reminderAlerts: true,
    announcementAlerts: true,
    locationEnabled: false,
    theme: 'dark',
  },
  favourites: [],
  geofences: [],
  reminders: [],
  notifications: [],
  manualLocation: null,
  feedback: [],
};

// Emoji are not used in RideMap text. Remove them from saved user text.
const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu;
export function stripEmoji(value) {
  return typeof value === 'string' ? value.replace(EMOJI_RE, '').replace(/ {2,}/g, ' ').trim() : value;
}
function stripDeep(value) {
  if (typeof value === 'string') return stripEmoji(value);
  if (Array.isArray(value)) return value.map(stripDeep);
  if (value && typeof value === 'object') {
    const out = {};
    for (const k of Object.keys(value)) out[k] = stripDeep(value[k]);
    return out;
  }
  return value;
}

// Older builds filled the profile with sample values. Clear those until the student picks their own.
function migrateProfile(profile) {
  const out = { ...DEFAULT_STATE.profile, ...profile };
  if (!String(out.name || '').trim()) {
    if (out.department === 'CSE') out.department = '';
    if (String(out.year) === '3') out.year = '';
    if (String(out.allottedBus) === '20') out.allottedBus = '';
    if (out.boardingLocation === 'Kottakuppam') out.boardingLocation = '';
  }
  return out;
}

function normalizeState(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const arr = (v) => (Array.isArray(v) ? v : []);
  const out = {
    profile: migrateProfile(src.profile && typeof src.profile === 'object' ? src.profile : {}),
    prefs: { ...DEFAULT_STATE.prefs, ...(src.prefs && typeof src.prefs === 'object' ? src.prefs : {}) },
    favourites: arr(src.favourites).map(String),
    geofences: arr(src.geofences).filter((f) => f && typeof f === 'object' && f.id),
    reminders: arr(src.reminders).filter((r) => r && typeof r === 'object' && r.id),
    notifications: arr(src.notifications).filter((n) => n && typeof n === 'object' && n.id),
    manualLocation:
      src.manualLocation && Number.isFinite(Number(src.manualLocation.lat))
        ? {
            lat: Number(src.manualLocation.lat),
            lon: Number(src.manualLocation.lon),
            label: String(src.manualLocation.label || ''),
          }
        : null,
    feedback: arr(src.feedback).filter((f) => f && typeof f === 'object' && f.id),
  };
  return stripDeep(out);
}

function loadLocalState() {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return null;
    return normalizeState(JSON.parse(raw));
  } catch {
    return null;
  }
}

function uid(prefix) {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return `${prefix}_${crypto.randomUUID()}`;
  } catch {
    // fall through
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function AppProvider({ children }) {
  const clientIdRef = useRef(getClientId());
  const [state, setState] = useState(() => loadLocalState() || DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [geo, setGeo] = useState({ status: 'off', coords: null, updatedAt: 0, error: null });
  const [geoNonce, setGeoNonce] = useState(0);
  const [notifPerm, setNotifPerm] = useState(() => notificationSupport());
  const watchIdRef = useRef(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  // ---------- theme ----------
  useEffect(() => {
    const theme = state.prefs.theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0b1220' : '#2563eb');
  }, [state.prefs.theme]);

  // ---------- toasts ----------
  const pushToast = useCallback((message, type = 'info') => {
    const id = uid('toast');
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3600);
  }, []);
  const removeToast = useCallback((id) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);

  // ---------- boot: local first, then server copy (only when nothing is stored locally) ----------
  useEffect(() => {
    let cancelled = false;
    const hadLocal = Boolean(loadLocalState());
    (async () => {
      try {
        const res = await apiGet(`/api/state/${clientIdRef.current}`);
        if (!cancelled && !hadLocal && res && res.data) {
          setState(normalizeState(res.data));
        }
      } catch {
        // backend not reachable: local storage still works
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // ---------- persist: localStorage immediately, backend debounced ----------
  useEffect(() => {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
    if (!hydrated) return;
    const timer = setTimeout(() => {
      const { profile, prefs, favourites, geofences, reminders, notifications, manualLocation, feedback } = state;
      apiPut(`/api/state/${clientIdRef.current}`, {
        data: {
          profile,
          prefs,
          favourites,
          geofences: geofences.map((g) => ({ ...g })),
          reminders,
          notifications: notifications.slice(0, 100),
          manualLocation,
          feedback: feedback.slice(0, 100),
        },
      }).catch(() => {});
    }, 900);
    return () => clearTimeout(timer);
  }, [state, hydrated]);

  // ---------- geolocation ----------
  const stopWatch = useCallback(() => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      try {
        navigator.geolocation.clearWatch(watchIdRef.current);
      } catch {
        // ignore
      }
    }
    watchIdRef.current = null;
    setGeo({ status: 'off', coords: null, updatedAt: 0, error: null });
  }, []);

  const startWatch = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGeo({ status: 'unavailable', coords: null, updatedAt: 0, error: 'unavailable' });
      return;
    }
    setGeo((g) => ({ ...g, status: 'requesting', error: null }));
    const onOk = (pos) => {
      setGeo({
        status: 'granted',
        coords: { lat: pos.coords.latitude, lon: pos.coords.longitude },
        updatedAt: Date.now(),
        error: null,
      });
    };
    const onErr = (err) => {
      if (err && err.code === 1) {
        setGeo({ status: 'denied', coords: null, updatedAt: 0, error: 'denied' });
      } else {
        setGeo({ status: 'unavailable', coords: null, updatedAt: 0, error: 'unavailable' });
      }
    };
    try {
      navigator.geolocation.getCurrentPosition(onOk, onErr, {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 20000,
      });
      if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = navigator.geolocation.watchPosition(onOk, onErr, {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 10000,
      });
    } catch {
      setGeo({ status: 'unavailable', coords: null, updatedAt: 0, error: 'unavailable' });
    }
  }, []);

  useEffect(() => {
    if (state.prefs.locationEnabled) startWatch();
    else stopWatch();
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        try {
          navigator.geolocation.clearWatch(watchIdRef.current);
        } catch {
          // ignore
        }
        watchIdRef.current = null;
      }
    };
  }, [state.prefs.locationEnabled, geoNonce, startWatch, stopWatch]);

  // ---------- notification permission state ----------
  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      if (isNativeApp()) {
        nativeNotificationState()
          .then((s) => {
            if (!cancelled && s) setNotifPerm(s);
          })
          .catch(() => {});
      } else {
        setNotifPerm(notificationSupport());
      }
    };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  // ---------- language ----------
  const t = useCallback((key, vars) => translate(state.profile.language, key, vars), [state.profile.language]);

  // ---------- actions ----------
  const updateProfile = useCallback((patch) => {
    setState((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }));
  }, []);

  const setPrefs = useCallback((patch) => {
    setState((prev) => ({ ...prev, prefs: { ...prev.prefs, ...patch } }));
  }, []);

  // Always ask the device for the location again, even when location was already on or denied.
  const enableLocation = useCallback(() => {
    setState((prev) => ({ ...prev, prefs: { ...prev.prefs, locationEnabled: true } }));
    setGeoNonce((n) => n + 1);
  }, []);

  const disableLocation = useCallback(() => {
    setState((prev) => ({ ...prev, prefs: { ...prev.prefs, locationEnabled: false } }));
  }, []);

  const setManualLocation = useCallback((loc) => {
    setState((prev) => ({
      ...prev,
      manualLocation: loc ? { lat: Number(loc.lat), lon: Number(loc.lon), label: String(loc.label || '') } : null,
    }));
  }, []);

  const useMyLocation = useCallback(() => {
    setState((prev) => ({ ...prev, manualLocation: null, prefs: { ...prev.prefs, locationEnabled: true } }));
    setGeoNonce((n) => n + 1);
  }, []);

  const toggleFavourite = useCallback((busNo) => {
    const no = String(busNo);
    // Read the current value now. React runs the updater later, so it cannot tell us what changed.
    const alreadySaved = stateRef.current.favourites.includes(no);
    setState((prev) => {
      const has = prev.favourites.includes(no);
      return {
        ...prev,
        favourites: has ? prev.favourites.filter((b) => b !== no) : [...prev.favourites, no],
      };
    });
    return !alreadySaved;
  }, []);

  const addGeofence = useCallback((fence) => {
    const id = uid('gf');
    const entry = {
      id,
      label: String(fence.label || '').slice(0, 60),
      lat: Number(fence.lat),
      lon: Number(fence.lon),
      radius: Math.min(5000, Math.max(50, Number(fence.radius) || 500)),
      busNo: String(fence.busNo),
      enabled: true,
      inside: null,
      createdAt: Date.now(),
    };
    setState((prev) => ({ ...prev, geofences: [entry, ...prev.geofences].slice(0, 40) }));
    return entry;
  }, []);

  const updateGeofence = useCallback((id, patch) => {
    setState((prev) => ({
      ...prev,
      geofences: prev.geofences.map((g) => (g.id === id ? { ...g, ...patch } : g)),
    }));
  }, []);

  const removeGeofence = useCallback((id) => {
    setState((prev) => ({ ...prev, geofences: prev.geofences.filter((g) => g.id !== id) }));
  }, []);

  const addReminder = useCallback((reminder) => {
    const id = uid('rem');
    const entry = {
      id,
      busNo: String(reminder.busNo),
      time: String(reminder.time),
      date: reminder.repeatDaily ? '' : String(reminder.date || ''),
      repeatDaily: Boolean(reminder.repeatDaily),
      note: String(reminder.note || '').slice(0, 80),
      enabled: true,
      createdAt: Date.now(),
      lastFiredAt: 0,
    };
    setState((prev) => ({ ...prev, reminders: [...prev.reminders, entry].slice(0, 60) }));
    return entry;
  }, []);

  const updateReminder = useCallback((id, patch) => {
    setState((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
  }, []);

  const removeReminder = useCallback((id) => {
    setState((prev) => ({ ...prev, reminders: prev.reminders.filter((r) => r.id !== id) }));
  }, []);

  const addNotification = useCallback((n) => {
    const entry = {
      id: uid('ntf'),
      category: n.category || 'system',
      title: String(n.title || ''),
      body: String(n.body || ''),
      busNo: n.busNo ? String(n.busNo) : null,
      createdAt: Date.now(),
      read: false,
    };
    setState((prev) => ({ ...prev, notifications: [entry, ...prev.notifications].slice(0, 100) }));
    return entry;
  }, []);

  const markNotificationRead = useCallback((id) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  }, []);

  const removeNotification = useCallback((id) => {
    setState((prev) => ({ ...prev, notifications: prev.notifications.filter((n) => n.id !== id) }));
  }, []);

  const markAllRead = useCallback(() => {
    setState((prev) => ({ ...prev, notifications: prev.notifications.map((n) => ({ ...n, read: true })) }));
  }, []);

  const clearNotifications = useCallback(() => {
    setState((prev) => ({ ...prev, notifications: [] }));
  }, []);

  const submitFeedback = useCallback(async (input) => {
    const entry = {
      id: uid('fb'),
      category: input.category,
      description: String(input.description || '').trim(),
      busNo: input.busNo || null,
      createdAt: Date.now(),
      synced: false,
    };
    setState((prev) => ({ ...prev, feedback: [entry, ...prev.feedback].slice(0, 60) }));
    try {
      await apiPost('/api/feedback', {
        clientId: clientIdRef.current,
        category: entry.category,
        description: entry.description,
        busNo: entry.busNo,
      });
      setState((prev) => ({
        ...prev,
        feedback: prev.feedback.map((f) => (f.id === entry.id ? { ...f, synced: true } : f)),
      }));
      return { ...entry, synced: true };
    } catch {
      return { ...entry, synced: false };
    }
  }, []);

  const removeFeedback = useCallback((id) => {
    setState((prev) => ({ ...prev, feedback: prev.feedback.filter((f) => f.id !== id) }));
  }, []);

  // Retry feedback that was saved while the backend was unreachable.
  useEffect(() => {
    if (!hydrated) return;
    const pending = stateRef.current.feedback.filter((f) => f && !f.synced);
    if (pending.length === 0) return;
    let cancelled = false;
    (async () => {
      for (const f of pending) {
        try {
          await apiPost('/api/feedback', {
            clientId: clientIdRef.current,
            category: f.category,
            description: f.description,
            busNo: f.busNo,
          });
          if (!cancelled) {
            setState((prev) => ({
              ...prev,
              feedback: prev.feedback.map((x) => (x.id === f.id ? { ...x, synced: true } : x)),
            }));
          }
        } catch {
          break;
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated]);

  const clearSavedData = useCallback(() => {
    try {
      localStorage.removeItem(STATE_KEY);
    } catch {
      // ignore
    }
    setState(DEFAULT_STATE);
    apiPut(`/api/state/${clientIdRef.current}`, {
      data: {
        profile: DEFAULT_STATE.profile,
        prefs: DEFAULT_STATE.prefs,
        favourites: [],
        geofences: [],
        reminders: [],
        notifications: [],
        manualLocation: null,
        feedback: [],
      },
    }).catch(() => {});
  }, []);

  const requestNotifications = useCallback(async () => {
    const result = await requestNotificationPermission();
    setNotifPerm(result);
    return result;
  }, []);

  // Effective student location: manual pin overrides GPS; both are off when the location preference is off.
  const location = useMemo(() => {
    if (!state.prefs.locationEnabled) {
      return { coords: null, source: null, label: null, status: 'off' };
    }
    if (state.manualLocation) {
      return {
        coords: { lat: state.manualLocation.lat, lon: state.manualLocation.lon },
        source: 'manual',
        label: state.manualLocation.label || '',
        status: 'manual',
      };
    }
    if (geo.coords) {
      return { coords: geo.coords, source: 'gps', label: '', status: 'granted' };
    }
    return { coords: null, source: null, label: '', status: geo.status };
  }, [state.prefs.locationEnabled, state.manualLocation, geo.coords, geo.status]);

  const unreadCount = useMemo(() => state.notifications.filter((n) => !n.read).length, [state.notifications]);

  const value = useMemo(
    () => ({
      state,
      hydrated,
      t,
      lang: state.profile.language,
      toasts,
      pushToast,
      removeToast,
      updateProfile,
      setPrefs,
      location,
      geo,
      enableLocation,
      disableLocation,
      setManualLocation,
      useMyLocation,
      toggleFavourite,
      addGeofence,
      updateGeofence,
      removeGeofence,
      addReminder,
      updateReminder,
      removeReminder,
      addNotification,
      markNotificationRead,
      removeNotification,
      markAllRead,
      clearNotifications,
      submitFeedback,
      removeFeedback,
      clearSavedData,
      requestNotifications,
      unreadCount,
      notifPermission: notifPerm,
      clientId: clientIdRef.current,
    }),
    [
      state,
      hydrated,
      t,
      toasts,
      pushToast,
      removeToast,
      updateProfile,
      setPrefs,
      location,
      geo,
      enableLocation,
      disableLocation,
      setManualLocation,
      useMyLocation,
      toggleFavourite,
      addGeofence,
      updateGeofence,
      removeGeofence,
      addReminder,
      updateReminder,
      removeReminder,
      addNotification,
      markNotificationRead,
      removeNotification,
      markAllRead,
      clearNotifications,
      submitFeedback,
      removeFeedback,
      clearSavedData,
      requestNotifications,
      unreadCount,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
