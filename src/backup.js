import { validatePhysique, validatePhoto, MAX_PHOTOS } from './physique.js';
import { validateCardio } from './cardio.js';
import { validateRecovery } from './recovery.js';
import {
  openDatabase,
  exportData,
  getActiveSession,
  saveSetting,
} from './db.js';

function isValidDate(value) {
  return typeof value === 'string' &&
    Number.isFinite(Date.parse(value));
}

function isObject(value) {
  return value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value);
}

function validateSession(session) {
  if (
    !isObject(session) ||
    typeof session.id !== 'string' ||
    !session.id ||
    typeof session.name !== 'string' ||
    typeof session.workoutId !== 'string' ||
    !['active', 'completed'].includes(session.status) ||
    !isValidDate(session.startedAt) ||
    !Array.isArray(session.exercises)
  ) {
    throw new Error(
      'The backup contains an invalid workout.'
    );
  }

  if (
    session.status === 'completed' &&
    (
      !isValidDate(session.completedAt) ||
      Date.parse(session.completedAt) <
      Date.parse(session.startedAt)
    )
  ) {
    throw new Error(
      'The backup contains an invalid workout date.'
    );
  }

  for (const exercise of session.exercises) {
    if (
      !isObject(exercise) ||
      typeof exercise.id !== 'string' ||
      typeof exercise.name !== 'string' ||
      !Array.isArray(exercise.logs)
    ) {
      throw new Error(
        'The backup contains an invalid exercise.'
      );
    }

    for (const set of exercise.logs) {
      if (
        !isObject(set) ||
        typeof set.completed !== 'boolean'
      ) {
        throw new Error(
          'The backup contains an invalid set.'
        );
      }

      if (set.rir != null && (!Number.isInteger(set.rir) || set.rir < 0 || set.rir > 5 || !set.completed || exercise.unit === 'seconds')) throw new Error('Invalid RIR in backup.');

      if (
        set.weight !== null &&
        (
          !Number.isFinite(set.weight) ||
          set.weight < 0 ||
          set.weight > 52.5
        )
      ) {
        throw new Error(
          'The backup contains an invalid weight.'
        );
      }

      if (
        set.reps !== null &&
        (
          !Number.isInteger(set.reps) ||
          set.reps <= 0
        )
      ) {
        throw new Error(
          'The backup contains invalid repetitions.'
        );
      }

      if (
        set.completed &&
        (
          set.reps === null ||
          (
            exercise.weightMode !== 'bodyweight' &&
            set.weight === null
          )
        )
      ) {
        throw new Error(
          'A completed set is missing training data.'
        );
      }
    }
  }
}

export function validateBackup(data) {
  if (
    !isObject(data) ||
    data.app !== 'FORGE' ||
    data.version !== 1 ||
    !Array.isArray(data.sessions) ||
    !Array.isArray(data.settings)
  ) {
    throw new Error(
      'This is not a compatible STRYVEX backup.'
    );
  }

  const ids = new Set();

  for (const session of data.sessions) {
    validateSession(session);

    if (ids.has(session.id)) {
      throw new Error(
        'The backup contains duplicate workout IDs.'
      );
    }

    ids.add(session.id);
  }

  const settingKeys = new Set();
  for (const setting of data.settings) {
    if (
      !isObject(setting) ||
      typeof setting.key !== 'string' ||
      !setting.key ||
      !('value' in setting)
    ) {
      throw new Error(
        'The backup contains invalid settings.'
      );
    }
    if(settingKeys.has(setting.key))throw Error('The backup contains duplicate setting keys.');
    settingKeys.add(setting.key);
  }

  for (const setting of data.settings) if (setting.key.startsWith('recovery:')) {
    if (!/^recovery:\d{4}-\d{2}-\d{2}$/.test(setting.key)) throw new Error('Invalid recovery date.');
    const date=setting.key.slice(9);
    if(!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Invalid recovery date.');
    validateRecovery(setting.value);
  }
  for(const setting of data.settings)if(setting.key.startsWith('cardio:')){if(!/^cardio:[a-f0-9-]{36}$/.test(setting.key))throw Error('Invalid cardio ID.');validateCardio(setting.value);}
  let photoCount=0;
  for(const setting of data.settings){
    if(setting.key.startsWith('physique:')){const v=validatePhysique(setting.value);if(setting.key!=='physique:'+v.date)throw Error('Invalid physique key.');}
    if(setting.key.startsWith('photo:')){const v=validatePhoto(setting.value);if(setting.key!=='photo:'+v.date+':'+v.angle)throw Error('Invalid photo key.');if(++photoCount>MAX_PHOTOS)throw Error('Too many photos in backup.');}
  }
  return data;
}

export async function downloadBackup() {
  const data = await exportData();

  const blob = new Blob(
    [JSON.stringify(data, null, 2)],
    { type: 'application/json' }
  );

  const date = new Date()
    .toISOString()
    .slice(0, 10);

  const filename =
    `STRYVEX-backup-${date}.json`;

  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);

  link.click();
  link.remove();

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60000);

  await saveSetting(
    'lastBackup',
    new Date().toISOString()
  );

  return {
    filename,
    workouts: data.sessions.filter(
      session => session.status === 'completed'
    ).length,
  };
}

