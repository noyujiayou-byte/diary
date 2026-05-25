const DB = {
  db: null,
  DB_NAME: 'diary-db',
  STORE_NAME: 'entries',
  META_STORE: 'meta',

  async init() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(this.DB_NAME, 1);
      req.onupgradeneeded = e => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(this.STORE_NAME)) {
          const store = db.createObjectStore(this.STORE_NAME, { keyPath: 'id' });
          store.createIndex('date', 'date', { unique: false });
        }
        if (!db.objectStoreNames.contains(this.META_STORE)) {
          db.createObjectStore(this.META_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = e => { this.db = e.target.result; resolve(); };
      req.onerror = e => reject(e.target.error);
    });
  },

  _tx(storeName, mode) {
    const tx = this.db.transaction(storeName, mode);
    return tx.objectStore(storeName);
  },

  async saveEntry(entry) {
    return new Promise((resolve, reject) => {
      const store = this._tx(this.STORE_NAME, 'readwrite');
      const req = store.put(entry);
      req.onsuccess = () => resolve();
      req.onerror = e => reject(e.target.error);
    });
  },

  async getEntry(id) {
    return new Promise((resolve, reject) => {
      const store = this._tx(this.STORE_NAME, 'readonly');
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = e => reject(e.target.error);
    });
  },

  async deleteEntry(id) {
    return new Promise((resolve, reject) => {
      const store = this._tx(this.STORE_NAME, 'readwrite');
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = e => reject(e.target.error);
    });
  },

  async getAllEntries() {
    return new Promise((resolve, reject) => {
      const store = this._tx(this.STORE_NAME, 'readonly');
      const req = store.getAll();
      req.onsuccess = () => {
        const entries = req.result || [];
        entries.sort((a, b) => b.date - a.date);
        resolve(entries);
      };
      req.onerror = e => reject(e.target.error);
    });
  },

  async clearAll() {
    return new Promise((resolve, reject) => {
      const store = this._tx(this.STORE_NAME, 'readwrite');
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = e => reject(e.target.error);
    });
  },

  async setMeta(key, value) {
    return new Promise((resolve, reject) => {
      const store = this._tx(this.META_STORE, 'readwrite');
      const req = store.put({ key, value });
      req.onsuccess = () => resolve();
      req.onerror = e => reject(e.target.error);
    });
  },

  async getMeta(key) {
    return new Promise((resolve, reject) => {
      const store = this._tx(this.META_STORE, 'readonly');
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result ? req.result.value : null);
      req.onerror = e => reject(e.target.error);
    });
  }
};
