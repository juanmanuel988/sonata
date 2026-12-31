import type { PlayableTrack } from '../components/YouTubePlayerBar';

export interface LocalYouTubeTrack {
  id: string;
  videoId: string;
  title: string;
  artist: string;
  thumbnailUrl: string;
  durationSeconds: number;
  durationFormatted: string;
  addedAt: number;
}

export interface LocalYouTubePlaylist {
  id: string;
  name: string;
  tracks: LocalYouTubeTrack[];
  createdAt: number;
  updatedAt: number;
}

const STORAGE_KEY = 'sonata_local_yt_playlists_v1';
const CHANGE_EVENT = 'sonata-local-yt-playlists-changed';
const DEFAULT_PLAYLIST_ID = 'default_local_yt';

function createDefaultPlaylist(): LocalYouTubePlaylist {
  const now = Date.now();
  return {
    id: DEFAULT_PLAYLIST_ID,
    name: 'Mi playlist YouTube local',
    tracks: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function parseYouTubeVideoId(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const normalized = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const url = new URL(normalized);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');

    if (host === 'youtu.be') {
      const candidate = url.pathname.split('/').filter(Boolean)[0];
      return candidate && /^[a-zA-Z0-9_-]{11}$/.test(candidate)
        ? candidate
        : null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const vParam = url.searchParams.get('v');
      if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
        return vParam;
      }
      const parts = url.pathname.split('/').filter(Boolean);
      const markerIdx = parts.findIndex((p) =>
        ['shorts', 'embed', 'live', 'v'].includes(p)
      );
      if (markerIdx >= 0 && parts[markerIdx + 1]) {
        const candidate = parts[markerIdx + 1];
        if (/^[a-zA-Z0-9_-]{11}$/.test(candidate)) {
          return candidate;
        }
      }
    }
  } catch {
    // Fallback regex extraction
  }

  const match = trimmed.match(
    /(?:v=|youtu\.be\/|\/shorts\/|\/embed\/|\/live\/)([a-zA-Z0-9_-]{11})/
  );
  return match ? match[1] : null;
}

export async function resolveYouTubeTrackFromInput(
  rawInput: string,
  customTitle?: string
): Promise<LocalYouTubeTrack> {
  const videoId = parseYouTubeVideoId(rawInput);
  if (!videoId) {
    throw new Error(
      'Pega un enlace válido de YouTube o YouTube Music (o un ID de 11 caracteres).'
    );
  }

  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const fallbackThumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  let title = customTitle?.trim() || '';
  let artist = 'YouTube';
  let thumbnailUrl = fallbackThumb;

  if (!title && typeof navigator !== 'undefined' && navigator.onLine) {
    // 1. Official YouTube public oEmbed (0 quota points, no login required)
    try {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(
          watchUrl
        )}&format=json`
      );
      if (oembedRes.ok) {
        const data = (await oembedRes.json()) as {
          title?: string;
          author_name?: string;
          thumbnail_url?: string;
        };
        if (data.title) title = data.title.trim();
        if (data.author_name) artist = data.author_name.trim();
        if (data.thumbnail_url) thumbnailUrl = data.thumbnail_url;
      }
    } catch {
      // Fall through to noembed
    }

    // 2. Public noembed fallback if CORS blocked youtube oembed
    if (!title) {
      try {
        const noembedRes = await fetch(
          `https://noembed.com/embed?url=${encodeURIComponent(watchUrl)}`
        );
        if (noembedRes.ok) {
          const data = (await noembedRes.json()) as {
            title?: string;
            author_name?: string;
            thumbnail_url?: string;
          };
          if (data.title) title = data.title.trim();
          if (data.author_name) artist = data.author_name.trim();
          if (data.thumbnail_url) thumbnailUrl = data.thumbnail_url;
        }
      } catch {
        // Use fallback title below
      }
    }
  }

  return {
    id: `lyt_${videoId}`,
    videoId,
    title: title || `Video YouTube (${videoId})`,
    artist,
    thumbnailUrl,
    durationSeconds: 0,
    durationFormatted: '--:--',
    addedAt: Date.now(),
  };
}

