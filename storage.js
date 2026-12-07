import { normalize, presetSettings } from './settings.js';

const scope = `metronome:${new URL('.', document.baseURI).pathname}`;

export function readSettings() {
  try {
    return normalize(JSON.parse(localStorage.getItem(scope)));
  } catch {
    return normalize();
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(scope, JSON.stringify(settings));
  } catch {
    return false;
  }
  return true;
}

let connection;

function openPresets() {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(scope, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('presets', { keyPath: 'id', autoIncrement: true });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

async function transact(mode, operation) {
  const db = await openPresets();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('presets', mode);
    const request = operation(transaction.objectStore('presets'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function listPresets() {
  const entries = await transact('readonly', (store) => store.getAll());
  return entries.filter((entry) => Number.isSafeInteger(entry?.id) && typeof entry?.name === 'string')
    .map(({ id, name, settings }) => ({ id, name: name.slice(0, 60), settings: presetSettings(settings) }));
}

export function savePreset(name, settings) {
  return transact('readwrite', (store) => store.add({ name, settings: presetSettings(settings) }));
}

export function renamePreset(id, name) {
  return transact('readwrite', (store) => {
    const request = store.get(id);
    request.onsuccess = () => {
      const preset = request.result;
      if (!preset) {
        store.transaction.abort();
        return;
      }
      store.put({ id, name, settings: presetSettings(preset.settings) });
    };
    return request;
  });
}

export function deletePreset(id) {
  return transact('readwrite', (store) => store.delete(id));
}
