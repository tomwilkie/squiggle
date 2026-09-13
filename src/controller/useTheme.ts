import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { readTheme, writeTheme } from './storage';

export type ThemePreference = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

const ORDER: readonly ThemePreference[] = ['system', 'light', 'dark'];

export function nextPreference(preference: ThemePreference): ThemePreference {
  return ORDER[(ORDER.indexOf(preference) + 1) % ORDER.length];
}

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): Theme {
  if (preference !== 'system') return preference;
  return systemPrefersDark ? 'dark' : 'light';
}

const DARK = '(prefers-color-scheme: dark)';

/** The system setting, read as the external source it is. */
function useSystemPrefersDark(): boolean {
  const subscribe = useCallback((changed: () => void) => {
    const query = window.matchMedia(DARK);
    query.addEventListener('change', changed);
    return () => {
      query.removeEventListener('change', changed);
    };
  }, []);
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(DARK).matches,
    () => false,
  );
}

export interface ThemeController {
  readonly preference: ThemePreference;
  readonly theme: Theme;
  cycle: () => void;
}

/**
 * Light, dark, or whatever the machine says. The stylesheet already dresses all
 * three states; this only stamps the root element and remembers the choice.
 */
export function useTheme(): ThemeController {
  const systemPrefersDark = useSystemPrefersDark();
  const subscribe = useCallback((changed: () => void) => {
    window.addEventListener('squiggle-theme', changed);
    return () => {
      window.removeEventListener('squiggle-theme', changed);
    };
  }, []);
  const preference = useSyncExternalStore<ThemePreference>(subscribe, readTheme, () => 'system');
  const theme = resolveTheme(preference, systemPrefersDark);

  useEffect(() => {
    const root = document.documentElement;
    if (preference === 'system') root.removeAttribute('data-theme');
    else root.dataset.theme = preference;
    // Keep scrollbars and form controls in step with the choice.
    root.style.colorScheme = preference === 'system' ? 'light dark' : preference;
  }, [preference]);

  const cycle = useCallback(() => {
    writeTheme(nextPreference(readTheme()));
    window.dispatchEvent(new Event('squiggle-theme'));
  }, []);

  return { preference, theme, cycle };
}
