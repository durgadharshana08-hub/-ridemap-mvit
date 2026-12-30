// Notification helpers.
// Web: browser Notification API (works only while the page is open in a browser tab).
// Android app: native local notifications through @capacitor/local-notifications.
import { Capacitor } from '@capacitor/core';

export function isNativeApp() {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function mapNativeState(display) {
  if (display === 'granted') return 'granted';
  if (display === 'denied') return 'denied';
  return 'default';
}

export function notificationSupport() {
  if (typeof window === 'undefined') return 'unsupported';
  if (isNativeApp()) return 'default'; // real state is read with nativeNotificationState()
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission; // default | granted | denied
}

// Read the notification permission of the Android app. Returns null on the web.
export async function nativeNotificationState() {
  if (!isNativeApp()) return null;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const res = await LocalNotifications.checkPermissions();
    return mapNativeState(res.display);
  } catch {
    return 'unsupported';
  }
}

export async function requestNotificationPermission() {
  if (isNativeApp()) {
    try {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      const res = await LocalNotifications.requestPermissions();
      return mapNativeState(res.display);
    } catch {
      return 'unsupported';
    }
  }
  if (!('Notification' in window)) return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return 'denied';
  }
}

let nextNativeId = 1000;

export function showBrowserNotification(title, body, tag) {
  if (isNativeApp()) {
    (async () => {
      try {
        const { LocalNotifications } = await import('@capacitor/local-notifications');
        const perm = await LocalNotifications.checkPermissions();
        if (perm.display !== 'granted') return;
        nextNativeId = nextNativeId >= 2000000000 ? 1000 : nextNativeId + 1;
        await LocalNotifications.schedule({
          notifications: [
            {
              id: nextNativeId,
              title: String(title),
              body: String(body),
              extra: { tag },
            },
          ],
        });
      } catch {
        // ignore
      }
    })();
    return true;
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    const n = new Notification(title, { body, tag, icon: '/icon.svg', badge: '/icon.svg' });
    n.onclick = () => {
      try {
        window.focus();
        n.close();
      } catch {
        // ignore
      }
    };
    return true;
  } catch {
    return false;
  }
}
