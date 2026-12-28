/** All saved data lives in this phone's IndexedDB and goes through this file. */
import { log } from './log.js';

const DATABASE = 'duit-bulan';
const SCHEMA_VERSION = 2;
const SETTINGS = 'settings'; // For this phone only, so never in a backup.
const COLLECTIONS = Object.freeze(['months', 'bills', 'entries']);

const asPromise = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

const whenDone = (transaction) => new Promise((resolve, reject) => {
  transaction.oncomplete = () => resolve();
  transaction.onerror = () => reject(transaction.error);
  transaction.onabort = () => reject(transaction.error);
});

/** Each step runs once, on phones that last had an older version. Never change a step that is released. */
function upgradeSchema(database, oldVersion) {
  if (oldVersion < 1) {
    database.createObjectStore('months', { keyPath: 'id' });
    database.createObjectStore('bills', { keyPath: 'id' });
    database.createObjectStore('entries', { keyPath: 'id' }).createIndex('monthId', 'monthId');
  }
  if (oldVersion < 2) database.createObjectStore(SETTINGS);
}

/** The two kinds of change that apply() takes. */
export const put = (collection, record) => ({ collection, record });
export const drop = (collection, removedId) => ({ collection, removedId });

export class Store {
  #database;
  #watchers = new Set();
  #otherTabs = new BroadcastChannel(DATABASE);

  constructor(database) {
    this.#database = database;
    this.#otherTabs.onmessage = () => this.#refresh();
    // Lets a newer version of the app in another tab upgrade the database.
    database.onversionchange = () => database.close();
  }

  static async connect() {
    const request = indexedDB.open(DATABASE, SCHEMA_VERSION);
    request.onupgradeneeded = ({ oldVersion }) => upgradeSchema(request.result, oldVersion);
    return new Store(await asPromise(request));
  }

  newId() {
    return crypto.randomUUID();
  }

  watchMonths(onRecords, onError) {
    return this.#watch(() => this.#readAll('months'), onRecords, onError);
  }

  watchBills(onRecords, onError) {
    return this.#watch(() => this.#readAll('bills'), onRecords, onError);
  }

  watchEntries(monthId, onRecords, onError) {
    return this.#watch(() => this.listEntries(monthId), onRecords, onError);
  }

  listEntries(monthId = null) {
    const entries = this.#database.transaction('entries').objectStore('entries');
    return asPromise(monthId ? entries.index('monthId').getAll(monthId) : entries.getAll());
  }

  /** Makes all changes in one transaction: either every one is saved or none is. */
  apply(changes) {
    const collections = [...new Set(changes.map((change) => change.collection))];
    return this.#write(collections, (stores) => {
      for (const { collection, record, removedId } of changes) {
        if (record) stores(collection).put(record);
        else stores(collection).delete(removedId);
      }
    });
  }

  async readEverything() {
    const lists = await Promise.all(COLLECTIONS.map((collection) => this.#readAll(collection)));
    return Object.fromEntries(COLLECTIONS.map((collection, i) => [collection, lists[i]]));
  }

  /** Swaps all saved data in one transaction. */
  replaceEverything(data) {
    return this.#write(COLLECTIONS, (stores) => {
      for (const collection of COLLECTIONS) {
        stores(collection).clear();
        for (const record of data[collection]) stores(collection).put(record);
      }
    });
  }

  async readSetting(name) {
    return (await asPromise(this.#database.transaction(SETTINGS).objectStore(SETTINGS).get(name))) ?? null;
  }

  saveSetting(name, value) {
    return this.#write([SETTINGS], (stores) => stores(SETTINGS).put(value, name));
  }

  eraseEverything() {
    const all = [...COLLECTIONS, SETTINGS];
    return this.#write(all, (stores) => all.forEach((collection) => stores(collection).clear()));
  }

  #readAll(collection) {
    return asPromise(this.#database.transaction(collection).objectStore(collection).getAll());
  }

  async #write(collections, change) {
    try {
      const transaction = this.#database.transaction(collections, 'readwrite', { durability: 'strict' });
      const done = whenDone(transaction);
      change((collection) => transaction.objectStore(collection));
      await done;
    } catch (error) {
      log.error('write_failed', error, { collections: collections.join() });
      throw error;
    }
    this.#refresh();
    this.#otherTabs.postMessage('changed');
  }

  #watch(read, onRecords, onError) {
    let isActive = true;
    let latestRead = 0;
    const update = async () => {
      const thisRead = ++latestRead;
      try {
        const records = await read();
        if (isActive && thisRead === latestRead) onRecords(records);
      } catch (error) {
        log.error('read_failed', error);
        if (isActive) onError(error);
      }
    };
    this.#watchers.add(update);
    update();
    return () => {
      isActive = false;
      this.#watchers.delete(update);
    };
  }

  #refresh() {
    this.#watchers.forEach((update) => update());
  }
}
