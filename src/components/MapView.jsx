import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { escapeHtml } from '../lib/format.js';

const CAMPUS_CENTER = [11.9238, 79.6255];

function busIconHtml(busNo, cls) {
  return `<div class="bus-pin ${cls}"><span>${escapeHtml(busNo)}</span></div>`;
}

/**
 * Imperative Leaflet wrapper. Shows real bus positions only (callers pass live buses).
 */
export default function MapView({
  buses = [],
  selectedBusNo = null,
  allottedBusNo = null,
  userPos = null,
  focus = null,
  onMapClick = null,
  onMarkerClick = null,
  fence = null,
  onFenceMove = null,
  path = null,
  pathKey = '',
  height = '100%',
  className = '',
  apiRef = null,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layersRef = useRef({
    buses: new Map(),
    user: null,
    fenceCircle: null,
    fencePin: null,
    path: null,
    pathKey: '',
  });
  const propsRef = useRef({});
  propsRef.current = { buses, selectedBusNo, allottedBusNo, userPos, focus, onMapClick, onMarkerClick, fence, onFenceMove, path, pathKey, apiRef };
  const lastFocusKeyRef = useRef(null);

  // ---------- init map ----------
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;
    const map = L.map(containerRef.current, {
      center: CAMPUS_CENTER,
      zoom: 13,
      zoomControl: false,
      attributionControl: true,
    });
    mapRef.current = map;
    if (propsRef.current.apiRef) {
      propsRef.current.apiRef.current = {
        zoomIn: () => map.zoomIn(),
        zoomOut: () => map.zoomOut(),
        getZoom: () => map.getZoom(),
      };
    }

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      minZoom: 5,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    map.on('click', (e) => {
      const cb = propsRef.current.onMapClick;
      if (cb) cb({ lat: e.latlng.lat, lng: e.latlng.lat !== undefined ? e.latlng.lng : e.latlng.lng });
    });

    const invalidate = () => {
      try {
        map.invalidateSize({ animate: false });
      } catch {
        // ignore
      }
    };
    const t1 = setTimeout(invalidate, 120);
    const t2 = setTimeout(invalidate, 450);
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(invalidate);
      ro.observe(containerRef.current);
    }
    window.addEventListener('resize', invalidate);
    window.addEventListener('orientationchange', invalidate);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('resize', invalidate);
      window.removeEventListener('orientationchange', invalidate);
      if (ro) ro.disconnect();
      try {
        map.remove();
      } catch {
        // ignore cleanup errors from pending animations
      }
      mapRef.current = null;
      if (propsRef.current.apiRef) propsRef.current.apiRef.current = null;
      layersRef.current = { buses: new Map(), user: null, fenceCircle: null, fencePin: null, path: null, pathKey: '' };
      lastFocusKeyRef.current = null;
    };
  }, []);

  // ---------- bus markers ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layers = layersRef.current;
    const seen = new Set();

    for (const bus of buses) {
      if (!bus || !Number.isFinite(bus.lat) || !Number.isFinite(bus.lon)) continue;
      seen.add(bus.id);
      const isAllotted = allottedBusNo && bus.busNo === allottedBusNo;
      const isSelected = selectedBusNo && bus.busNo === selectedBusNo;
      const cls = [isAllotted ? 'allotted' : '', isSelected ? 'selected' : ''].filter(Boolean).join(' ');
      const html = busIconHtml(bus.busNo, cls);
      let entry = layers.buses.get(bus.id);
      if (!entry) {
        const marker = L.marker([bus.lat, bus.lon], {
          icon: L.divIcon({ className: 'bus-icon-wrap', html, iconSize: [36, 36], iconAnchor: [18, 18] }),
          keyboard: false,
          zIndexOffset: isAllotted ? 1000 : isSelected ? 900 : 100,
        });
        marker.on('click', () => {
          const cb = propsRef.current.onMarkerClick;
          if (cb) cb(bus);
        });
        marker.addTo(map);
        entry = { marker, html };
        layers.buses.set(bus.id, entry);
      } else {
        entry.marker.setLatLng([bus.lat, bus.lon]);
        if (entry.html !== html) {
          entry.marker.setIcon(L.divIcon({ className: 'bus-icon-wrap', html, iconSize: [36, 36], iconAnchor: [18, 18] }));
          entry.html = html;
        }
        entry.marker.setZIndexOffset(isAllotted ? 1000 : isSelected ? 900 : 100);
      }
    }

    for (const [id, entry] of layers.buses) {
      if (!seen.has(id)) {
        map.removeLayer(entry.marker);
        layers.buses.delete(id);
      }
    }
  }, [buses, selectedBusNo, allottedBusNo]);

  // ---------- user marker ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layers = layersRef.current;
    if (!userPos || !Number.isFinite(userPos.lat) || !Number.isFinite(userPos.lon)) {
      if (layers.user) {
        map.removeLayer(layers.user);
        layers.user = null;
      }
      return;
    }
    if (!layers.user) {
      layers.user = L.marker([userPos.lat, userPos.lon], {
        icon: L.divIcon({ className: 'user-icon-wrap', html: '<div class="user-pin"><span></span></div>', iconSize: [24, 24], iconAnchor: [12, 12] }),
        interactive: false,
        zIndexOffset: 1200,
      }).addTo(map);
    } else {
      layers.user.setLatLng([userPos.lat, userPos.lon]);
    }
  }, [userPos]);

  // ---------- geofence ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layers = layersRef.current;
    if (!fence || !Number.isFinite(fence.lat) || !Number.isFinite(fence.lon)) {
      if (layers.fenceCircle) {
        map.removeLayer(layers.fenceCircle);
        layers.fenceCircle = null;
      }
      if (layers.fencePin) {
        map.removeLayer(layers.fencePin);
        layers.fencePin = null;
      }
      return;
    }
    const latlng = [fence.lat, fence.lon];
    const radius = Number(fence.radius) || 500;
    if (!layers.fenceCircle) {
      layers.fenceCircle = L.circle(latlng, {
        radius,
        color: '#2563EB',
        weight: 2,
        fillColor: '#2563EB',
        fillOpacity: 0.12,
        dashArray: '6 6',
      }).addTo(map);
    } else {
      layers.fenceCircle.setLatLng(latlng);
      layers.fenceCircle.setRadius(radius);
    }
    if (!layers.fencePin) {
      const pin = L.marker(latlng, {
        draggable: true,
        icon: L.divIcon({
          className: 'pin-icon-wrap',
          html: '<div class="pin-pin"><span></span></div>',
          iconSize: [32, 40],
          iconAnchor: [16, 38],
        }),
        zIndexOffset: 1100,
      }).addTo(map);
      pin.on('dragend', () => {
        const p = pin.getLatLng();
        const cb = propsRef.current.onFenceMove;
        if (cb) cb({ lat: p.lat, lng: p.lng });
      });
      layers.fencePin = pin;
    } else {
      const cur = layers.fencePin.getLatLng();
      if (Math.abs(cur.lat - fence.lat) > 1e-7 || Math.abs(cur.lng - fence.lon) > 1e-7) {
        layers.fencePin.setLatLng(latlng);
      }
    }
  }, [fence]);

  // ---------- route path ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layers = layersRef.current;
    if (!Array.isArray(path) || path.length < 2) {
      if (layers.path) {
        map.removeLayer(layers.path);
        layers.path = null;
        layers.pathKey = '';
      }
      return;
    }
    if (layers.path) {
      layers.path.setLatLngs(path);
    } else {
      layers.path = L.polyline(path, { color: '#14B8A6', weight: 4, opacity: 0.85 }).addTo(map);
    }
    if (layers.pathKey !== pathKey) {
      layers.pathKey = pathKey;
      try {
        map.fitBounds(layers.path.getBounds(), { padding: [28, 28], maxZoom: 15 });
      } catch {
        // ignore
      }
    }
  }, [path, pathKey]);

  // ---------- focus ----------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focus || !Number.isFinite(focus.lat) || !Number.isFinite(focus.lon)) return;
    const key = focus.key ?? `${focus.lat},${focus.lon}`;
    if (lastFocusKeyRef.current === key) return;
    lastFocusKeyRef.current = key;
    try {
      if (focus.fly) map.flyTo([focus.lat, focus.lon], focus.zoom || 15, { duration: 0.6 });
      else map.setView([focus.lat, focus.lon], focus.zoom || 14, { animate: false });
    } catch {
      // ignore
    }
  }, [focus]);

  return <div ref={containerRef} className={`map-root ${className}`} style={{ height, width: '100%' }} />;
}
