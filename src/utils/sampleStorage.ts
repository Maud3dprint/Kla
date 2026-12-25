import { CustomSampleId, CustomSampleMeta, SampleEffectPreset } from '../types/music';

const DB_NAME = 'klasynth_samples_db_v1';
const STORE_NAME = 'samples';

export interface StoredSampleRecord {
  id: CustomSampleId;
  index: number;
  name: string;
  durationSec: number;
  updatedAt: number;
  source: 'mic' | 'file';
  gain?: number;
  pitch?: number;
  effect?: SampleEffectPreset;
  blob: Blob;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB non disponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Erreur IndexedDB'));
  });
}

export async function saveStoredSample(record: StoredSampleRecord): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

export async function deleteStoredSample(id: CustomSampleId): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export async function loadAllStoredSamples(): Promise<StoredSampleRecord[]> {
  try {
    const db = await openDb();
    const rows = await new Promise<StoredSampleRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredSampleRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows;
  } catch {
    return [];
  }
}

export function recordToMeta(rec: StoredSampleRecord): CustomSampleMeta {
  return {
    id: rec.id,
    index: rec.index,
    name: rec.name,
    durationSec: rec.durationSec,
    updatedAt: rec.updatedAt,
    source: rec.source,
    gain: rec.gain ?? 100,
    pitch: rec.pitch ?? 1,
    effect: rec.effect ?? 'normal',
  };
}
