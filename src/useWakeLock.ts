import { useEffect } from 'react';

// Keeps a phone screen on while `active` (a match is running). Phones lock
// after ~30 s without a touch, which would hide the count mid-match. The lock
// is dropped by the browser when the tab hides, so it is asked for again on return.
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const request = async () => {
      if (document.visibilityState !== 'visible' || lock) return;
      try {
        const l = await navigator.wakeLock.request('screen');
        if (cancelled) { void l.release(); return; }
        lock = l;
        l.addEventListener('release', () => { lock = null; });
      } catch { /* not allowed here (e.g. low battery mode) */ }
    };
    void request();
    document.addEventListener('visibilitychange', request);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, [active]);
}
