import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { API_BASE } from './config.js';

const CACHE_KEY = 'ridemap.cache.v1';
export const LiveContext = createContext(null);

const EMPTY_SNAPSHOT = {
  status: 'connecting',
  snapshotAt: 0,
  lastMessageAt: 0,
  lastError: null,
  buses: [],
};

export function readOfflineCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.buses)) return null;
    return parsed;
  } catch {
    return null;
  }
}

// Only static route details are cached. Coordinates are never cached, so old positions cannot be shown as live.
function writeOfflineCache(buses, lastUpdatedAt) {
  try {
    const slim = buses.map((b) => ({
      id: b.id,
      busNo: b.busNo,
      boarding: b.boarding,
      plate: b.plate,
      seatCount: b.seatCount,
      stops: (b.stops || []).map((s) => ({ name: s.name })),
      systemTime: b.systemTime,
    }));
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ savedAt: Date.now(), lastUpdatedAt, buses: slim })
    );
  } catch {
    // storage may be full or blocked; ignore
  }
}

export function clearOfflineCache() {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}

export function LiveProvider({ children }) {
  const [snapshot, setSnapshot] = useState(EMPTY_SNAPSHOT);
  const [wsOpen, setWsOpen] = useState(false);
  const [serverReachable, setServerReachable] = useState(null);
  const [retryKey, setRetryKey] = useState(0);
  const [cache, setCache] = useState(() => readOfflineCache());
  const lastCacheWriteRef = useRef(0);

  useEffect(() => {
    let disposed = false;
    let ws = null;
    let reconnectTimer = null;
    let backoff = 2000;
    let pollTimer = null;

    function applySnapshot(data) {
      if (disposed || !data || !Array.isArray(data.buses)) return;
      setSnapshot({
        status: data.status || 'live',
        snapshotAt: data.snapshotAt || 0,
        lastMessageAt: data.lastMessageAt || 0,
        lastError: data.lastError || null,
        buses: data.buses,
      });
      setServerReachable(true);
      const now = Date.now();
      if (data.snapshotAt && data.snapshotAt !== lastCacheWriteRef.current) {
        const lastAt = lastCacheWriteRef.current || 0;
        if (now - (lastCacheWriteRef.start || 0) > 12000) {
          lastCacheWriteRef.start = now;
          lastCacheWriteRef.current = data.snapshotAt;
          writeOfflineCache(data.buses, data.snapshotAt);
          setCache(readOfflineCache());
        } else {
          lastCacheWriteRef.current = data.snapshotAt;
          writeOfflineCache(data.buses, data.snapshotAt);
          setCache(readOfflineCache());
        }
        void lastAt;
      }
    }

    async function fetchInitial() {
      try {
        const res = await fetch(`${API_BASE}/api/live`, { cache: 'no-store' });
        if (!res.ok) throw new Error('bad status');
        const data = await res.json();
        if (!disposed) {
          applySnapshot(data);
        }
      } catch {
        if (!disposed) setServerReachable(false);
      }
    }

    function scheduleReconnect() {
      if (disposed) return;
      clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(connect, backoff);
      backoff = Math.min(15000, Math.round(backoff * 1.6));
    }

    function connect() {
      if (disposed) return;
      try {
        let origin;
        if (API_BASE) {
          const u = new URL(API_BASE);
          origin = `${u.protocol === 'https:' ? 'wss:' : 'ws:'}//${u.host}`;
        } else {
          const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          origin = `${proto}//${window.location.host}`;
        }
        ws = new WebSocket(`${origin}/api/live`);
      } catch {
        setWsOpen(false);
        scheduleReconnect();
        return;
      }
      ws.onopen = () => {
        if (disposed) return;
        backoff = 2000;
        setWsOpen(true);
        setServerReachable(true);
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg && msg.type === 'snapshot') applySnapshot(msg);
        } catch {
          // ignore malformed message
        }
      };
      ws.onerror = () => {};
      ws.onclose = () => {
        if (disposed) return;
        setWsOpen(false);
        scheduleReconnect();
      };
    }

    setSnapshot(EMPTY_SNAPSHOT);
    setWsOpen(false);
    fetchInitial();
    connect();

    // Fallback poll: if the socket is closed, keep the status fresh every 10 s.
    pollTimer = setInterval(() => {
      if (!ws || ws.readyState !== 1) fetchInitial();
    }, 10000);

    return () => {
      disposed = true;
      clearTimeout(reconnectTimer);
      clearInterval(pollTimer);
      try {
        if (ws) ws.close();
      } catch {
        // ignore
      }
    };
  }, [retryKey]);

  const retry = useCallback(() => {
    setServerReachable(null);
    setRetryKey((k) => k + 1);
  }, []);

  const connection = useMemo(() => {
    if (snapshot.status === 'live' && wsOpen) return 'live';
    if (serverReachable === false && !wsOpen) return 'offline';
    if (!wsOpen && snapshot.snapshotAt === 0) return 'connecting';
    if (wsOpen && snapshot.status === 'connecting') return 'connecting';
    return 'reconnecting';
  }, [snapshot.status, snapshot.snapshotAt, wsOpen, serverReachable]);

  const value = useMemo(
    () => ({
      buses: snapshot.buses,
      upstreamStatus: snapshot.status,
      connection,
      snapshotAt: snapshot.snapshotAt,
      lastMessageAt: snapshot.lastMessageAt,
      lastError: snapshot.lastError,
      retry,
      cache,
    }),
    [snapshot, connection, retry, cache]
  );

  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
}

export function useLive() {
  const ctx = useContext(LiveContext);
  if (!ctx) throw new Error('useLive must be used inside LiveProvider');
  return ctx;
}
