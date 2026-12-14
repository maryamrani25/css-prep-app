// Local database (IndexedDB). Everything is saved on the device first,
// so the app works fully offline. Each record carries:
//   _u     — last-updated time (ms), used to resolve sync conflicts
//   _dirty — 1 if not yet uploaded to the cloud
const DB_NAME = 'css-prep';
// v1 = Stage 1; v2 = M1; v3 = M2; v4 = UI update (chats, feed). Upgrades only ADD stores; existing data is never touched.
const DB_VERSION = 4;
export const STORES = ['progress', 'sessions', 'plans', 'notes', 'meta',
  'attempts', 'answers', 'mocks', 'vocab', 'news', 'library', 'papers', 'bookmarks', 'chats', 'feed'];

let dbp = null;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

function tx(store, mode, fn) {
  return open().then(db => new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const st = t.objectStore(store);
    let out;
    Promise.resolve(fn(st)).then(v => { out = v; });
    t.oncomplete = () => res(out);
    t.onerror = () => rej(t.error);
  }));
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export const db = {
  get: (store, id) => tx(store, 'readonly', st => req(st.get(id))),
  all: (store) => tx(store, 'readonly', st => req(st.getAll())),
  // Local change: stamp time + mark for upload
  put: (store, rec) => {
    const r = { ...rec, _u: Date.now(), _dirty: 1 };
    return tx(store, 'readwrite', st => req(st.put(r))).then(() => { db.onChange && db.onChange(store); return r; });
  },
  // Write from sync / import (keeps the given timestamp)
  putRaw: (store, rec) => tx(store, 'readwrite', st => req(st.put(rec))),
  del: (store, id) => tx(store, 'readwrite', st => req(st.delete(id))),
  clearAll: async () => { for (const s of STORES) await tx(s, 'readwrite', st => req(st.clear())); },
  onChange: null,
};

// Ask the browser not to auto-delete our data when storage is low.
export async function requestPersistence() {
  try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) {}
  return false;
}
