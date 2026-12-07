import { useEffect } from "react";

/**
 * Keeps the phone's screen on while `active` (a game is running): nobody wants to unlock their phone to guess.
 * The browser drops the lock when the tab is hidden, so it is asked again when the page comes back. Browsers
 * without the Wake Lock API (or that refuse it, e.g. on low battery) simply don't get it.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;

    async function request() {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (stopped) void next.release();
        else lock = next;
      } catch {
        // Not allowed right now: the game works the same, the screen may just dim.
      }
    }

    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, [active]);
}
