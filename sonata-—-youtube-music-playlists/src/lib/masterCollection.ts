import { PlaylistTrack } from './youtube';

export interface MasterCollectionSnapshot {
  userId: string;
  tracks: PlaylistTrack[];
  updatedAt: string;
  sourcePlaylistsCount: number;
}

const DB_NAME = 'sonata_master_collection_db';
const DB_VERSION = 1;
const STORE_NAME = 'snapshots';

function getKey(userId?: string | null): string {
  return `master_${userId || 'guest'}`;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadMasterCollection(
  userId?: string | null
): Promise<MasterCollectionSnapshot | null> {
  try {
    if (typeof window === 'undefined' || !window.indexedDB) return null;
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(getKey(userId));
      req.onsuccess = () => {
        const res = req.result as MasterCollectionSnapshot | undefined;
        if (res && Array.isArray(res.tracks)) {
          resolve(res);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function saveMasterCollection(
  userId: string | null | undefined,
  snapshot: MasterCollectionSnapshot
): Promise<void> {
  try {
    if (typeof window === 'undefined' || !window.indexedDB) return;
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(snapshot, getKey(userId));
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    // ignore IndexedDB quota errors
  }
}

export function mergeTracksIntoMaster(
  existingTracks: PlaylistTrack[],
  incomingTracks: PlaylistTrack[],
  mode: 'replace' | 'merge'
): { tracks: PlaylistTrack[]; addedCount: number } {
  const seen = new Set<string>();
  const merged: PlaylistTrack[] = [];

  if (mode === 'merge') {
    for (const t of existingTracks) {
      if (!t.videoId || t.isUnavailable || seen.has(t.videoId)) continue;
      seen.add(t.videoId);
      merged.push({
        ...t,
        id: `master_${t.videoId}`,
        position: merged.length,
      });
    }
  }

  let addedCount = 0;
  for (const t of incomingTracks) {
    if (!t.videoId || t.isUnavailable || seen.has(t.videoId)) continue;
    seen.add(t.videoId);
    merged.push({
      ...t,
      id: `master_${t.videoId}`,
      position: merged.length,
    });
    addedCount += 1;
  }

  return { tracks: merged, addedCount };
}
