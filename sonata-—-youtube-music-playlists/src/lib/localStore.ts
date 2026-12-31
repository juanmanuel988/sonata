import { decodeAudioFromUrl } from './audioStudio';
import { LocalTrack } from './localAudio';
import { formatSeconds } from './youtube';

const DB_NAME = 'sonata_local_library_db';
const DB_VERSION = 1;
const TRACKS_STORE = 'tracks';
const PLAYLISTS_STORE = 'playlists';
const STATS_STORAGE_KEY = 'sonata_listening_stats_v1';

interface StoredLocalTrackRecord {
  id: string;
  title: string;
  artist: string;
  folderName: string;
  fileName: string;
  fileSizeBytes: number;
  durationSeconds: number;
  durationFormatted: string;
  bpm?: number;
  blob: Blob;
  savedAt: number;
}

export interface LocalPlaylist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  updatedAt: number;
}

function openLocalDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TRACKS_STORE)) {
        db.createObjectStore(TRACKS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(PLAYLISTS_STORE)) {
        db.createObjectStore(PLAYLISTS_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Error abriendo IndexedDB'));
  });
}

export async function saveLocalTracksToDb(
  entries: { track: LocalTrack; blob: Blob }[],
  replaceAll = false
): Promise<void> {
  if (entries.length === 0 && !replaceAll) return;
  try {
    const db = await openLocalDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TRACKS_STORE, 'readwrite');
      const store = tx.objectStore(TRACKS_STORE);
      if (replaceAll) {
        store.clear();
      }
      const now = Date.now();
      for (const { track, blob } of entries) {
        const rec: StoredLocalTrackRecord = {
          id: track.id,
          title: track.title,
          artist: track.artist,
          folderName: track.folderName,
          fileName: track.fileName,
          fileSizeBytes: track.fileSizeBytes,
          durationSeconds: track.durationSeconds,
          durationFormatted: track.durationFormatted,
          bpm: track.bpm,
          blob,
          savedAt: now,
        };
        store.put(rec);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore storage quota errors gracefully
  }
}

export async function saveSingleLocalTrackToDb(
  track: LocalTrack,
  blob: Blob
): Promise<void> {
  await saveLocalTracksToDb([{ track, blob }], false);
}

