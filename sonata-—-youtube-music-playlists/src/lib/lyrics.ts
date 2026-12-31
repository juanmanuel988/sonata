import type {
  TargetTranslationLang,
  TranslatedLyricsData,
} from './lyricsTranslator';

export interface ParsedLrcLine {
  timeSeconds: number;
  text: string;
}

export interface LyricsRecord {
  id?: number;
  trackName: string;
  artistName: string;
  albumName?: string;
  duration?: number;
  instrumental: boolean;
  plainLyrics: string | null;
  syncedLyrics: ParsedLrcLine[];
  hasSynced: boolean;
  translations?: Partial<Record<TargetTranslationLang, TranslatedLyricsData>>;
}

export interface LyricsSearchQuery {
  title: string;
  artist: string;
  titleWithoutFeat: string;
  combined: string;
}

export interface LyricsFetchResult {
  primary: LyricsRecord | null;
  alternatives: LyricsRecord[];
  searchQuery: LyricsSearchQuery;
}

interface RawLrclibItem {
  id?: number;
  trackName?: string;
  name?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

export interface SavedLyricsEntry {
  storageKey: string;
  metaKey: string;
  trackTitle: string;
  trackArtist: string;
  record: LyricsRecord;
  pinned: boolean;
  savedAt: number;
}

const LRCLIB_BASE_URL = 'https://lrclib.net/api';
const LRCLIB_HEADERS: Record<string, string> = {
  'Lrclib-Client': 'Sonata/1.0 (https://sonata.app)',
};

const lyricsCache = new Map<string, LyricsFetchResult>();

const LYRICS_DB_NAME = 'sonata_lyrics_db';
const LYRICS_STORE_NAME = 'lyrics_v1';
const LYRICS_LS_FALLBACK_KEY = 'sonata_lyrics_saved_v1';

const LRC_TIMESTAMP_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

export function parseLrc(raw: string | null | undefined): ParsedLrcLine[] {
  if (!raw) return [];
  const lines = raw.split(/\r?\n/);
  const parsed: ParsedLrcLine[] = [];

  for (const rawLine of lines) {
    const timestamps: number[] = [];
    LRC_TIMESTAMP_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = LRC_TIMESTAMP_RE.exec(rawLine)) !== null) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fracRaw = match[3] ?? '0';
      const millis =
        fracRaw.length === 1
          ? Number(fracRaw) * 100
          : fracRaw.length === 2
          ? Number(fracRaw) * 10
          : Number(fracRaw.slice(0, 3));
      const total = minutes * 60 + seconds + millis / 1000;
      if (Number.isFinite(total)) {
        timestamps.push(total);
      }
    }

    if (timestamps.length === 0) continue;

    const text = rawLine.replace(LRC_TIMESTAMP_RE, '').trim();
    if (!text) continue;

    for (const timeSeconds of timestamps) {
      parsed.push({ timeSeconds, text });
    }
  }

  parsed.sort((a, b) => a.timeSeconds - b.timeSeconds);
  return parsed;
}

export function serializeRecordToLrc(record: LyricsRecord): string {
  if (record.hasSynced && record.syncedLyrics.length > 0) {
    const header = [
      `[ti:${record.trackName}]`,
      `[ar:${record.artistName}]`,
      record.albumName ? `[al:${record.albumName}]` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const body = record.syncedLyrics
      .map((line) => {
        const mins = Math.floor(line.timeSeconds / 60);
        const rem = line.timeSeconds - mins * 60;
        const secs = Math.floor(rem);
        const cs = Math.floor((rem - secs) * 100);
        const mm = String(mins).padStart(2, '0');
        const ss = String(secs).padStart(2, '0');
        const xx = String(cs).padStart(2, '0');
        return `[${mm}:${ss}.${xx}] ${line.text}`;
      })
      .join('\n');

    return `${header}\n${body}`.trim();
  }

  return record.plainLyrics?.trim() || '';
}

export function buildLyricsRecordFromText(params: {
  title: string;
  artist: string;
  rawText: string;
}): LyricsRecord {
  const trimmed = params.rawText.trim();
  const synced = parseLrc(trimmed);
  if (synced.length > 0) {
    return {
      trackName: params.title.trim() || 'Sin título',
      artistName: params.artist.trim() || 'Artista local',
      instrumental: false,
      plainLyrics: synced.map((l) => l.text).join('\n'),
      syncedLyrics: synced,
      hasSynced: true,
    };
  }

  return {
    trackName: params.title.trim() || 'Sin título',
    artistName: params.artist.trim() || 'Artista local',
    instrumental: false,
    plainLyrics: trimmed,
    syncedLyrics: [],
    hasSynced: false,
  };
}

function cleanArtistName(rawArtist: string): string {
  let artist = rawArtist.trim();
  if (!artist) return '';

  const lower = artist.toLowerCase();
  if (
    lower === 'archivo local' ||
    lower === 'local' ||
    lower === 'unknown artist' ||
    lower === 'artista desconocido' ||
    lower === 'youtube'
  ) {
    return '';
  }

  artist = artist
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\s+Official$/i, '')
    .replace(/\s+Oficial$/i, '');

  if (artist.length > 4 && /VEVO$/i.test(artist)) {
    artist = artist.replace(/VEVO$/i, '').trim();
  }

  return artist.trim();
}

