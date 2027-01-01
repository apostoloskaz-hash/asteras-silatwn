// Browser side of the push notifications (shared by the top banner and the /notifications page).
// Server side: worker/push.js. Service worker: public/sw.js.

export const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
export const pushSupported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function b64ToBytes(b64: string) {
  const s = b64.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** The current subscription of this browser, without registering anything. */
export async function existingSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported) return null;
  const reg = await navigator.serviceWorker.getRegistration('/');
  return reg ? reg.pushManager.getSubscription() : null;
}

/** Asks permission and subscribes. Returns 'ok', 'denied' or 'error'. */
export async function subscribe(): Promise<'ok' | 'denied' | 'error'> {
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return 'denied';
    const reg = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    const { publicKey } = await (await fetch('/api/push/key')).json();
    const sub = (await reg.pushManager.getSubscription())
      ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
    const res = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub) });
    if (!res.ok) { await sub.unsubscribe(); return 'error'; }
    return 'ok';
  } catch {
    return 'error';
  }
}

export async function unsubscribe() {
  const sub = await existingSubscription();
  if (!sub) return;
  await fetch('/api/push/unsubscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
  await sub.unsubscribe();
}

// In-app browsers (Facebook, Instagram, Messenger, Viber…): they cannot receive notifications at all,
// so the visitor is sent to the real browser (Chrome/Safari) first.
const ua = navigator.userAgent;
export const inAppName: string | null =
  /Instagram/i.test(ua) ? 'Instagram'
  : /FBAN\/Messenger|MessengerForiOS|MessengerLite/i.test(ua) ? 'Messenger'
  : /FBAN|FBAV|FB_IAB|FBIOS/i.test(ua) ? 'Facebook'
  : /Viber/i.test(ua) ? 'Viber'
  : /TikTok|musical_ly|BytedanceWebview/i.test(ua) ? 'TikTok'
  : /Android/i.test(ua) && /; wv\)/.test(ua) ? 'εφαρμογή'
  : null;
export const isAndroid = /Android/i.test(ua);

/** Android: opens this page in the phone's normal browser (Chrome, Samsung Internet…). */
export function openInBrowser(path = location.pathname + location.search) {
  location.href = `intent://${location.host}${path}#Intent;scheme=https;end`;
}

/** Whether to offer notifications to this visitor at all (bar at the top, window in the middle). */
export async function canOffer(): Promise<boolean> {
  if (inAppName) return true; // offered with "open in the browser"
  if (!pushSupported) return isIos && !isStandalone; // iPhone Safari: after the home-screen icon
  if (Notification.permission === 'denied') return false;
  if (Notification.permission === 'granted' && await existingSubscription()) return false;
  return true;
}

/**
 * The "yes" button, everywhere. In Facebook & co. it opens the real browser (Android) or shows how
 * (iPhone); on iPhone Safari it shows how to add the home-screen icon; otherwise it subscribes.
 */
export async function startSignup(): Promise<'ok' | 'denied' | 'error' | 'guided'> {
  if (inAppName) {
    if (isAndroid) {
      openInBrowser('/notifications');
      // If the app ignored the request, show where the menu is instead.
      setTimeout(() => { if (document.visibilityState === 'visible') document.dispatchEvent(new Event('show-inapp-guide')); }, 1500);
    } else {
      document.dispatchEvent(new Event('show-inapp-guide'));
    }
    return 'guided';
  }
  if (!pushSupported) {
    if (isIos && !isStandalone) document.dispatchEvent(new Event('show-ios-guide'));
    else location.href = '/notifications';
    return 'guided';
  }
  return subscribe();
}

/** Text for the in-app case: "άνοιξε το site στο Chrome" / "στο Safari". */
export const realBrowser = isIos ? 'Safari' : 'Chrome';
