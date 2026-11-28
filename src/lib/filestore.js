/* Keeps a copy of every imported timetable file in the browser (IndexedDB),
   so the original document — exactly as the department sent it — stays attached
   to the timetable it produced. Falls back to in-memory when IndexedDB is
   unavailable (private mode, older browsers).                                */

const DB = 'campusgrid.files';
const STORE = 'files';
const VERSION = 1;
export const MAX_BYTES = 12 * 1024 * 1024;      // per file
export const MAX_TOTAL = 40 * 1024 * 1024;      // whole shelf

const memory = new Map();

const openDb = () => new Promise((resolve, reject) => {
  if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
  const req = indexedDB.open(DB, VERSION);
  req.onupgradeneeded = () => {
    const db = req.result;
    if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
  };
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error || new Error('IndexedDB blocked'));
});

const tx = async (mode, fn) => {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const store = t.objectStore(STORE);
    const out = fn(store);
    t.oncomplete = () => resolve(out?.result ?? out);
    t.onerror = () => reject(t.error);
  });
};

export async function saveFile(file, meta = {}) {
  const record = {
    id: `${Date.now()}-${file.name}`,
    name: file.name,
    type: file.type || '',
    size: file.size,
    at: new Date().toISOString(),
    blob: file.slice(0, file.size, file.type),
    ...meta,
  };
  if (file.size > MAX_BYTES) { memory.set(record.id, record); return { ...record, memory: true, oversized: true }; }
  try {
    await tx('readwrite', (s) => s.put(record));
    return record;
  } catch {
    memory.set(record.id, record);
    return { ...record, memory: true };
  }
}

export async function listFiles() {
  try {
    const rows = await tx('readonly', (s) => s.getAll());
    return [...(rows || []), ...[...memory.values()]].sort((a, b) => (a.at < b.at ? 1 : -1));
  } catch {
    return [...memory.values()].sort((a, b) => (a.at < b.at ? 1 : -1));
  }
}

export async function getFileBlob(id) {
  try {
    const rec = await tx('readonly', (s) => s.get(id));
    if (rec?.blob) return rec.blob;
  } catch { /* fall through to memory */ }
  return memory.get(id)?.blob ?? null;
}

export async function deleteFile(id) {
  memory.delete(id);
  try { await tx('readwrite', (s) => s.delete(id)); } catch { /* memory only */ }
}

export async function clearFiles() {
  memory.clear();
  try { await tx('readwrite', (s) => s.clear()); } catch { /* memory only */ }
}

export const totalSize = (files) => files.reduce((a, f) => a + (f.size || 0), 0);
export const humanSize = (bytes = 0) => {
  if (!bytes) return '0 KB';
  if (bytes > 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
};
