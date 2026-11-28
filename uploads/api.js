// Data-access layer. Without VITE_API_URL the app runs in demo mode on seed data
// (persisted in localStorage). With VITE_API_URL it talks to the Express API.
import { buildings, courses, initialSlots, rooms, teachers } from './mock.js';

export const API = import.meta.env.VITE_API_URL || '';
let token = '';
try { token = sessionStorage.getItem('cg_token') || ''; } catch { /* storage unavailable */ }
export const getToken = () => token;
export const clearToken = () => { token = ''; try { sessionStorage.removeItem('cg_token'); } catch { /* ignore */ } };

async function req(path, { body, method = body ? 'POST' : 'GET' } = {}) {
  const isForm = body instanceof FormData;
  const res = await fetch(API + path, {
    method,
    headers: { ...(isForm ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body && !isForm ? JSON.stringify(body) : body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { details: data.details });
  return data;
}

export async function login(email, password) {
  const d = await req('/api/auth/login', { body: { email, password } });
  token = d.token;
  try { sessionStorage.setItem('cg_token', token); } catch { /* ignore */ }
  return d.user; // { role, name, teacherId }
}

const replace = (arr, next) => arr.splice(0, arr.length, ...next);

export async function fetchSlots() {
  if (API) {
    const d = await req('/api/bootstrap');
    replace(buildings, d.buildings); replace(rooms, d.rooms); replace(teachers, d.teachers); replace(courses, d.courses);
    return d.slots;
  }
  try {
    const saved = JSON.parse(localStorage.getItem('cg_tt') || 'null');
    if (saved?.slots && saved?.courses) { replace(courses, saved.courses); return saved.slots; }
  } catch { /* fall through to seed data */ }
  return structuredClone(initialSlots);
}

export function persistLocal(slots) {
  try { localStorage.setItem('cg_tt', JSON.stringify({ slots, courses })); } catch { /* ignore */ }
}
export function resetLocal() { try { localStorage.removeItem('cg_tt'); } catch { /* ignore */ } }

export const saveSlot = (slot) => (API ? req(`/api/timetable-slots/${slot.id}`, { method: 'PATCH', body: slot }) : Promise.resolve(slot));
export const uploadTimetable = (file, mode) => { const f = new FormData(); f.append('file', file); f.append('mode', mode); return req('/api/timetable/import', { body: f }); };
export const generateOnServer = () => req('/api/timetable/generate', { method: 'POST', body: {} });
export const reportAbsence = (teacherId, day) => (API ? req('/api/absences', { body: { teacherId, day } }) : Promise.resolve());
