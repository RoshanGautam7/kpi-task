import { describe, expect, it } from 'vitest';
import { initTheme, setTheme } from './theme';

describe('theme', () => {
  it('applies and stores a choice', () => {
    setTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
  });

  it('restores the stored choice', () => {
    localStorage.setItem('theme', 'dark');
    initTheme();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('ignores unknown values', () => {
    localStorage.setItem('theme', 'neon');
    initTheme();
    setTheme('neon');
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
