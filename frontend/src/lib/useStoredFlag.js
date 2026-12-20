import { useState } from 'react';

/** A per-browser boolean preference. Without storage it lasts for this visit only. */
export function useStoredFlag(key) {
  const [value, setValue] = useState(() => {
    try {
      return localStorage.getItem(key) === 'true';
    } catch {
      return false;
    }
  });

  function toggle() {
    const next = !value;
    setValue(next);
    try {
      localStorage.setItem(key, String(next));
    } catch {
      // Storage can be blocked.
    }
  }

  return [value, toggle];
}
