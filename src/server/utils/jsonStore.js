import fs from 'fs';
import path from 'path';

const DATA_PATH = path.resolve(process.cwd(), 'data.json');

const INITIAL_DATA = {
  users: [],
  courses: [],
  rooms: [],
  timetableEntries: [],
  studentTimetables: [],
  messages: [],
};

class JsonStore {
  constructor() {
    this.dataPath = DATA_PATH;
    this.data = null;
    this.init();
  }

  init() {
    try {
      if (fs.existsSync(this.dataPath)) {
        const raw = fs.readFileSync(this.dataPath, 'utf8');
        this.data = JSON.parse(raw);
      } else {
        this.data = JSON.parse(JSON.stringify(INITIAL_DATA));
        this.save();
      }
    } catch (err) {
      console.warn('[JsonStore] Error reading data.json, initializing empty store:', err.message);
      this.data = JSON.parse(JSON.stringify(INITIAL_DATA));
      this.save();
    }
  }

  reload() {
    if (fs.existsSync(this.dataPath)) {
      try {
        this.data = JSON.parse(fs.readFileSync(this.dataPath, 'utf8'));
      } catch {
        // keep memory copy if transient read error
      }
    }
  }

  save() {
    try {
      fs.writeFileSync(this.dataPath, JSON.stringify(this.data, null, 2), 'utf8');
    } catch (err) {
      console.error('[JsonStore] Failed to write data.json:', err.message);
    }
  }

  getCollection(name) {
    this.reload();
    if (!this.data[name]) {
      this.data[name] = [];
    }
    return this.data[name];
  }

  find(collectionName, query = {}) {
    const list = this.getCollection(collectionName);
    return list.filter((item) => {
      for (const [key, val] of Object.entries(query)) {
        if (typeof val === 'object' && val !== null) {
          if ('$in' in val && Array.isArray(val.$in)) {
            if (!val.$in.includes(item[key])) return false;
            continue;
          }
          if ('$ne' in val) {
            if (item[key] === val.$ne) return false;
            continue;
          }
        }
        if (item[key] !== val) return false;
      }
      return true;
    });
  }

  findOne(collectionName, query = {}) {
    const results = this.find(collectionName, query);
    return results.length > 0 ? { ...results[0] } : null;
  }

  findById(collectionName, id) {
    return this.findOne(collectionName, { _id: String(id) });
  }

  create(collectionName, doc) {
    const list = this.getCollection(collectionName);
    const newDoc = {
      _id: doc._id || `${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...doc,
    };
    list.push(newDoc);
    this.save();
    return { ...newDoc };
  }

  findByIdAndUpdate(collectionName, id, updates) {
    const list = this.getCollection(collectionName);
    const idx = list.findIndex((item) => String(item._id) === String(id));
    if (idx === -1) return null;
    list[idx] = {
      ...list[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    this.save();
    return { ...list[idx] };
  }

  findByIdAndDelete(collectionName, id) {
    const list = this.getCollection(collectionName);
    const idx = list.findIndex((item) => String(item._id) === String(id));
    if (idx === -1) return null;
    const removed = list.splice(idx, 1)[0];
    this.save();
    return removed;
  }

  deleteMany(collectionName, query = {}) {
    const list = this.getCollection(collectionName);
    const remaining = list.filter((item) => {
      for (const [key, val] of Object.entries(query)) {
        if (item[key] === val) return false;
      }
      return true;
    });
    const deletedCount = list.length - remaining.length;
    this.data[collectionName] = remaining;
    this.save();
    return { deletedCount };
  }
}

const g = globalThis;
export const jsonStore = g._campusgridJsonStore || new JsonStore();
g._campusgridJsonStore = jsonStore;
