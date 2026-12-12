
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
  const sessions = await read('sessions',store=>store.index('status').getAll('active'));
  return sessions.sort((a,b)=>Date.parse(b.startedAt)-Date.parse(a.startedAt))[0]||null;
}

export async function getCompletedSessions() {
  const sessions = await read('sessions',store=>store.index('status').getAll('completed'));
  return sessions.sort((a,b)=>Date.parse(b.startedAt)-Date.parse(a.startedAt));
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

// Delete only recovery settings, atomically; never touch workouts.
export async function deleteRecovery(date=null){
 if(date!==null&&!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error('Invalid recovery date.');
 const db=await openDatabase();
 return new Promise((resolve,reject)=>{
 const tx=db.transaction('settings','readwrite'),store=tx.objectStore('settings');
 const req=store.openCursor();
 req.onsuccess=()=>{const cursor=req.result;if(!cursor)return;const key=cursor.key;if(typeof key==='string'&&key.startsWith('recovery:')&&(date===null||key==='recovery:'+date))cursor.delete();cursor.continue();};
 tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||new Error('Recovery deletion failed.'));tx.onerror=()=>reject(tx.error);
 });
}

export async function deleteCardio(id){if(typeof id!=='string'||! /^[a-f0-9-]{36}$/.test(id))throw Error('Invalid cardio ID.');return write('settings',store=>store.delete('cardio:'+id));}

export async function deletePhysique(key){if(typeof key!=='string'||! /^(physique:\d{4}-\d{2}-\d{2}|photo:\d{4}-\d{2}-\d{2}:(front|side|back))$/.test(key))throw Error('Invalid physique key.');return write('settings',store=>store.delete(key));}

// Read and write under the same IndexedDB lock. A stale tab must never
// overwrite a newer set, create a second active workout, or revive a finish.
export async function commitActiveWorkout(next,previous=null){
 const db=await openDatabase();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('sessions','readwrite'),store=tx.objectStore('sessions');
  const read=previous?store.get(previous.id):store.index('status').get('active');
  let failure=null;
  const revision=(previous?.revision??0)+1;
  read.onsuccess=()=>{
   const latest=read.result;
   if(previous?(!latest||latest.status!=='active'||(latest.revision??0)!==(previous.revision??0)):!!latest){
    failure=Object.assign(new Error('This workout changed in another open STRYVEX tab. The latest version is now loaded; check the set before trying again.'),{code:'stale-workout'});
    tx.abort();return;
   }
   if(next)store.put({...next,revision});else store.delete(previous.id);
  };
  tx.oncomplete=()=>resolve(next?{...next,revision}:null);
  tx.onabort=()=>reject(failure??tx.error??Error('The workout could not be saved.'));
 });
}