function stripYouTubeNoise(rawTitle: string): string {
  let title = rawTitle.trim();

  // Strip file extension if local audio filename slipped into title
  title = title.replace(/\.(mp3|wav|ogg|m4a|flac|aac|opus|webm)$/i, '');

  // Remove common YouTube parenthetical/bracketed video qualifiers
  const noiseBracketRe =
    /\s*[\(\[](?:[^)\]]*(?:official|oficial|video|audio|lyric|lyrics|letra|visualizer|hd|4k|uhd|hq|mv|m\/v|live|en vivo|remaster|remastered|version|versión|explicit|clean|sub\s*español|subtitulado|cover|karaoke|instrumental|clip|session|sesión|acústico|acoustic\s*video)[^)\]]*)[\)\]]/gi;
  title = title.replace(noiseBracketRe, ' ');

  // Remove hashtags and trailing pipe suffixes like "| Sony Music" or "// ..."
  title = title
    .replace(/#[\p{L}\p{N}_-]+/gu, ' ')
    .replace(/\s+\|\s+.+$/, '')
    .replace(/\s+\/\/\s+.+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return title;
}

function stripFeaturedArtists(title: string): string {
  return title
    .replace(
      /\s*[\(\[]\s*(?:feat\.?|ft\.?|con|with|featuring)\s+[^)\]]+[\)\]]/gi,
      ' '
    )
    .replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.+$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function extractLyricsSearchMetadata(
  rawTitle: string,
  rawArtist: string
): LyricsSearchQuery {
  let artist = cleanArtistName(rawArtist);
  let title = stripYouTubeNoise(rawTitle);

  // If title is in "Artist - Track" format, split it cleanly
  const dashMatch = title.match(/^(.{2,60}?)\s+[-–—]\s+(.{2,})$/);
  if (dashMatch) {
    const candidateArtist = dashMatch[1].trim();
    const candidateTitle = dashMatch[2].trim();
    const artistLower = artist.toLowerCase();
    const candidateLower = candidateArtist.toLowerCase();

    if (
      !artist ||
      artistLower.includes(candidateLower) ||
      candidateLower.includes(artistLower) ||
      artist.split(/\s+/).length >= 3
    ) {
      artist = candidateArtist;
      title = candidateTitle;
    }
  }

  title = title.replace(/^["'«»]+|["'«»]+$/g, '').trim();
  const titleWithoutFeat = stripFeaturedArtists(title);
  const combined = [titleWithoutFeat || title, artist]
    .filter(Boolean)
    .join(' ')
    .trim();

  return {
    title: title || rawTitle.trim(),
    artist,
    titleWithoutFeat: titleWithoutFeat || title || rawTitle.trim(),
    combined,
  };
}

export function computeLyricsMetaKey(title: string, artist: string): string {
  const q = extractLyricsSearchMetadata(title, artist);
  return `${q.titleWithoutFeat.toLowerCase().trim()}::${q.artist
    .toLowerCase()
    .trim()}`;
}

// ==========================================
// Offline Persistent Lyrics Storage (IndexedDB + localStorage fallback)
// ==========================================

function openLyricsDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(LYRICS_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(LYRICS_STORE_NAME)) {
          const store = db.createObjectStore(LYRICS_STORE_NAME, {
            keyPath: 'storageKey',
          });
          store.createIndex('metaKey', 'metaKey', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readFallbackMap(): Record<string, SavedLyricsEntry> {
  try {
    const raw = window.localStorage.getItem(LYRICS_LS_FALLBACK_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, SavedLyricsEntry>;
  } catch {
    return {};
  }
}

function writeFallbackMap(map: Record<string, SavedLyricsEntry>): void {
  try {
    const entries = Object.values(map).sort((a, b) => b.savedAt - a.savedAt);
    // Keep localStorage fallback bounded to 80 most recent items
    const trimmed: Record<string, SavedLyricsEntry> = {};
    for (const entry of entries.slice(0, 80)) {
      trimmed[entry.storageKey] = entry;
    }
    window.localStorage.setItem(LYRICS_LS_FALLBACK_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}

export async function getSavedLyrics(
  storageKey: string,
  title: string,
  artist: string
): Promise<SavedLyricsEntry | null> {
  const metaKey = computeLyricsMetaKey(title, artist);
  const db = await openLyricsDb();

  if (db) {
    try {
      const exact = await new Promise<SavedLyricsEntry | null>((resolve) => {
        const tx = db.transaction(LYRICS_STORE_NAME, 'readonly');
        const store = tx.objectStore(LYRICS_STORE_NAME);
        const req = store.get(storageKey);
        req.onsuccess = () =>
          resolve((req.result as SavedLyricsEntry | undefined) ?? null);
        req.onerror = () => resolve(null);
      });
      if (exact) {
        db.close();
        return exact;
      }

      if (metaKey && metaKey !== '::') {
        const byMeta = await new Promise<SavedLyricsEntry | null>((resolve) => {
          const tx = db.transaction(LYRICS_STORE_NAME, 'readonly');
          const store = tx.objectStore(LYRICS_STORE_NAME);
          const idx = store.index('metaKey');
          const req = idx.getAll(metaKey);
          req.onsuccess = () => {
            const list = (req.result as SavedLyricsEntry[]) || [];
            if (list.length === 0) {
              resolve(null);
              return;
            }
            list.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.savedAt - a.savedAt);
            resolve(list[0]);
          };
          req.onerror = () => resolve(null);
        });
        db.close();
        if (byMeta) return byMeta;
      } else {
        db.close();
      }
    } catch {
      db.close();
    }
  }

  const fb = readFallbackMap();
  if (fb[storageKey]) return fb[storageKey];
  const metaMatch = Object.values(fb).find((e) => e.metaKey === metaKey);
  return metaMatch || null;
}

export async function saveLyricsOffline(params: {
  storageKey: string;
  trackTitle: string;
  trackArtist: string;
  record: LyricsRecord;
  pinned: boolean;
}): Promise<SavedLyricsEntry> {
  const entry: SavedLyricsEntry = {
    storageKey: params.storageKey,
    metaKey: computeLyricsMetaKey(params.trackTitle, params.trackArtist),
    trackTitle: params.trackTitle,
    trackArtist: params.trackArtist,
    record: params.record,
    pinned: params.pinned,
    savedAt: Date.now(),
  };

  lyricsCache.set(params.storageKey, {
    primary: params.record,
    alternatives: [params.record],
    searchQuery: extractLyricsSearchMetadata(
      params.trackTitle,
      params.trackArtist
    ),
  });

  const db = await openLyricsDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(LYRICS_STORE_NAME, 'readwrite');
        const store = tx.objectStore(LYRICS_STORE_NAME);
        store.put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  }

  const fb = readFallbackMap();
  fb[entry.storageKey] = entry;
  writeFallbackMap(fb);

  return entry;
}

export async function deleteSavedLyrics(storageKey: string): Promise<void> {
  lyricsCache.delete(storageKey);

  const db = await openLyricsDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(LYRICS_STORE_NAME, 'readwrite');
        tx.objectStore(LYRICS_STORE_NAME).delete(storageKey);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  }

  const fb = readFallbackMap();
  delete fb[storageKey];
  writeFallbackMap(fb);
}

export async function listAllSavedLyrics(): Promise<SavedLyricsEntry[]> {
  const db = await openLyricsDb();
  if (db) {
    try {
      const items = await new Promise<SavedLyricsEntry[]>((resolve) => {
        const tx = db.transaction(LYRICS_STORE_NAME, 'readonly');
        const req = tx.objectStore(LYRICS_STORE_NAME).getAll();
        req.onsuccess = () => resolve((req.result as SavedLyricsEntry[]) || []);
        req.onerror = () => resolve([]);
      });
      db.close();
      return items.sort(
        (a, b) => Number(b.pinned) - Number(a.pinned) || b.savedAt - a.savedAt
      );
    } catch {
      db.close();
    }
  }

  return Object.values(readFallbackMap()).sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.savedAt - a.savedAt
  );
}

function normalizeRecord(item: RawLrclibItem): LyricsRecord | null {
  const syncedLyrics = parseLrc(item.syncedLyrics);
  const plainLyrics = item.plainLyrics?.trim() || null;
  const instrumental = Boolean(item.instrumental);

  if (!instrumental && syncedLyrics.length === 0 && !plainLyrics) {
    return null;
  }

  return {
    id: item.id,
    trackName: (item.trackName || item.name || 'Sin título').trim(),
    artistName: (item.artistName || 'Artista desconocido').trim(),
    albumName: item.albumName?.trim() || undefined,
    duration: typeof item.duration === 'number' ? item.duration : undefined,
    instrumental,
    plainLyrics,
    syncedLyrics,
    hasSynced: syncedLyrics.length > 0,
  };
}

function scoreRecord(
  record: LyricsRecord,
  query: LyricsSearchQuery,
  durationSeconds?: number
): number {
  let score = 0;
  if (record.hasSynced) score += 60;
  else if (record.plainLyrics) score += 25;
  else if (record.instrumental) score += 10;

  if (durationSeconds && durationSeconds > 0 && record.duration) {
    const diff = Math.abs(durationSeconds - record.duration);
    if (diff <= 3) score += 40;
    else if (diff <= 10) score += 28;
    else if (diff <= 20) score += 12;
    else if (diff > 45) score -= 25;
  }

  const recTitle = record.trackName.toLowerCase();
  const qTitle = query.titleWithoutFeat.toLowerCase();
  if (recTitle === qTitle) score += 25;
  else if (recTitle.includes(qTitle) || qTitle.includes(recTitle)) score += 12;

  if (query.artist) {
    const recArtist = record.artistName.toLowerCase();
    const qArtist = query.artist.toLowerCase();
    if (recArtist === qArtist) score += 25;
    else if (recArtist.includes(qArtist) || qArtist.includes(recArtist)) {
      score += 12;
    }
  }

  return score;
}

function deduplicateRecords(records: LyricsRecord[]): LyricsRecord[] {
  const seen = new Set<string>();
  const out: LyricsRecord[] = [];
  for (const rec of records) {
    const key = rec.id
      ? `id:${rec.id}`
      : `${rec.trackName.toLowerCase()}::${rec.artistName.toLowerCase()}::${rec.hasSynced}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(rec);
  }
  return out;
}

async function fetchJson<T>(
  url: string,
  signal?: AbortSignal
): Promise<{ status: number; data: T | null }> {
  const response = await fetch(url, {
    method: 'GET',
    headers: LRCLIB_HEADERS,
    signal,
  });

  if (response.status === 404) {
    return { status: 404, data: null };
  }

  if (!response.ok) {
    throw new Error(`LRCLIB respondió con error (${response.status}).`);
  }

  const data = (await response.json()) as T;
  return { status: response.status, data };
}

export async function fetchLyricsForTrack(params: {
  cacheKey: string;
  title: string;
  artist: string;
  durationSeconds?: number;
  signal?: AbortSignal;
  forceRefresh?: boolean;
}): Promise<LyricsFetchResult & { fromOfflineCache?: boolean; isPinned?: boolean }> {
  const searchQuery = extractLyricsSearchMetadata(params.title, params.artist);

  if (!params.forceRefresh) {
    const memCached = lyricsCache.get(params.cacheKey);
    if (memCached?.primary) {
      const savedEntry = await getSavedLyrics(
        params.cacheKey,
        params.title,
        params.artist
      );
      return {
        ...memCached,
        fromOfflineCache: Boolean(savedEntry),
        isPinned: Boolean(savedEntry?.pinned),
      };
    }

    const saved = await getSavedLyrics(
      params.cacheKey,
      params.title,
      params.artist
    );
    if (saved) {
      const res: LyricsFetchResult & {
        fromOfflineCache?: boolean;
        isPinned?: boolean;
      } = {
        primary: saved.record,
        alternatives: [saved.record],
        searchQuery,
        fromOfflineCache: true,
        isPinned: saved.pinned,
      };
      lyricsCache.set(params.cacheKey, res);
      return res;
    }
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error(
      'Sin conexión a internet y esta canción aún no tiene una letra guardada.'
    );
  }

  const candidates: LyricsRecord[] = [];

  // 1. Exact endpoint when we have both artist and title
  if (searchQuery.title && searchQuery.artist) {
    const exactParams = new URLSearchParams({
      track_name: searchQuery.title,
      artist_name: searchQuery.artist,
    });
    if (params.durationSeconds && params.durationSeconds > 0) {
      exactParams.set('duration', String(Math.round(params.durationSeconds)));
    }
    try {
      const exactRes = await fetchJson<RawLrclibItem>(
        `${LRCLIB_BASE_URL}/get?${exactParams.toString()}`,
        params.signal
      );
      if (exactRes.data) {
        const rec = normalizeRecord(exactRes.data);
        if (rec) candidates.push(rec);
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw err;
    }
  }

  // 2. Structured search (track_name + artist_name) if no synced match yet
  if (
    !candidates.some((c) => c.hasSynced) &&
    searchQuery.title &&
    searchQuery.artist
  ) {
    const structuredParams = new URLSearchParams({
      track_name: searchQuery.titleWithoutFeat || searchQuery.title,
      artist_name: searchQuery.artist,
    });
    const res = await fetchJson<RawLrclibItem[]>(
      `${LRCLIB_BASE_URL}/search?${structuredParams.toString()}`,
      params.signal
    );
    if (Array.isArray(res.data)) {
      for (const item of res.data) {
        const rec = normalizeRecord(item);
        if (rec) candidates.push(rec);
      }
    }
  }

  // 3. Broad query fallback (`title artist` then `title` alone)
  if (candidates.length === 0 && searchQuery.combined) {
    const qParams = new URLSearchParams({ q: searchQuery.combined });
    const res = await fetchJson<RawLrclibItem[]>(
      `${LRCLIB_BASE_URL}/search?${qParams.toString()}`,
      params.signal
    );
    if (Array.isArray(res.data)) {
      for (const item of res.data) {
        const rec = normalizeRecord(item);
        if (rec) candidates.push(rec);
      }
    }
  }

  if (candidates.length === 0 && searchQuery.titleWithoutFeat) {
    const titleOnlyParams = new URLSearchParams({
      q: searchQuery.titleWithoutFeat,
    });
    const res = await fetchJson<RawLrclibItem[]>(
      `${LRCLIB_BASE_URL}/search?${titleOnlyParams.toString()}`,
      params.signal
    );
    if (Array.isArray(res.data)) {
      for (const item of res.data) {
        const rec = normalizeRecord(item);
        if (rec) candidates.push(rec);
      }
    }
  }

  const deduped = deduplicateRecords(candidates).sort(
    (a, b) =>
      scoreRecord(b, searchQuery, params.durationSeconds) -
      scoreRecord(a, searchQuery, params.durationSeconds)
  );

  const result: LyricsFetchResult & {
    fromOfflineCache?: boolean;
    isPinned?: boolean;
  } = {
    primary: deduped[0] ?? null,
    alternatives: deduped.slice(0, 8),
    searchQuery,
    fromOfflineCache: false,
    isPinned: false,
  };

  if (result.primary) {
    lyricsCache.set(params.cacheKey, result);
    // Auto-cache fetched lyric offline so future offline listens still have it
    saveLyricsOffline({
      storageKey: params.cacheKey,
      trackTitle: params.title,
      trackArtist: params.artist,
      record: result.primary,
      pinned: false,
    }).catch(() => {});
  }
  return result;
}

export async function searchLyricsManual(
  query: string,
  durationSeconds?: number,
  signal?: AbortSignal
): Promise<LyricsRecord[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const searchParams = new URLSearchParams({ q: trimmed });
  const res = await fetchJson<RawLrclibItem[]>(
    `${LRCLIB_BASE_URL}/search?${searchParams.toString()}`,
    signal
  );

  if (!Array.isArray(res.data)) return [];

  const parsedQuery = extractLyricsSearchMetadata(trimmed, '');
  const records = res.data
    .map(normalizeRecord)
    .filter((item): item is LyricsRecord => item !== null);

  return deduplicateRecords(records)
    .sort(
      (a, b) =>
        scoreRecord(b, parsedQuery, durationSeconds) -
        scoreRecord(a, parsedQuery, durationSeconds)
    )
    .slice(0, 10);
}
