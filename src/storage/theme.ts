import { useCallback, useEffect, useState } from 'react';

export type ThemePreference = 'system' | 'dark' | 'light';
export type ResolvedTheme = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'ps_theme_v1';

const DARK_MEDIA_QUERY = '(prefers-color-scheme: dark)';

export function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'dark';
  }
  return window.matchMedia(DARK_MEDIA_QUERY).matches ? 'dark' : 'light';
}

export function loadThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'dark' || raw === 'light') return raw;
    return 'system';
  } catch {
    return 'system';
  }
}

export function resolveTheme(
  preference: ThemePreference,
  systemScheme: ResolvedTheme = getSystemTheme(),
): ResolvedTheme {
  return preference === 'system' ? systemScheme : preference;
}

export function applyThemePreference(
  preference: ThemePreference,
  options: { persist?: boolean } = {},
): void {
  const { persist = true } = options;

  if (persist && typeof window !== 'undefined') {
    try {
      if (preference === 'system') {
        window.localStorage.removeItem(THEME_STORAGE_KEY);
      } else {
        window.localStorage.setItem(THEME_STORAGE_KEY, preference);
      }
    } catch {
      // Ignore storage access errors (e.g. blocked site data)
    }
  }

  if (typeof document === 'undefined') return;

  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', preference === 'system' ? 'light dark' : preference);
  }

  if (preference === 'system') {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = preference;
  }
}

export function useThemePreference() {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => loadThemePreference());
  const [systemScheme, setSystemScheme] = useState<ResolvedTheme>(() => getSystemTheme());

  useEffect(() => {
    applyThemePreference(preference, { persist: false });
  }, [preference]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleStorage = (e: StorageEvent) => {
      if (e.key !== THEME_STORAGE_KEY && e.key !== null) return;
      const next: ThemePreference =
        e.newValue === 'dark' || e.newValue === 'light' ? e.newValue : 'system';
      setPreferenceState(next);
      applyThemePreference(next, { persist: false });
    };

    window.addEventListener('storage', handleStorage);

    let mql: MediaQueryList | null = null;
    const handleMediaChange = (event: MediaQueryListEvent) => {
      setSystemScheme(event.matches ? 'dark' : 'light');
    };

    if (typeof window.matchMedia === 'function') {
      mql = window.matchMedia(DARK_MEDIA_QUERY);
      setSystemScheme(mql.matches ? 'dark' : 'light');
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', handleMediaChange);
      } else if (typeof mql.addListener === 'function') {
        mql.addListener(handleMediaChange);
      }
    }

    return () => {
      window.removeEventListener('storage', handleStorage);
      if (mql) {
        if (typeof mql.removeEventListener === 'function') {
          mql.removeEventListener('change', handleMediaChange);
        } else if (typeof mql.removeListener === 'function') {
          mql.removeListener(handleMediaChange);
        }
      }
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    applyThemePreference(next, { persist: true });
  }, []);

  const resolvedScheme = resolveTheme(preference, systemScheme);

  return { preference, setPreference, systemScheme, resolvedScheme };
}
