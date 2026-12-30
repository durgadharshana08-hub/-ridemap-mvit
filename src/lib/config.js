// Base URL of the RideMap backend. Empty means same origin (web browser use).
// For the Android app build, set VITE_API_BASE to the deployed server URL.
export const API_BASE = String(import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '');
