/* Session persistence + campus clock helpers. */

export const clone = (x) => JSON.parse(JSON.stringify(x));

const LEGACY_STATE_KEY = 'campusgrid.v2';
const SESSION_KEY = 'campusgrid.session';

export function clearLegacyState() {
  try {
    localStorage.removeItem(LEGACY_STATE_KEY);
  } catch {
    /* ignore */
  }
}

export function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(user) {
  try {
    user ? localStorage.setItem(SESSION_KEY, JSON.stringify(user)) : localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

/** Campus clock: uses real system time by default, or manual scrubbing when real is false. */
export function campusNow(clock) {
  if (!clock || clock.real !== false) {
    const d = new Date();
    return {
      day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()],
      minutes: d.getHours() * 60 + d.getMinutes(),
      real: true,
      date: d,
    };
  }
  const [h, m] = (clock.time || '08:00').split(':').map(Number);
  return { day: clock.day || 'Mon', minutes: h * 60 + m, real: false, date: null };
}
