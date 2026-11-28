/* Theme handling: light / dark / follow-system, persisted per browser. */
const KEY = 'campusgrid.theme';

export const getTheme = () => {
  if (typeof window === 'undefined') return 'system';
  try { return localStorage.getItem(KEY) || 'system'; } catch { return 'system'; }
};
export const resolvedTheme = (pref = getTheme()) => {
  if (typeof window === 'undefined') return 'light';
  return pref === 'system' ? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : pref;
};

export function applyTheme(pref = getTheme()) {
  if (typeof document === 'undefined') return false;
  const dark = resolvedTheme(pref) === 'dark';
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.dataset.theme = pref;
  return dark;
}
export function setTheme(pref) {
  if (typeof window !== 'undefined') {
    try { pref === 'system' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, pref); } catch { /* ignore */ }
  }
  return applyTheme(pref);
}
/** Called once at boot and when the OS preference changes while on "system". */
export function watchSystemTheme() {
  if (typeof window === 'undefined') return () => {};
  const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
  if (!mq) return () => {};
  const onChange = () => { if (getTheme() === 'system') applyTheme('system'); };
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}
