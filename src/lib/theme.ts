import { getStore } from './storage/index.ts';

export type ThemePref = 'system' | 'light' | 'dark';
/** localStorage mirrors the preference so the pre-paint script can read it synchronously. */
export const THEME_KEY = 'rms-theme';

export function readThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

export function applyTheme(pref: ThemePref): void {
  const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.themePref = pref;
  document.dispatchEvent(new CustomEvent('rms:themechange'));
}

export async function setThemePref(pref: ThemePref): Promise<void> {
  try {
    if (pref === 'system') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, pref);
  } catch {
    // storage refused: the choice lasts for this page only
  }
  applyTheme(pref);
  try {
    await (await getStore()).setPref('theme', pref);
  } catch {
    // preference mirror is best effort
  }
}