export function localYouTubeTrackToPlayable(
  track: LocalYouTubeTrack
): PlayableTrack {
  return {
    id: track.id || `lyt_${track.videoId}`,
    videoId: track.videoId,
    title: track.title,
    artist: track.artist,
    thumbnailUrl:
      track.thumbnailUrl ||
      `https://i.ytimg.com/vi/${track.videoId}/hqdefault.jpg`,
    durationSeconds: track.durationSeconds || 0,
    durationFormatted: track.durationFormatted || '--:--',
    source: 'youtube',
  };
}

export function playableToLocalYouTubeTrack(
  track: PlayableTrack
): LocalYouTubeTrack | null {
  if (track.source === 'local' || !track.videoId) return null;
  return {
    id: `lyt_${track.videoId}`,
    videoId: track.videoId,
    title: track.title || `Video (${track.videoId})`,
    artist: track.artist || 'YouTube',
    thumbnailUrl:
      track.thumbnailUrl ||
      `https://i.ytimg.com/vi/${track.videoId}/hqdefault.jpg`,
    durationSeconds: track.durationSeconds || 0,
    durationFormatted: track.durationFormatted || '--:--',
    addedAt: Date.now(),
  };
}

function sanitizeLists(raw: unknown): LocalYouTubePlaylist[] {
  if (!Array.isArray(raw)) return [createDefaultPlaylist()];
  const out: LocalYouTubePlaylist[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<LocalYouTubePlaylist>;
    if (typeof obj.id !== 'string' || typeof obj.name !== 'string') continue;
    const tracks: LocalYouTubeTrack[] = Array.isArray(obj.tracks)
      ? obj.tracks
          .filter(
            (t): t is LocalYouTubeTrack =>
              Boolean(t) &&
              typeof t.videoId === 'string' &&
              t.videoId.trim().length > 0
          )
          .slice(0, 500)
          .map((t) => ({
            id: typeof t.id === 'string' ? t.id : `lyt_${t.videoId}`,
            videoId: t.videoId.trim(),
            title:
              typeof t.title === 'string' && t.title.trim()
                ? t.title.trim()
                : `Video (${t.videoId})`,
            artist:
              typeof t.artist === 'string' && t.artist.trim()
                ? t.artist.trim()
                : 'YouTube',
            thumbnailUrl:
              typeof t.thumbnailUrl === 'string' && t.thumbnailUrl.trim()
                ? t.thumbnailUrl
                : `https://i.ytimg.com/vi/${t.videoId}/hqdefault.jpg`,
            durationSeconds:
              typeof t.durationSeconds === 'number' &&
              Number.isFinite(t.durationSeconds)
                ? t.durationSeconds
                : 0,
            durationFormatted:
              typeof t.durationFormatted === 'string'
                ? t.durationFormatted
                : '--:--',
            addedAt: typeof t.addedAt === 'number' ? t.addedAt : Date.now(),
          }))
      : [];

    out.push({
      id: obj.id,
      name: obj.name.trim() || 'Playlist YouTube local',
      tracks,
      createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : Date.now(),
      updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
    });
  }

  return out.length > 0 ? out.slice(0, 20) : [createDefaultPlaylist()];
}

export function loadLocalYoutubePlaylists(): LocalYouTubePlaylist[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [createDefaultPlaylist()];
    return sanitizeLists(JSON.parse(raw));
  } catch {
    return [createDefaultPlaylist()];
  }
}

function notifyUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  }
}

export function saveLocalYoutubePlaylists(
  lists: LocalYouTubePlaylist[]
): LocalYouTubePlaylist[] {
  const clean = sanitizeLists(lists);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
  notifyUpdated();
  return clean;
}

export function subscribeLocalYoutubePlaylists(
  callback: (lists: LocalYouTubePlaylist[]) => void
): () => void {
  const handler = () => callback(loadLocalYoutubePlaylists());
  const storageHandler = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) handler();
  };
  window.addEventListener(CHANGE_EVENT, handler);
  window.addEventListener('storage', storageHandler);
  return () => {
    window.removeEventListener(CHANGE_EVENT, handler);
    window.removeEventListener('storage', storageHandler);
  };
}