export async function loadSavedLocalTracksFromDb(): Promise<{
  tracks: LocalTrack[];
  folderName: string;
}> {
  try {
    const db = await openLocalDb();
    const records = await new Promise<StoredLocalTrackRecord[]>((resolve, reject) => {
      const tx = db.transaction(TRACKS_STORE, 'readonly');
      const store = tx.objectStore(TRACKS_STORE);
      const req = store.getAll();
      req.onsuccess = () =>
        resolve((req.result as StoredLocalTrackRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();

    if (records.length === 0) {
      return { tracks: [], folderName: '' };
    }

    records.sort((a, b) => b.savedAt - a.savedAt);
    const tracks: LocalTrack[] = records.map((rec) => {
      const objectUrl = URL.createObjectURL(rec.blob);
      const dur = rec.durationSeconds || 0;
      return {
        id: rec.id,
        title: rec.title,
        artist: rec.artist,
        folderName: rec.folderName,
        fileName: rec.fileName,
        fileSizeBytes: rec.fileSizeBytes,
        durationSeconds: dur,
        durationFormatted: rec.durationFormatted || (dur > 0 ? formatSeconds(dur) : '--:--'),
        objectUrl,
        bpm: rec.bpm,
        savedOffline: true,
      };
    });

    const folderName = tracks[0]?.folderName || 'Biblioteca offline';
    return { tracks, folderName };
  } catch {
    return { tracks: [], folderName: '' };
  }
}

export async function updateLocalTrackMetaInDb(
  id: string,
  patch: { title?: string; artist?: string; bpm?: number }
): Promise<void> {
  try {
    const db = await openLocalDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TRACKS_STORE, 'readwrite');
      const store = tx.objectStore(TRACKS_STORE);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const rec = getReq.result as StoredLocalTrackRecord | undefined;
        if (rec) {
          store.put({
            ...rec,
            ...(patch.title !== undefined ? { title: patch.title } : {}),
            ...(patch.artist !== undefined ? { artist: patch.artist } : {}),
            ...(patch.bpm !== undefined ? { bpm: patch.bpm } : {}),
          });
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function deleteLocalTrackFromDb(id: string): Promise<void> {
  try {
    const db = await openLocalDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TRACKS_STORE, 'readwrite');
      tx.objectStore(TRACKS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function clearSavedLocalTracksInDb(): Promise<void> {
  try {
    const db = await openLocalDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TRACKS_STORE, 'readwrite');
      tx.objectStore(TRACKS_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

// ==========================================
// OFFLINE LOCAL PLAYLISTS
// ==========================================
export async function listLocalPlaylistsFromDb(): Promise<LocalPlaylist[]> {
  try {
    const db = await openLocalDb();
    const rows = await new Promise<LocalPlaylist[]>((resolve, reject) => {
      const tx = db.transaction(PLAYLISTS_STORE, 'readonly');
      const req = tx.objectStore(PLAYLISTS_STORE).getAll();
      req.onsuccess = () => resolve((req.result as LocalPlaylist[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function saveLocalPlaylistToDb(pl: LocalPlaylist): Promise<void> {
  try {
    const db = await openLocalDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PLAYLISTS_STORE, 'readwrite');
      tx.objectStore(PLAYLISTS_STORE).put(pl);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function deleteLocalPlaylistFromDb(id: string): Promise<void> {
  try {
    const db = await openLocalDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PLAYLISTS_STORE, 'readwrite');
      tx.objectStore(PLAYLISTS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

// ==========================================
// AUTOMATIC OFFLINE BPM DETECTOR
// ==========================================
export function detectAudioBpmFromBuffer(buffer: AudioBuffer): number {
  const sr = buffer.sampleRate;
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;

  // Analyze up to 32 seconds from 10% into the track (to skip quiet intros)
  const startSample = Math.min(
    Math.floor(buffer.length * 0.1),
    Math.max(0, buffer.length - sr * 25)
  );
  const maxSamples = Math.min(buffer.length - startSample, sr * 32);
  if (maxSamples < sr * 4) return 110;

  // Envelope frame size ~23ms (~43 Hz energy rate)
  const hop = Math.max(256, Math.floor(sr / 43));
  const frameCount = Math.floor(maxSamples / hop);
  const energies = new Float32Array(frameCount);

  for (let f = 0; f < frameCount; f++) {
    let sum = 0;
    const base = startSample + f * hop;
    for (let i = 0; i < hop; i++) {
      const idx = base + i;
      const s = ch1 ? 0.5 * (ch0[idx] + ch1[idx]) : ch0[idx];
      sum += s * s;
    }
    energies[f] = Math.sqrt(sum / hop);
  }

  // Onset flux (positive energy increase)
  const flux = new Float32Array(frameCount);
  for (let f = 1; f < frameCount; f++) {
    const diff = energies[f] - energies[f - 1];
    flux[f] = diff > 0 ? diff : 0;
  }

  const envRate = sr / hop; // frames per second
  const minBpm = 68;
  const maxBpm = 172;
  let bestBpm = 115;
  let bestScore = -1;

  for (let bpm = minBpm; bpm <= maxBpm; bpm++) {
    const lag = (60 / bpm) * envRate;
    const intLag = Math.round(lag);
    if (intLag <= 1 || intLag >= frameCount / 2) continue;

    let corr = 0;
    let count = 0;
    for (let i = 0; i < frameCount - intLag; i++) {
      corr += flux[i] * flux[i + intLag];
      count++;
    }
    // Slight harmonic reinforcement at 2x lag
    const dblLag = intLag * 2;
    if (dblLag < frameCount - 2) {
      let dblCorr = 0;
      for (let i = 0; i < frameCount - dblLag; i++) {
        dblCorr += flux[i] * flux[i + dblLag];
      }
      corr += 0.35 * dblCorr;
    }

    const score = count > 0 ? corr / count : 0;
    if (score > bestScore) {
      bestScore = score;
      bestBpm = bpm;
    }
  }

  return bestBpm;
}

export async function detectAudioBpmFromUrl(url: string): Promise<number> {
  const buffer = await decodeAudioFromUrl(url);
  return detectAudioBpmFromBuffer(buffer);
}

// ==========================================
// LOCAL PRIVATE LISTENING STATS ("RESUMEN")
// ==========================================
export interface TrackStatEntry {
  key: string;
  title: string;
  artist: string;
  source: 'youtube' | 'local';
  videoId?: string;
  thumbnailUrl?: string;
  plays: number;
  listenSeconds: number;
  lastPlayedAt: number;
}

export interface DailyActivityPoint {
  date: string; // YYYY-MM-DD
  label: string;
  plays: number;
  listenSeconds: number;
}

export interface ListeningStatsSnapshot {
  totalPlays: number;
  totalListenSeconds: number;
  studioCreations: number;
  topTracks: TrackStatEntry[];
  topArtists: { artist: string; plays: number; listenSeconds: number }[];
  dailyActivity: DailyActivityPoint[];
  updatedAt: number;
}

interface RawStatsStore {
  totalPlays: number;
  totalListenSeconds: number;
  studioCreations: number;
  tracks: Record<string, TrackStatEntry>;
  dailyHistory: Record<string, { plays: number; seconds: number }>;
  updatedAt: number;
}

function getTodayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function notifyStatsUpdated(): void {
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sonata-stats-updated'));
    }
  } catch {
    // ignore
  }
}

function readRawStats(): RawStatsStore {
  try {
    const raw = window.localStorage.getItem(STATS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RawStatsStore>;
      return {
        totalPlays: Math.max(0, Number(parsed.totalPlays) || 0),
        totalListenSeconds: Math.max(0, Number(parsed.totalListenSeconds) || 0),
        studioCreations: Math.max(0, Number(parsed.studioCreations) || 0),
        tracks: parsed.tracks || {},
        dailyHistory: parsed.dailyHistory || {},
        updatedAt: Number(parsed.updatedAt) || Date.now(),
      };
    }
  } catch {
    // ignore
  }
  return {
    totalPlays: 0,
    totalListenSeconds: 0,
    studioCreations: 0,
    tracks: {},
    dailyHistory: {},
    updatedAt: Date.now(),
  };
}

function pruneDailyHistory(
  history: Record<string, { plays: number; seconds: number }>
): Record<string, { plays: number; seconds: number }> {
  const keys = Object.keys(history).sort();
  if (keys.length <= 90) return history;
  const keep = keys.slice(keys.length - 90);
  const next: Record<string, { plays: number; seconds: number }> = {};
  for (const k of keep) next[k] = history[k];
  return next;
}

function writeRawStats(store: RawStatsStore) {
  try {
    store.dailyHistory = pruneDailyHistory(store.dailyHistory || {});
    window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(store));
    notifyStatsUpdated();
  } catch {
    // ignore
  }
}

function normalizeStatArtist(artist: string): string {
  return (artist || '')
    .trim()
    .toLowerCase()
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\bvevo\b/gi, '')
    .replace(/\s+/g, ' ');
}

function makeTrackStatKey(t: {
  id: string;
  title: string;
  artist: string;
}): string {
  const title = (t.title || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const artist = normalizeStatArtist(t.artist);
  return title ? `${title}__${artist}` : t.id;
}

export function recordListeningPlay(track: {
  id: string;
  videoId?: string;
  thumbnailUrl?: string;
  title: string;
  artist: string;
  source?: 'youtube' | 'local';
}) {
  const store = readRawStats();
  const key = makeTrackStatKey(track);
  const existing = store.tracks[key] || {
    key,
    title: track.title,
    artist: track.artist,
    source: track.source || 'youtube',
    videoId: track.videoId,
    thumbnailUrl: track.thumbnailUrl,
    plays: 0,
    listenSeconds: 0,
    lastPlayedAt: Date.now(),
  };
  existing.plays += 1;
  existing.lastPlayedAt = Date.now();
  if (track.videoId) existing.videoId = track.videoId;
  if (track.thumbnailUrl) existing.thumbnailUrl = track.thumbnailUrl;
  store.tracks[key] = existing;
  store.totalPlays += 1;

  const today = getTodayKey();
  const day = store.dailyHistory[today] || { plays: 0, seconds: 0 };
  day.plays += 1;
  store.dailyHistory[today] = day;

  store.updatedAt = Date.now();
  writeRawStats(store);
}

export function recordListeningSeconds(
  track: {
    id: string;
    videoId?: string;
    thumbnailUrl?: string;
    title: string;
    artist: string;
    source?: 'youtube' | 'local';
  },
  deltaSec: number
) {
  if (!Number.isFinite(deltaSec) || deltaSec <= 0) return;
  const store = readRawStats();
  const key = makeTrackStatKey(track);
  const existing = store.tracks[key] || {
    key,
    title: track.title,
    artist: track.artist,
    source: track.source || 'youtube',
    videoId: track.videoId,
    thumbnailUrl: track.thumbnailUrl,
    plays: 1,
    listenSeconds: 0,
    lastPlayedAt: Date.now(),
  };
  existing.listenSeconds += deltaSec;
  existing.lastPlayedAt = Date.now();
  if (track.videoId) existing.videoId = track.videoId;
  if (track.thumbnailUrl) existing.thumbnailUrl = track.thumbnailUrl;
  store.tracks[key] = existing;
  store.totalListenSeconds += deltaSec;

  const today = getTodayKey();
  const day = store.dailyHistory[today] || { plays: 0, seconds: 0 };
  day.seconds += deltaSec;
  store.dailyHistory[today] = day;

  store.updatedAt = Date.now();
  writeRawStats(store);
}

export function recordStudioCreationEvent() {
  const store = readRawStats();
  store.studioCreations += 1;
  store.updatedAt = Date.now();
  writeRawStats(store);
}

export function getListeningStats(): ListeningStatsSnapshot {
  const store = readRawStats();
  // Merge any legacy keys that differ only by "- Topic" / spacing / casing
  const mergedMap = new Map<string, TrackStatEntry>();
  for (const rawEntry of Object.values(store.tracks)) {
    const normKey = makeTrackStatKey({
      id: rawEntry.key,
      title: rawEntry.title,
      artist: rawEntry.artist,
    });
    const prev = mergedMap.get(normKey);
    if (!prev) {
      mergedMap.set(normKey, { ...rawEntry, key: normKey });
    } else {
      mergedMap.set(normKey, {
        ...prev,
        plays: prev.plays + rawEntry.plays,
        listenSeconds: prev.listenSeconds + rawEntry.listenSeconds,
        lastPlayedAt: Math.max(prev.lastPlayedAt, rawEntry.lastPlayedAt),
        videoId: prev.videoId || rawEntry.videoId,
        thumbnailUrl: prev.thumbnailUrl || rawEntry.thumbnailUrl,
      });
    }
  }

  const entries = Array.from(mergedMap.values());
  const topTracks = [...entries]
    .sort((a, b) => b.plays - a.plays || b.listenSeconds - a.listenSeconds)
    .slice(0, 20);

  const artistMap = new Map<
    string,
    { artist: string; plays: number; listenSeconds: number }
  >();
  for (const item of entries) {
    const artistName = (item.artist || 'Desconocido')
      .replace(/\s*-\s*Topic$/i, '')
      .trim();
    if (artistName === 'Archivo local') continue;
    const prev = artistMap.get(artistName) || {
      artist: artistName,
      plays: 0,
      listenSeconds: 0,
    };
    prev.plays += item.plays;
    prev.listenSeconds += item.listenSeconds;
    artistMap.set(artistName, prev);
  }

  const topArtists = Array.from(artistMap.values())
    .sort((a, b) => b.plays - a.plays || b.listenSeconds - a.listenSeconds)
    .slice(0, 8);

  // Build last 7 days activity array
  const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const dailyActivity: DailyActivityPoint[] = [];
  const today = new Date();
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(d.getDate()).padStart(2, '0')}`;
    const bucket = store.dailyHistory[key] || { plays: 0, seconds: 0 };
    dailyActivity.push({
      date: key,
      label: dayNames[d.getDay()],
      plays: bucket.plays,
      listenSeconds: bucket.seconds,
    });
  }

  return {
    totalPlays: store.totalPlays,
    totalListenSeconds: store.totalListenSeconds,
    studioCreations: store.studioCreations,
    topTracks,
    topArtists,
    dailyActivity,
    updatedAt: store.updatedAt,
  };
}

export function getTrackPlayCountMap(): Map<string, number> {
  const map = new Map<string, number>();
  const snapshot = getListeningStats();
  for (const entry of snapshot.topTracks) {
    if (entry.videoId) map.set(`vid:${entry.videoId}`, entry.plays);
    map.set(entry.key, entry.plays);
  }
  // Include tracks beyond top 20 as well
  const store = readRawStats();
  for (const entry of Object.values(store.tracks)) {
    const normKey = makeTrackStatKey({
      id: entry.key,
      title: entry.title,
      artist: entry.artist,
    });
    const current = map.get(normKey) || 0;
    if (entry.plays > current) map.set(normKey, entry.plays);
    if (entry.videoId) {
      const vc = map.get(`vid:${entry.videoId}`) || 0;
      if (entry.plays > vc) map.set(`vid:${entry.videoId}`, entry.plays);
    }
  }
  return map;
}

export function resetListeningStats() {
  try {
    window.localStorage.removeItem(STATS_STORAGE_KEY);
    notifyStatsUpdated();
  } catch {
    // ignore
  }
}