export async function readBackupFile(file) {
  if (!file) {
    throw new Error(
      'Select a backup file first.'
    );
  }

  if (file.size > 25 * 1024 * 1024) {
    throw new Error(
      'The backup file is too large.'
    );
  }

  let data;

  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error(
      'The selected file is not valid JSON.'
    );
  }

  return validateBackup(data);
}

export async function restoreBackup(data) {
  validateBackup(data);

  const active = await getActiveSession();

  if (active) {
    throw new Error(
      'Finish or discard your active workout before restoring a backup.'
    );
  }

  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      ['sessions', 'settings'],
      'readwrite'
    );

    const sessions =
      transaction.objectStore('sessions');

    const settings =
      transaction.objectStore('settings');

    const result = {
      imported: 0,
      skipped: 0,
      activeSkipped: 0,
      settingsImported: 0,
    };

    let failure = null;

    transaction.oncomplete = () => {
      resolve(result);
    };

    transaction.onerror = () => {
      reject(
        failure ||
        transaction.error ||
        new Error('Backup restoration failed.')
      );
    };

    transaction.onabort = () => {
      reject(
        failure ||
        transaction.error ||
        new Error('Backup restoration cancelled.')
      );
    };

    const activeRequest = sessions
      .index('status')
      .get('active');

    activeRequest.onsuccess = () => {
      if (activeRequest.result) {
        failure = new Error(
          'An active workout must be finished first.'
        );

        transaction.abort();
        return;
      }

      const keysRequest=settings.getAllKeys();
      keysRequest.onsuccess=()=>{
        const keys=new Set(keysRequest.result.filter(k=>typeof k==='string'&&k.startsWith('photo:')));
        for(const setting of data.settings)if(setting.key.startsWith('photo:'))keys.add(setting.key);
        if(keys.size>MAX_PHOTOS){failure=Error('Restoring would exceed the photo limit. Remove old photos first.');transaction.abort();return;}
      };
      for (const session of data.sessions) {
        if (session.status !== 'completed') {
          result.activeSkipped++;
          continue;
        }

        const request = sessions.get(session.id);

        request.onsuccess = () => {
          if (request.result !== undefined) {
            result.skipped++;
            return;
          }

          sessions.add(session);
          result.imported++;
        };
      }

      for (const setting of data.settings) {
        if (setting.key === 'lastBackup') {
          continue;
        }

        const request = settings.get(setting.key);

        request.onsuccess = () => {
          if (request.result === undefined) {
            settings.put(setting);
            result.settingsImported++;
          }
        };
      }

      settings.put({
        key: 'lastRestore',
        value: new Date().toISOString(),
      });
    };
  });
}