export function addTrackToLocalYoutubePlaylist(
  playlistId: string,
  track: LocalYouTubeTrack
): { lists: LocalYouTubePlaylist[]; added: boolean; targetPlaylistName: string } {
  const lists = loadLocalYoutubePlaylists();
  let idx = lists.findIndex((p) => p.id === playlistId);
  if (idx < 0) idx = 0;

  const target = lists[idx];
  const exists = target.tracks.some((t) => t.videoId === track.videoId);
  if (exists) {
    return { lists, added: false, targetPlaylistName: target.name };
  }

  const next = lists.map((p, i) =>
    i === idx
      ? {
          ...p,
          tracks: [track, ...p.tracks].slice(0, 500),
          updatedAt: Date.now(),
        }
      : p
  );
  const saved = saveLocalYoutubePlaylists(next);
  return { lists: saved, added: true, targetPlaylistName: target.name };
}

export function removeTrackFromLocalYoutubePlaylist(
  playlistId: string,
  videoId: string
): LocalYouTubePlaylist[] {
  const lists = loadLocalYoutubePlaylists();
  const next = lists.map((p) =>
    p.id === playlistId
      ? {
          ...p,
          tracks: p.tracks.filter((t) => t.videoId !== videoId),
          updatedAt: Date.now(),
        }
      : p
  );
  return saveLocalYoutubePlaylists(next);
}

export function createLocalYoutubePlaylist(
  name: string
): { lists: LocalYouTubePlaylist[]; created: LocalYouTubePlaylist } {
  const lists = loadLocalYoutubePlaylists();
  const now = Date.now();
  const created: LocalYouTubePlaylist = {
    id: `lyt_pl_${now}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim().slice(0, 60) || `Lista YouTube ${lists.length + 1}`,
    tracks: [],
    createdAt: now,
    updatedAt: now,
  };
  const saved = saveLocalYoutubePlaylists([...lists, created]);
  return { lists: saved, created };
}

export function deleteLocalYoutubePlaylist(
  playlistId: string
): LocalYouTubePlaylist[] {
  const lists = loadLocalYoutubePlaylists();
  const filtered = lists.filter((p) => p.id !== playlistId);
  return saveLocalYoutubePlaylists(
    filtered.length > 0 ? filtered : [createDefaultPlaylist()]
  );
}

export function exportLocalYoutubePlaylistsJson(
  playlist: LocalYouTubePlaylist
): string {
  return JSON.stringify(
    {
      format: 'sonata-local-yt-playlist-v1',
      name: playlist.name,
      exportedAt: new Date().toISOString(),
      tracks: playlist.tracks,
    },
    null,
    2
  );
}

export function importLocalYoutubePlaylistJson(
  rawJson: string
): { lists: LocalYouTubePlaylist[]; importedCount: number; name: string } {
  const parsed = JSON.parse(rawJson) as {
    name?: string;
    tracks?: Partial<LocalYouTubeTrack>[];
  };
  if (!parsed || !Array.isArray(parsed.tracks)) {
    throw new Error('El archivo no contiene una lista válida de Sonata.');
  }

  const validTracks: LocalYouTubeTrack[] = parsed.tracks
    .filter((t) => typeof t?.videoId === 'string' && parseYouTubeVideoId(t.videoId))
    .slice(0, 500)
    .map((t) => ({
      id: `lyt_${t.videoId}`,
      videoId: t.videoId!,
      title:
        typeof t.title === 'string' && t.title.trim()
          ? t.title.trim()
          : `Video (${t.videoId})`,
      artist:
        typeof t.artist === 'string' && t.artist.trim()
          ? t.artist.trim()
          : 'YouTube',
      thumbnailUrl:
        typeof t.thumbnailUrl === 'string' && t.thumbnailUrl.trim()
          ? t.thumbnailUrl
          : `https://i.ytimg.com/vi/${t.videoId}/hqdefault.jpg`,
      durationSeconds:
        typeof t.durationSeconds === 'number' ? t.durationSeconds : 0,
      durationFormatted:
        typeof t.durationFormatted === 'string'
          ? t.durationFormatted
          : '--:--',
      addedAt: typeof t.addedAt === 'number' ? t.addedAt : Date.now(),
    }));

  const name =
    typeof parsed.name === 'string' && parsed.name.trim()
      ? parsed.name.trim().slice(0, 60)
      : 'Playlist YouTube importada';

  const existing = loadLocalYoutubePlaylists();
  const now = Date.now();
  const importedPlaylist: LocalYouTubePlaylist = {
    id: `lyt_pl_${now}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    tracks: validTracks,
    createdAt: now,
    updatedAt: now,
  };

  const saved = saveLocalYoutubePlaylists([...existing, importedPlaylist]);
  return { lists: saved, importedCount: validTracks.length, name };
}
