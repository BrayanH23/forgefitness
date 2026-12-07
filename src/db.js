
const DB_NAME = 'forge-fitness';
const DB_VERSION = 1;

let dbPromise = null;

export function openDatabase() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(
      DB_NAME,
      DB_VERSION
    );

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains('sessions')) {
        const sessions = db.createObjectStore(
          'sessions',
          { keyPath: 'id' }
        );

        sessions.createIndex(
          'status',
          'status',
          { unique: false }
        );

        sessions.createIndex(
          'startedAt',
          'startedAt',
          { unique: false }
        );
      }

      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore(
          'settings',
          { keyPath: 'key' }
        );
      }
    };

    request.onsuccess = () => {
      const db = request.result;

      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };

      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };

    request.onblocked = () => {
      console.warn(
        'Database upgrade blocked by another tab.'
      );
    };
  });

  return dbPromise;
}

async function read(storeName, operation) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      storeName,
      'readonly'
    );

    const store = transaction.objectStore(
      storeName
    );

    const request = operation(store);

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error);
    };

    transaction.onabort = () => {
      reject(transaction.error);
    };
  });
}

async function write(storeName, operation) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      storeName,
      'readwrite'
    );

    const store = transaction.objectStore(
      storeName
    );

    const request = operation(store);

    transaction.oncomplete = () => {
      resolve(request.result);
    };

    transaction.onerror = () => {
      reject(transaction.error);
    };

    transaction.onabort = () => {
      reject(
        transaction.error ||
        new Error('Database transaction aborted.')
      );
    };
  });
}

export async function saveSession(session) {
  const record = {
    ...session,
    updatedAt: new Date().toISOString(),
  };

  await write(
    'sessions',
    store => store.put(record)
  );

  return record;
}

export async function getSession(id) {
  return read(
    'sessions',
    store => store.get(id)
  );
}

export async function getAllSessions() {
  const sessions = await read(
    'sessions',
    store => store.getAll()
  );

  return sessions.sort(
    (a, b) =>
      new Date(b.startedAt) -
      new Date(a.startedAt)
  );
}

export async function getActiveSession() {
  const sessions = await getAllSessions();

  return sessions.find(
    session => session.status === 'active'
  ) || null;
}

export async function getCompletedSessions() {
  const sessions = await getAllSessions();

  return sessions.filter(
    session => session.status === 'completed'
  );
}

export async function deleteSession(id) {
  return write(
    'sessions',
    store => store.delete(id)
  );
}

export async function saveSetting(key, value) {
  return write(
    'settings',
    store => store.put({ key, value })
  );
}

export async function getSetting(
  key,
  fallback = null
) {
  const setting = await read(
    'settings',
    store => store.get(key)
  );

  return setting ? setting.value : fallback;
}

export async function getAllSettings() {
  return read(
    'settings',
    store => store.getAll()
  );
}

export async function exportData() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      ['sessions', 'settings'],
      'readonly'
    );

    const sessions = transaction
      .objectStore('sessions')
      .getAll();

    const settings = transaction
      .objectStore('settings')
      .getAll();

    transaction.oncomplete = () => {
      resolve({
        app: 'FORGE',
        version: DB_VERSION,
        exportedAt: new Date().toISOString(),
        sessions: sessions.result,
        settings: settings.result,
      });
    };

    transaction.onerror = () => {
      reject(transaction.error);
    };

    transaction.onabort = () => {
      reject(transaction.error);
    };
  });
}
