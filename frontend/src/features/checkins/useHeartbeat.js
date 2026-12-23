import { useEffect } from 'react';
import { sendHeartbeat } from '@/api/work';

const SIGNAL_EVERY_MS = 60_000;
// Longer without any input than this and the person is treated as away.
const IDLE_AFTER_MS = 5 * 60_000;
const INPUTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'];

/** Tells the server, about once a minute, that the app is open and being used. */
export function useHeartbeat() {
  useEffect(() => {
    let lastInput = Date.now();
    let lastSent = 0;
    const send = () => {
      const now = Date.now();
      if (document.visibilityState !== 'visible' || now - lastInput > IDLE_AFTER_MS) return;
      lastSent = now;
      // A missed signal is not worth interrupting anyone over.
      sendHeartbeat().catch(() => {});
    };
    const onInput = () => {
      const wasAway = Date.now() - lastInput > IDLE_AFTER_MS;
      lastInput = Date.now();
      if (wasAway) send();
    };
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      lastInput = Date.now();
      if (Date.now() - lastSent >= SIGNAL_EVERY_MS) send();
    };

    send();
    const timer = setInterval(send, SIGNAL_EVERY_MS);
    INPUTS.forEach((name) => window.addEventListener(name, onInput, { passive: true }));
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      INPUTS.forEach((name) => window.removeEventListener(name, onInput));
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
}
