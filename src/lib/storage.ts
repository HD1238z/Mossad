import type { AppStorageState } from '../types';

const STORAGE_KEY = 'cap1';
const THEME_KEY = 'cap1_theme';

export function createDefaultState(): AppStorageState {
  return {
    days: Array<number>(70).fill(0),
    errs: [],
  };
}

export function loadAppState(): AppStorageState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw) as Partial<AppStorageState> | null;
    if (
      parsed &&
      Array.isArray(parsed.days) &&
      parsed.days.length === 70 &&
      Array.isArray(parsed.errs)
    ) {
      return {
        days: parsed.days.map((d) => (d ? 1 : 0)),
        errs: parsed.errs,
      };
    }
  } catch {
    // Ignore malformed localStorage
  }
  return createDefaultState();
}

export function saveAppState(state: AppStorageState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export type ThemeMode = 'light' | 'dark';

export function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // Ignore
  }
  if (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
}

export function applyTheme(theme: ThemeMode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

export function computeLongestStreak(days: number[]): number {
  let best = 0;
  let current = 0;
  for (const d of days) {
    current = d ? current + 1 : 0;
    if (current > best) best = current;
  }
  return best;
}
