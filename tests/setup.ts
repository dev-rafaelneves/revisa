import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

type MediaListener = (event: MediaQueryListEvent) => void;

let currentMatchesDark = false;
const listeners = new Set<MediaListener>();

export function setMockSystemDark(isDark: boolean) {
  currentMatchesDark = isDark;
  const event = {
    matches: isDark,
    media: '(prefers-color-scheme: dark)',
  } as MediaQueryListEvent;
  listeners.forEach((fn) => fn(event));
}

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string): MediaQueryList => ({
    get matches() {
      return query === '(prefers-color-scheme: dark)' ? currentMatchesDark : false;
    },
    media: query,
    onchange: null,
    addListener: (fn: MediaListener) => listeners.add(fn),
    removeListener: (fn: MediaListener) => listeners.delete(fn),
    addEventListener: (_type: string, fn: EventListenerOrEventListenerObject) => {
      if (typeof fn === 'function') {
        listeners.add(fn as MediaListener);
      }
    },
    removeEventListener: (
      _type: string,
      fn: EventListenerOrEventListenerObject,
    ) => {
      if (typeof fn === 'function') {
        listeners.delete(fn as MediaListener);
      }
    },
    dispatchEvent: () => true,
  }),
});

if (typeof window.ResizeObserver === 'undefined') {
  window.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  document.documentElement.classList.remove('dark');
  delete document.documentElement.dataset.themePreference;
  currentMatchesDark = false;
  listeners.clear();
});
