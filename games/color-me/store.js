// Color Me's colourings, kept on the device (IndexedDB: a page is too big
// for localStorage) -- each picture as it was left, to come back to.
const DB = 'pocket-arcade-color-me';
const STORE = 'pages';

let db = null;
function open() {
  db ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return db;
}

async function run(mode, fn) {
  const d = await open();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req.result);
    t.onerror = () => reject(t.error);
  });
}

// (Never in the way: without storage, a picture just starts blank.)
export const loadPage = (key) => run('readonly', (s) => s.get(key)).catch(() => null);
export const savePage = (key, rec) => run('readwrite', (s) => s.put(rec, key)).catch(() => {});
export const dropPage = (key) => run('readwrite', (s) => s.delete(key)).catch(() => {});
