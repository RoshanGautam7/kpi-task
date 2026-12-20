import { useSyncExternalStore } from 'react';

// public/theme-init.js applies the same rules before first paint.
const STORAGE_KEY = 'theme';
export const THEMES = ['light', 'dark', 'system'];

const listeners = new Set();
let choice = readStored();

function readStored() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return THEMES.includes(value) ? value : 'system';
  } catch {
    // Storage can be blocked; the theme then lasts for this visit only.
    return 'system';
  }
}

const systemQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

function apply() {
  const dark = choice === 'dark' || (choice === 'system' && systemQuery().matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

export function setTheme(next) {
  if (!THEMES.includes(next)) return;
  choice = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // See readStored.
  }
  apply();
  listeners.forEach((listener) => listener());
}

export function initTheme() {
  choice = readStored();
  apply();
  systemQuery().addEventListener('change', apply);
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTheme() {
  return [useSyncExternalStore(subscribe, () => choice), setTheme];
}
