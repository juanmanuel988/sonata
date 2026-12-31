import { loadLikedExceptions } from './likedExceptions';
import { markQuotaExhausted, recordQuotaUsage } from './quotaTracker';

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';

const playlistTracksCache = new Map<string, PlaylistTrack[]>();
const searchResultsCache = new Map<string, YouTubeSearchResult[]>();
const trendingCache = new Map<string, YouTubeSearchResult[]>();

type RawLikedVideo = {
  id: string;
  snippet?: {
    title?: string;
    channelTitle?: string;
    publishedAt?: string;
    categoryId?: string;
    thumbnails?: Record<string, { url?: string }>;
  };
  contentDetails?: { duration?: string };
  topicDetails?: { topicCategories?: string[] };
};

let rawLikedVideosCache: RawLikedVideo[] | null = null;

export function invalidatePlaylistCache(playlistId?: string): void {
  if (!playlistId) {
    playlistTracksCache.clear();
    rawLikedVideosCache = null;
    return;
  }
  if (playlistId === '__LIKED__') {
    rawLikedVideosCache = null;
  }
  for (const key of playlistTracksCache.keys()) {
    if (key === playlistId || key.startsWith(`${playlistId}::`)) {
      playlistTracksCache.delete(key);
    }
  }
}

export function clearYouTubeCaches(): void {
  playlistTracksCache.clear();
  searchResultsCache.clear();
  trendingCache.clear();
  rawLikedVideosCache = null;
}

export type PrivacyStatus = 'private' | 'unlisted' | 'public';

export interface YouTubeChannel {
  id: string;
  title: string;
  customUrl?: string;
  thumbnailUrl?: string;
  likesPlaylistId?: string;
}

export interface YouTubePlaylist {
  id: string;
  title: string;
  description: string;
  privacyStatus: PrivacyStatus;
  itemCount: number;
  thumbnailUrl: string;
  publishedAt: string;
  channelTitle: string;
  isSystemLikes?: boolean;
  isSystemMaster?: boolean;
  isExternal?: boolean;
  isTempMix?: boolean;
}

export interface PlaylistTrack {
  id: string; // playlistItemId (unique within the playlist)
  videoId: string;
  title: string;
  artist: string;
  thumbnailUrl: string;
  position: number;
  addedAt: string;
  durationSeconds: number;
  durationFormatted: string;
  isUnavailable: boolean;
}

export interface YouTubeSearchResult {
  videoId: string;
  title: string;
  artist: string;
  thumbnailUrl: string;
  durationSeconds: number;
  durationFormatted: string;
  publishedAt: string;
}

export class YouTubeApiError extends Error {
  status: number;
  reason?: string;

  constructor(message: string, status: number, reason?: string) {
    super(message);
    this.name = 'YouTubeApiError';
    this.status = status;
    this.reason = reason;
  }
}

export function getFriendlyYouTubeError(err: unknown): {
  message: string;
  needsReauth: boolean;
  isApiDisabled: boolean;
  isNoChannel: boolean;
} {
  if (err instanceof YouTubeApiError) {
    const reason = (err.reason || '').toLowerCase();
    const rawMsg = err.message.toLowerCase();

    if (
      err.status === 401 ||
      reason === 'autherror' ||
      reason === 'unauthorized'
    ) {
      return {
        message:
          'Tu sesión de Google expiró. Vuelve a conectar tu cuenta para continuar.',
        needsReauth: true,
        isApiDisabled: false,
        isNoChannel: false,
      };
    }

    if (
      reason === 'insufficientpermissions' ||
      rawMsg.includes('insufficient authentication scopes')
    ) {
      return {
        message:
          'Faltan permisos de YouTube en tu sesión. Pulsa «Reconectar cuenta» y asegúrate de marcar la casilla para administrar tu cuenta de YouTube.',
        needsReauth: true,
        isApiDisabled: false,
        isNoChannel: false,
      };
    }

    if (
      reason === 'youtubesignuprequired' ||
      reason === 'channelnotfound' ||
      rawMsg.includes('youtube signup')
    ) {
      return {
        message:
          'Esta cuenta de Google aún no tiene un canal de YouTube creado o seleccionaste un perfil sin canal.',
        needsReauth: true,
        isApiDisabled: false,
        isNoChannel: true,
      };
    }

    if (
      reason === 'accessnotconfigured' ||
      reason === 'servicedisabled' ||
      rawMsg.includes('has not been used in project') ||
      rawMsg.includes('is disabled') ||
      (err.status === 403 && reason === 'forbidden')
    ) {
      return {
        message:
          'La API de YouTube Data v3 no está habilitada en el proyecto de Google Cloud o bloqueó la solicitud. Activa «YouTube Data API v3» en Google Cloud Console y vuelve a intentar.',
        needsReauth: false,
        isApiDisabled: true,
        isNoChannel: false,
      };
    }

    if (reason === 'quotaexceeded') {
      return {
        message:
          'Se alcanzó el límite diario de solicitudes de YouTube Data API. Inténtalo más tarde.',
        needsReauth: false,
        isApiDisabled: false,
        isNoChannel: false,
      };
    }

    return {
      message: err.message,
      needsReauth: false,
      isApiDisabled: false,
      isNoChannel: false,
    };
  }

  return {
    message:
      err instanceof Error
        ? err.message
        : 'Ocurrió un error al comunicarse con YouTube.',
    needsReauth: false,
    isApiDisabled: false,
    isNoChannel: false,
  };
}

async function ytFetch<T>(
  endpoint: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    ...((options.headers as Record<string, string>) || {}),
  };
  if (options.body) {
    headers['Content-Type'] = 'application/json';
  }

  recordQuotaUsage(endpoint, options.method || 'GET');

  const res = await fetch(`${YT_API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const apiErr = data?.error;
    const message = apiErr?.message || `Error de YouTube API (${res.status})`;
    const reason =
      apiErr?.errors?.[0]?.reason ||
      apiErr?.details?.[0]?.reason ||
      apiErr?.status;
    if ((reason || '').toLowerCase() === 'quotaexceeded') {
      markQuotaExhausted();
    }
    throw new YouTubeApiError(message, res.status, reason);
  }

  return data as T;
}

export function parseIsoDurationToSeconds(iso?: string): number {
  if (!iso) return 0;
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const hours = parseInt(match[1] || '0', 10);
  const minutes = parseInt(match[2] || '0', 10);
  const seconds = parseInt(match[3] || '0', 10);
  return hours * 3600 + minutes * 60 + seconds;
}

export function formatSeconds(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0:00';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatTotalDuration(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds <= 0) return '0 min';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  if (hrs > 0) {
    return `${hrs} h ${mins} min`;
  }
  if (mins > 0) {
    return `${mins} min ${secs} s`;
  }
  return `${secs} s`;
}

function cleanChannelTitle(channelTitle?: string): string {
  if (!channelTitle) return 'Artista desconocido';
  return channelTitle.replace(/\s*-\s*Topic$/i, '').trim();
}

function pickBestThumbnail(
  thumbnails?: Record<string, { url?: string }>
): string {
  if (!thumbnails) return '';
  return (
    thumbnails.high?.url ||
    thumbnails.medium?.url ||
    thumbnails.standard?.url ||
    thumbnails.default?.url ||
    ''
  );
}

export function extractPlaylistId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('http://') || trimmed.includes('https://')) {
      const url = new URL(trimmed);
      const listParam = url.searchParams.get('list');
      if (listParam) return listParam.trim();
    }
  } catch {
    // ignore URL parse error
  }
  const match = trimmed.match(/[?&]list=([A-Za-z0-9_-]+)/);
  if (match?.[1]) return match[1];
  return trimmed;
}

export async function fetchMyChannel(
  token: string
): Promise<YouTubeChannel | null> {
  const data = await ytFetch<{
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        customUrl?: string;
        thumbnails?: Record<string, { url?: string }>;
      };
      contentDetails?: {
        relatedPlaylists?: {
          likes?: string;
          uploads?: string;
        };
      };
    }>;
  }>('/channels?part=snippet,contentDetails&mine=true', token);

  const ch = data.items?.[0];
  if (!ch) return null;

  return {
    id: ch.id,
    title: ch.snippet?.title || 'Mi Canal',
    customUrl: ch.snippet?.customUrl,
    thumbnailUrl: pickBestThumbnail(ch.snippet?.thumbnails),
    likesPlaylistId: ch.contentDetails?.relatedPlaylists?.likes,
  };
}

export async function fetchMyPlaylists(
  token: string
): Promise<YouTubePlaylist[]> {
  const playlists: YouTubePlaylist[] = [];
  let pageToken: string | undefined = undefined;

  do {
    const params = new URLSearchParams({
      part: 'snippet,contentDetails,status',
      mine: 'true',
      maxResults: '50',
    });
    if (pageToken) params.set('pageToken', pageToken);

    const data = await ytFetch<{
      nextPageToken?: string;
      items?: Array<{
        id: string;
        snippet?: {
          title?: string;
          description?: string;
          publishedAt?: string;
          channelTitle?: string;
          thumbnails?: Record<string, { url?: string }>;
        };
        contentDetails?: { itemCount?: number };
        status?: { privacyStatus?: PrivacyStatus };
      }>;
    }>(`/playlists?${params.toString()}`, token);

    for (const item of data.items || []) {
      playlists.push({
        id: item.id,
        title: item.snippet?.title || 'Playlist sin título',
        description: item.snippet?.description || '',
        privacyStatus: item.status?.privacyStatus || 'private',
        itemCount: item.contentDetails?.itemCount ?? 0,
        thumbnailUrl: pickBestThumbnail(item.snippet?.thumbnails),
        publishedAt: item.snippet?.publishedAt || '',
        channelTitle: item.snippet?.channelTitle || '',
      });
    }

    pageToken = data.nextPageToken;
  } while (pageToken && playlists.length < 1000);

  return playlists;
}

export async function fetchPlaylistById(
  token: string,
  playlistIdOrUrl: string
): Promise<YouTubePlaylist> {
  const playlistId = extractPlaylistId(playlistIdOrUrl);
  if (!playlistId) {
    throw new YouTubeApiError('Ingresa un enlace o ID de playlist válido.', 400);
  }

  const params = new URLSearchParams({
    part: 'snippet,contentDetails,status',
    id: playlistId,
  });

  const data = await ytFetch<{
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        description?: string;
        publishedAt?: string;
        channelTitle?: string;
        thumbnails?: Record<string, { url?: string }>;
      };
      contentDetails?: { itemCount?: number };
      status?: { privacyStatus?: PrivacyStatus };
    }>;
  }>(`/playlists?${params.toString()}`, token);

  const item = data.items?.[0];
  if (!item) {
    throw new YouTubeApiError(
      'No se encontró esa playlist o es privada de otra cuenta.',
      404
    );
  }

  return {
    id: item.id,
    title: item.snippet?.title || 'Playlist importada',
    description: item.snippet?.description || '',
    privacyStatus: item.status?.privacyStatus || 'public',
    itemCount: item.contentDetails?.itemCount ?? 0,
    thumbnailUrl: pickBestThumbnail(item.snippet?.thumbnails),
    publishedAt: item.snippet?.publishedAt || '',
    channelTitle: item.snippet?.channelTitle || '',
    isExternal: true,
  };
}

export type LikedFilterMode = 'music' | 'flexible' | 'all';

const NON_MUSIC_CATEGORY_IDS = new Set([
  '1',  // Film & Animation
  '2',  // Autos & Vehicles
  '17', // Sports
  '19', // Travel & Events
  '20', // Gaming
  '23', // Comedy
  '25', // News & Politics
  '26', // Howto & Style
  '27', // Education
  '28', // Science & Technology
  '29', // Nonprofits & Activism
]);

const STRICT_NON_MUSIC_CATEGORY_IDS = new Set([
  '2',  // Autos & Vehicles
  '17', // Sports
  '25', // News & Politics
  '26', // Howto & Style
  '27', // Education
  '28', // Science & Technology
  '29', // Nonprofits & Activism
]);

const MUSIC_TOPIC_RE =
  /\/(Music|Pop_music|Rock_music|Hip_hop_music|Electronic_music|Jazz|Classical_music|Rhythm_and_blues|Country_music|Soul_music|Reggae|Independent_music|Christian_music|Music_of_Latin_America|Singing)$/i;

const FLEXIBLE_MUSIC_TITLE_RE =
  /\b(official\s+(audio|video|music\s+video|lyric\s+video)|music\s+video|audio\s+oficial|video\s+oficial|video\s+musical|lyric\s*video|lyrics?|letra|sub\s*(español|espanol|esp)|cover|remix|remastered?|acoustic|acústico|acustico|instrumental|karaoke|ost|soundtrack|opening|ending|theme\s+song|slowed|reverb|nightcore|sped\s+up|mashup|live\s+session|en\s+vivo|unplugged|feat\.?|ft\.?|prod\.?|m\/v|mv)\b/i;

const FLEXIBLE_MUSIC_CHANNEL_RE =
  /( - Topic$|vevo$|records$|music$|soundtrack$|audio$|sessions$|\bofficial\b.*\bmusic\b)/i;

function normalizeLikedFilterMode(
  mode: LikedFilterMode | boolean | undefined
): LikedFilterMode {
  if (mode === 'music' || mode === 'flexible' || mode === 'all') return mode;
  if (mode === false) return 'all';
  return 'music';
}

function isMusicLikedVideo(v: {
  snippet?: {
    title?: string;
    channelTitle?: string;
    categoryId?: string;
  };
  contentDetails?: { duration?: string };
  topicDetails?: { topicCategories?: string[] };
}): boolean {
  const title = (v.snippet?.title || '').toLowerCase();
  const channel = v.snippet?.channelTitle || '';
  const categoryId = v.snippet?.categoryId || '';
  const durationSeconds = parseIsoDurationToSeconds(v.contentDetails?.duration);

  if (title.includes('#shorts') || title.includes('#short')) {
    return false;
  }
  if (durationSeconds > 0 && durationSeconds <= 35 && !/ - Topic$/i.test(channel)) {
    return false;
  }

  if (categoryId === '10' || / - Topic$/i.test(channel)) {
    return true;
  }

  const topics = v.topicDetails?.topicCategories || [];
  const hasMusicTopic = topics.some((url) => MUSIC_TOPIC_RE.test(url));
  if (hasMusicTopic && !NON_MUSIC_CATEGORY_IDS.has(categoryId)) {
    return true;
  }

  return false;
}

function isFlexibleMusicLikedVideo(v: {
  snippet?: {
    title?: string;
    channelTitle?: string;
    categoryId?: string;
  };
  contentDetails?: { duration?: string };
  topicDetails?: { topicCategories?: string[] };
}): boolean {
  if (isMusicLikedVideo(v)) return true;

  const rawTitle = v.snippet?.title || '';
  const title = rawTitle.toLowerCase();
  const channel = v.snippet?.channelTitle || '';
  const categoryId = v.snippet?.categoryId || '';
  const durationSeconds = parseIsoDurationToSeconds(v.contentDetails?.duration);
  const isTopicChannel = / - Topic$/i.test(channel);

  if (title.includes('#shorts') || title.includes('#short')) {
    return false;
  }
  if (durationSeconds > 0 && durationSeconds <= 25 && !isTopicChannel) {
    return false;
  }

  const topics = v.topicDetails?.topicCategories || [];
  const hasMusicTopic = topics.some((url) => MUSIC_TOPIC_RE.test(url));
  const hasStrongTitleSignal = FLEXIBLE_MUSIC_TITLE_RE.test(rawTitle);
  const hasMusicChannelSignal = FLEXIBLE_MUSIC_CHANNEL_RE.test(channel);

  // Accept any video tagged with a music topic unless it belongs to strictly non-music categories
  // (so Entertainment, Film & Animation, Gaming OSTs, and People & Blogs pass through).
  if (hasMusicTopic && !STRICT_NON_MUSIC_CATEGORY_IDS.has(categoryId)) {
    return true;
  }

  // Accept fan uploads, covers, lyrics, remixes, OSTs, and music-label uploads outside strict non-music categories.
  if (
    !STRICT_NON_MUSIC_CATEGORY_IDS.has(categoryId) &&
    (hasStrongTitleSignal || hasMusicChannelSignal)
  ) {
    return true;
  }

  // Even inside strict categories, keep unmistakable music titles (e.g. Official Audio / OST / Remix).
  if (
    /\b(official\s+audio|audio\s+oficial|lyrics?|letra|ost|soundtrack|remix|cover|karaoke|instrumental)\b/i.test(
      rawTitle
    )
  ) {
    return true;
  }

  return false;
}

export function invalidateLikedDerivedCaches(): void {
  for (const key of playlistTracksCache.keys()) {
    if (key.startsWith('__LIKED__::')) {
      playlistTracksCache.delete(key);
    }
  }
}

export function getCachedAutoQueuePool(): PlaylistTrack[] {
  const seen = new Set<string>();
  const pool: PlaylistTrack[] = [];
  for (const list of playlistTracksCache.values()) {
    for (const track of list) {
      if (track.isUnavailable || !track.videoId || seen.has(track.videoId)) {
        continue;
      }
      seen.add(track.videoId);
      pool.push(track);
    }
  }
  if (rawLikedVideosCache) {
    const musicLikes = mapRawLikedVideosToTracks(rawLikedVideosCache, 'flexible');
    for (const track of musicLikes) {
      if (track.isUnavailable || !track.videoId || seen.has(track.videoId)) {
        continue;
      }
      seen.add(track.videoId);
      pool.push(track);
    }
  }
  return pool;
}

function mapRawLikedVideosToTracks(
  videos: RawLikedVideo[],
  mode: LikedFilterMode
): PlaylistTrack[] {
  const exceptions = loadLikedExceptions();
  const tracks: PlaylistTrack[] = [];
  for (const v of videos) {
    const override = exceptions[v.id];
    if (mode !== 'all') {
      if (override === 'exclude') continue;
      if (override !== 'include') {
        if (mode === 'music' && !isMusicLikedVideo(v)) continue;
        if (mode === 'flexible' && !isFlexibleMusicLikedVideo(v)) continue;
      }
    }

    const durationSeconds = parseIsoDurationToSeconds(
      v.contentDetails?.duration
    );
    tracks.push({
      id: `like_${v.id}`,
      videoId: v.id,
      title: v.snippet?.title || 'Video sin título',
      artist: cleanChannelTitle(v.snippet?.channelTitle),
      thumbnailUrl: pickBestThumbnail(v.snippet?.thumbnails),
      position: tracks.length,
      addedAt: v.snippet?.publishedAt || '',
      durationSeconds,
      durationFormatted:
        durationSeconds > 0 ? formatSeconds(durationSeconds) : '--:--',
      isUnavailable: false,
    });
    if (tracks.length >= 500) break;
  }
  return tracks;
}

export async function fetchLikedTracks(
  token: string,
  musicOnlyOrMode: LikedFilterMode | boolean = 'music',
  forceRefresh = false
): Promise<PlaylistTrack[]> {
  const mode = normalizeLikedFilterMode(musicOnlyOrMode);
  const cacheKey = `__LIKED__::${mode}`;
  if (!forceRefresh) {
    const cached = playlistTracksCache.get(cacheKey);
    if (cached) return cached;
    if (rawLikedVideosCache) {
      const derived = mapRawLikedVideosToTracks(rawLikedVideosCache, mode);
      playlistTracksCache.set(cacheKey, derived);
      return derived;
    }
  }

  const rawVideos: RawLikedVideo[] = [];
  let pageToken: string | undefined = undefined;
  let scannedCount = 0;

  do {
    const params = new URLSearchParams({
      part: 'snippet,contentDetails,topicDetails',
      myRating: 'like',
      maxResults: '50',
    });
    if (pageToken) params.set('pageToken', pageToken);

    const data = await ytFetch<{
      nextPageToken?: string;
      items?: RawLikedVideo[];
    }>(`/videos?${params.toString()}`, token);

    const batch = data.items || [];
    scannedCount += batch.length;
    rawVideos.push(...batch);

    pageToken = data.nextPageToken;
  } while (pageToken && scannedCount < 1000);

  rawLikedVideosCache = rawVideos;
  const tracks = mapRawLikedVideosToTracks(rawVideos, mode);
  playlistTracksCache.set(cacheKey, tracks);
  return tracks;
}

async function fetchVideoDurations(
  token: string,
  videoIds: string[]
): Promise<Map<string, number>> {
  const durationMap = new Map<string, number>();
  const uniqueIds = Array.from(new Set(videoIds.filter(Boolean)));

  for (let i = 0; i < uniqueIds.length; i += 50) {
    const batch = uniqueIds.slice(i, i + 50);
    const params = new URLSearchParams({
      part: 'contentDetails',
      id: batch.join(','),
    });

    const data = await ytFetch<{
      items?: Array<{
        id: string;
        contentDetails?: { duration?: string };
      }>;
    }>(`/videos?${params.toString()}`, token);

    for (const v of data.items || []) {
      durationMap.set(
        v.id,
        parseIsoDurationToSeconds(v.contentDetails?.duration)
      );
    }
  }

  return durationMap;
}

export async function fetchPlaylistTracks(
  token: string,
  playlistId: string,
  options?: {
    likedMusicOnly?: boolean;
    likedFilterMode?: LikedFilterMode;
    forceRefresh?: boolean;
  }
): Promise<PlaylistTrack[]> {
  if (playlistId === '__LIKED__') {
    return fetchLikedTracks(
      token,
      options?.likedFilterMode ?? options?.likedMusicOnly ?? 'music',
      Boolean(options?.forceRefresh)
    );
  }

  const cacheKey = `${playlistId}::default`;
  if (!options?.forceRefresh) {
    const cached = playlistTracksCache.get(cacheKey);
    if (cached) return cached;
  }

  const rawItems: Array<{
    id: string;
    snippet?: {
      title?: string;
      publishedAt?: string;
      position?: number;
      videoOwnerChannelTitle?: string;
      channelTitle?: string;
      resourceId?: { videoId?: string };
      thumbnails?: Record<string, { url?: string }>;
    };
    contentDetails?: { videoId?: string };
    status?: { privacyStatus?: string };
  }> = [];

  let pageToken: string | undefined = undefined;
  do {
    const params = new URLSearchParams({
      part: 'snippet,contentDetails,status',
      playlistId,
      maxResults: '50',
    });
    if (pageToken) params.set('pageToken', pageToken);

    const data = await ytFetch<{
      nextPageToken?: string;
      items?: typeof rawItems;
    }>(`/playlistItems?${params.toString()}`, token);

    if (data.items) {
      rawItems.push(...data.items);
    }
    pageToken = data.nextPageToken;
  } while (pageToken && rawItems.length < 5000);

  const videoIds = rawItems
    .map(
      (item) =>
        item.contentDetails?.videoId || item.snippet?.resourceId?.videoId || ''
    )
    .filter(Boolean);

  const durations = await fetchVideoDurations(token, videoIds);

  const sorted = rawItems
    .map((item, idx) => {
      const videoId =
        item.contentDetails?.videoId || item.snippet?.resourceId?.videoId || '';
      const rawTitle = item.snippet?.title || 'Video sin título';
      const privacy = item.status?.privacyStatus;
      const isUnavailable =
        rawTitle === 'Private video' ||
        rawTitle === 'Deleted video' ||
        privacy === 'private' ||
        privacy === 'privacyStatusUnspecified' ||
        !videoId;

      const durationSeconds = durations.get(videoId) ?? 0;

      return {
        id: item.id,
        videoId,
        title:
          rawTitle === 'Private video'
            ? 'Video privado'
            : rawTitle === 'Deleted video'
            ? 'Video eliminado'
            : rawTitle,
        artist: cleanChannelTitle(
          item.snippet?.videoOwnerChannelTitle || item.snippet?.channelTitle
        ),
        thumbnailUrl: pickBestThumbnail(item.snippet?.thumbnails),
        position: item.snippet?.position ?? idx,
        addedAt: item.snippet?.publishedAt || '',
        durationSeconds,
        durationFormatted:
          durationSeconds > 0 ? formatSeconds(durationSeconds) : '--:--',
        isUnavailable,
      };
    })
    .sort((a, b) => a.position - b.position);

  playlistTracksCache.set(cacheKey, sorted);
  return sorted;
}

export async function createPlaylist(
  token: string,
  title: string,
  description: string,
  privacyStatus: PrivacyStatus
): Promise<YouTubePlaylist> {
  const data = await ytFetch<{
    id: string;
    snippet?: {
      title?: string;
      description?: string;
      publishedAt?: string;
      channelTitle?: string;
      thumbnails?: Record<string, { url?: string }>;
    };
    status?: { privacyStatus?: PrivacyStatus };
  }>('/playlists?part=snippet,status', token, {
    method: 'POST',
    body: JSON.stringify({
      snippet: {
        title: title.trim(),
        description: description.trim(),
      },
      status: {
        privacyStatus,
      },
    }),
  });

  return {
    id: data.id,
    title: data.snippet?.title || title.trim(),
    description: data.snippet?.description || description.trim(),
    privacyStatus: data.status?.privacyStatus || privacyStatus,
    itemCount: 0,
    thumbnailUrl: pickBestThumbnail(data.snippet?.thumbnails),
    publishedAt: data.snippet?.publishedAt || new Date().toISOString(),
    channelTitle: data.snippet?.channelTitle || '',
  };
}

export async function updatePlaylistDetails(
  token: string,
  playlistId: string,
  title: string,
  description: string,
  privacyStatus: PrivacyStatus
): Promise<void> {
  await ytFetch('/playlists?part=snippet,status', token, {
    method: 'PUT',
    body: JSON.stringify({
      id: playlistId,
      snippet: {
        title: title.trim(),
        description: description.trim(),
      },
      status: {
        privacyStatus,
      },
    }),
  });
}

export async function deletePlaylist(
  token: string,
  playlistId: string
): Promise<void> {
  await ytFetch(`/playlists?id=${encodeURIComponent(playlistId)}`, token, {
    method: 'DELETE',
  });
}

export async function searchMusicVideos(
  token: string,
  query: string,
  musicOnly = true,
  bypassCache = false
): Promise<YouTubeSearchResult[]> {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) return [];

  const cacheKey = `${musicOnly}::${normalizedQuery.toLowerCase()}`;
  if (!bypassCache) {
    const cached = searchResultsCache.get(cacheKey);
    if (cached) return cached;
  }

  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    maxResults: '20',
    q: normalizedQuery,
  });
  if (musicOnly) {
    params.set('videoCategoryId', '10');
  }

  const data = await ytFetch<{
    items?: Array<{
      id?: { videoId?: string };
      snippet?: {
        title?: string;
        channelTitle?: string;
        publishedAt?: string;
        thumbnails?: Record<string, { url?: string }>;
      };
    }>;
  }>(`/search?${params.toString()}`, token);

  const items = data.items || [];
  const videoIds = items.map((item) => item.id?.videoId || '').filter(Boolean);
  const durations = await fetchVideoDurations(token, videoIds);

  const results = items
    .filter((item) => item.id?.videoId)
    .map((item) => {
      const videoId = item.id!.videoId!;
      const durationSeconds = durations.get(videoId) ?? 0;
      return {
        videoId,
        title: decodeHtmlEntities(item.snippet?.title || 'Sin título'),
        artist: cleanChannelTitle(
          decodeHtmlEntities(item.snippet?.channelTitle || '')
        ),
        thumbnailUrl: pickBestThumbnail(item.snippet?.thumbnails),
        durationSeconds,
        durationFormatted:
          durationSeconds > 0 ? formatSeconds(durationSeconds) : '--:--',
        publishedAt: item.snippet?.publishedAt || '',
      };
    });

  if (searchResultsCache.size > 40) {
    const firstKey = searchResultsCache.keys().next().value;
    if (firstKey) searchResultsCache.delete(firstKey);
  }
  searchResultsCache.set(cacheKey, results);
  return results;
}

export type RecommendationCategory =
  | 'global'
  | 'latam'
  | 'rock_indie'
  | 'chill_lofi'
  | 'afines';

const GLOBAL_CHART_REGIONS = [
  { code: 'MX', label: 'México' },
  { code: 'US', label: 'Estados Unidos' },
  { code: 'ES', label: 'España' },
  { code: 'AR', label: 'Argentina' },
  { code: 'CO', label: 'Colombia' },
  { code: 'GB', label: 'Reino Unido' },
  { code: 'BR', label: 'Brasil' },
  { code: 'CL', label: 'Chile' },
  { code: 'KR', label: 'Corea del Sur' },
  { code: 'JP', label: 'Japón' },
];

const LATAM_CHART_REGIONS = [
  { code: 'MX', label: 'México' },
  { code: 'CO', label: 'Colombia' },
  { code: 'AR', label: 'Argentina' },
  { code: 'ES', label: 'España' },
  { code: 'CL', label: 'Chile' },
  { code: 'PE', label: 'Perú' },
];

const ROCK_INDIE_SEEDS = [
  { query: 'indie rock essentials', label: 'Indie Rock' },
  { query: 'rock en español clásicos', label: 'Rock en Español' },
  { query: 'alternative rock hits', label: 'Rock Alternativo' },
  { query: 'dream pop shoegaze music', label: 'Dream Pop & Shoegaze' },
  { query: 'post punk revival music', label: 'Post-Punk' },
  { query: 'acoustic indie folk songs', label: 'Indie Folk' },
];

const CHILL_LOFI_SEEDS = [
  { query: 'lofi hip hop chill beats', label: 'Lo-Fi & Chill' },
  { query: 'synthwave electronic music', label: 'Synthwave' },
  { query: 'deep house sunset mix', label: 'Deep House' },
  { query: 'nu disco funk electronic', label: 'Nu-Disco & Funk' },
  { query: 'jazz hop instrumental beats', label: 'Jazz Hop' },
  { query: 'ambient electronic study music', label: 'Electrónica Ambiental' },
];

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function fetchTrendingMusicRecommendations(
  token: string,
  regionCode = 'MX',
  maxResults = 36
): Promise<YouTubeSearchResult[]> {
  const cacheKey = `${regionCode}:${maxResults}`;
  const cached = trendingCache.get(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams({
    part: 'snippet,contentDetails',
    chart: 'mostPopular',
    videoCategoryId: '10',
    regionCode,
    maxResults: String(Math.min(50, Math.max(10, maxResults))),
  });

  const data = await ytFetch<{
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        channelTitle?: string;
        publishedAt?: string;
        thumbnails?: Record<string, { url?: string }>;
      };
      contentDetails?: { duration?: string };
    }>;
  }>(`/videos?${params.toString()}`, token);

  const results = (data.items || []).map((v) => {
    const durationSeconds = parseIsoDurationToSeconds(v.contentDetails?.duration);
    return {
      videoId: v.id,
      title: decodeHtmlEntities(v.snippet?.title || 'Sin título'),
      artist: cleanChannelTitle(
        decodeHtmlEntities(v.snippet?.channelTitle || '')
      ),
      thumbnailUrl: pickBestThumbnail(v.snippet?.thumbnails),
      durationSeconds,
      durationFormatted:
        durationSeconds > 0 ? formatSeconds(durationSeconds) : '--:--',
      publishedAt: v.snippet?.publishedAt || '',
    };
  });

  trendingCache.set(cacheKey, results);
  return results;
}

export async function fetchRotatedRecommendations(
  token: string,
  options: {
    category: RecommendationCategory;
    rotationStep: number;
    seedArtists?: string[];
    excludeVideoIds?: Set<string>;
  }
): Promise<{
  tracks: YouTubeSearchResult[];
  contextLabel: string;
}> {
  const { category, rotationStep, seedArtists = [], excludeVideoIds } = options;

  let rawTracks: YouTubeSearchResult[] = [];
  let contextLabel = '';

  if (category === 'global' || category === 'latam') {
    const pool =
      category === 'latam' ? LATAM_CHART_REGIONS : GLOBAL_CHART_REGIONS;
    const region = pool[Math.abs(rotationStep) % pool.length];
    try {
      rawTracks = await fetchTrendingMusicRecommendations(
        token,
        region.code,
        36
      );
      contextLabel = `Tendencias musicales · ${region.label}`;
    } catch (err) {
      if (err instanceof YouTubeApiError && (err.status === 404 || err.status === 400)) {
        rawTracks = await fetchTrendingMusicRecommendations(token, 'US', 36);
        contextLabel = 'Tendencias musicales · Internacional';
      } else {
        throw err;
      }
    }
  } else if (category === 'rock_indie') {
    const seed = ROCK_INDIE_SEEDS[Math.abs(rotationStep) % ROCK_INDIE_SEEDS.length];
    rawTracks = await searchMusicVideos(token, seed.query, true);
    contextLabel = `Rotación ${seed.label}`;
  } else if (category === 'chill_lofi') {
    const seed = CHILL_LOFI_SEEDS[Math.abs(rotationStep) % CHILL_LOFI_SEEDS.length];
    rawTracks = await searchMusicVideos(token, seed.query, true);
    contextLabel = `Rotación ${seed.label}`;
  } else if (category === 'afines') {
    const cleanSeeds = Array.from(
      new Set(
        seedArtists
          .map((s) => s.trim())
          .filter((s) => s.length >= 2 && s.toLowerCase() !== 'artista desconocido')
      )
    );
    if (cleanSeeds.length > 0) {
      const pickedArtist =
        cleanSeeds[Math.abs(rotationStep) % cleanSeeds.length];
      rawTracks = await searchMusicVideos(token, `${pickedArtist} música`, true);
      contextLabel = `Inspirado en ${pickedArtist}`;
    } else {
      const region =
        GLOBAL_CHART_REGIONS[
          Math.abs(rotationStep) % GLOBAL_CHART_REGIONS.length
        ];
      rawTracks = await fetchTrendingMusicRecommendations(
        token,
        region.code,
        36
      );
      contextLabel = `Tendencias musicales · ${region.label}`;
    }
  }

  // Deduplicate and prioritize unseen tracks, then shuffle for fresh order
  const uniqueMap = new Map<string, YouTubeSearchResult>();
  for (const t of rawTracks) {
    if (t.videoId && !uniqueMap.has(t.videoId)) {
      uniqueMap.set(t.videoId, t);
    }
  }
  const allUnique = Array.from(uniqueMap.values());
  const unseen = excludeVideoIds
    ? shuffleArray(allUnique.filter((t) => !excludeVideoIds.has(t.videoId)))
    : shuffleArray(allUnique);
  const seen = excludeVideoIds
    ? shuffleArray(allUnique.filter((t) => excludeVideoIds.has(t.videoId)))
    : [];

  const combined = [...unseen, ...seen].slice(0, 16);

  return {
    tracks: combined,
    contextLabel,
  };
}

const TEMP_MIX_THEMES = [
  'Sesión Nocturna',
  'Frecuencia Aleatoria',
  'Pulso de Estudio',
  'Órbita Sonora',
  'Ruta Acústica',
  'Selección Efímera',
  'Eco de Medianoche',
  'Cinta Privada',
  'Sintonía Personal',
  'Horizonte Mix',
  'Latido Continuo',
  'Cápsula Musical',
  'Vibración Directa',
  'Tránsito Sonoro',
  'Esencia en Vinilo',
  'Brisa Eléctrica',
];

const TEMP_MIX_MODIFIERS = [
  'de Tus Gustos',
  'en Rotación',
  'a Tu Medida',
  'Sin Pausa',
  'Edición Fugaz',
  'en Aleatorio',
  'de Colección',
  'para Hoy',
];

export function generateUniqueTempMixTitle(
  usedTitles: Set<string>,
  seedArtists: string[] = []
): string {
  const cleanArtists = seedArtists.filter(
    (a) => a && a.length >= 2 && a.toLowerCase() !== 'artista desconocido'
  );

  for (let attempt = 0; attempt < 30; attempt++) {
    const theme =
      TEMP_MIX_THEMES[Math.floor(Math.random() * TEMP_MIX_THEMES.length)];
    let candidate = '';
    if (cleanArtists.length > 0 && Math.random() < 0.55) {
      const artist =
        cleanArtists[Math.floor(Math.random() * cleanArtists.length)];
      candidate = `${theme} · ${artist}`;
    } else {
      const mod =
        TEMP_MIX_MODIFIERS[
          Math.floor(Math.random() * TEMP_MIX_MODIFIERS.length)
        ];
      candidate = `${theme} ${mod}`;
    }
    if (!usedTitles.has(candidate)) {
      usedTitles.add(candidate);
      return candidate;
    }
  }

  const fallback = `Mix Personal #${usedTitles.size + 1}`;
  usedTitles.add(fallback);
  return fallback;
}

async function fetchSamplePlaylistTracks(
  token: string,
  playlistId: string,
  maxItems = 35
): Promise<PlaylistTrack[]> {
  const params = new URLSearchParams({
    part: 'snippet,contentDetails,status',
    playlistId,
    maxResults: String(Math.min(50, maxItems)),
  });
  const data = await ytFetch<{
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        publishedAt?: string;
        position?: number;
        videoOwnerChannelTitle?: string;
        channelTitle?: string;
        resourceId?: { videoId?: string };
        thumbnails?: Record<string, { url?: string }>;
      };
      contentDetails?: { videoId?: string };
      status?: { privacyStatus?: string };
    }>;
  }>(`/playlistItems?${params.toString()}`, token);

  const rawItems = data.items || [];
  const videoIds = rawItems
    .map(
      (item) =>
        item.contentDetails?.videoId || item.snippet?.resourceId?.videoId || ''
    )
    .filter(Boolean);
  const durations = await fetchVideoDurations(token, videoIds);

  return rawItems
    .map((item, idx) => {
      const videoId =
        item.contentDetails?.videoId || item.snippet?.resourceId?.videoId || '';
      const rawTitle = item.snippet?.title || 'Video sin título';
      const privacy = item.status?.privacyStatus;
      const isUnavailable =
        rawTitle === 'Private video' ||
        rawTitle === 'Deleted video' ||
        privacy === 'private' ||
        privacy === 'privacyStatusUnspecified' ||
        !videoId;
      const durationSeconds = durations.get(videoId) ?? 0;
      return {
        id: item.id,
        videoId,
        title: rawTitle,
        artist: cleanChannelTitle(
          item.snippet?.videoOwnerChannelTitle || item.snippet?.channelTitle
        ),
        thumbnailUrl: pickBestThumbnail(item.snippet?.thumbnails),
        position: item.snippet?.position ?? idx,
        addedAt: item.snippet?.publishedAt || '',
        durationSeconds,
        durationFormatted:
          durationSeconds > 0 ? formatSeconds(durationSeconds) : '--:--',
        isUnavailable,
      };
    })
    .filter((t) => !t.isUnavailable && Boolean(t.videoId));
}

export async function generateTasteTempPlaylist(
  token: string,
  options: {
    libraryTracks?: PlaylistTrack[];
    fallbackPlaylistIds?: string[];
    usedTitles: Set<string>;
  }
): Promise<{
  playlist: YouTubePlaylist;
  tracks: PlaylistTrack[];
  seedArtists: string[];
}> {
  const { libraryTracks = [], fallbackPlaylistIds = [], usedTitles } = options;

  // Reuse already-cached liked tracks (0 pts) or fetch 1 lightweight page (1 pt)
  let likedTasteTracks: PlaylistTrack[] = [];
  const cachedLikes =
    playlistTracksCache.get('__LIKED__::music') ||
    playlistTracksCache.get('__LIKED__::flexible') ||
    playlistTracksCache.get('__LIKED__::true');
  if (cachedLikes && cachedLikes.length > 0) {
    likedTasteTracks = cachedLikes;
  } else {
    try {
      const params = new URLSearchParams({
        part: 'snippet,contentDetails,topicDetails',
        myRating: 'like',
        maxResults: '50',
      });
      const data = await ytFetch<{
        items?: Array<{
          id: string;
          snippet?: {
            title?: string;
            channelTitle?: string;
            publishedAt?: string;
            categoryId?: string;
            thumbnails?: Record<string, { url?: string }>;
          };
          contentDetails?: { duration?: string };
          topicDetails?: { topicCategories?: string[] };
        }>;
      }>(`/videos?${params.toString()}`, token);

      for (const v of data.items || []) {
        if (!isMusicLikedVideo(v)) continue;
        const durationSeconds = parseIsoDurationToSeconds(
          v.contentDetails?.duration
        );
        likedTasteTracks.push({
          id: `taste_like_${v.id}`,
          videoId: v.id,
          title: v.snippet?.title || 'Sin título',
          artist: cleanChannelTitle(v.snippet?.channelTitle),
          thumbnailUrl: pickBestThumbnail(v.snippet?.thumbnails),
          position: likedTasteTracks.length,
          addedAt: v.snippet?.publishedAt || '',
          durationSeconds,
          durationFormatted:
            durationSeconds > 0 ? formatSeconds(durationSeconds) : '--:--',
          isUnavailable: false,
        });
      }
    } catch {
      likedTasteTracks = [];
    }
  }

  // Also pull tracks from any other playlists already cached in session (0 pts)
  const cachedSessionTracks: PlaylistTrack[] = [];
  for (const [key, list] of playlistTracksCache.entries()) {
    if (key !== '__LIKED__::true') {
      cachedSessionTracks.push(...list);
    }
  }

  let tastePool = [
    ...likedTasteTracks,
    ...libraryTracks,
    ...cachedSessionTracks,
  ].filter((t) => !t.isUnavailable && Boolean(t.videoId));

  // If tastePool is still small, sample 1 random playlist owned by the user (1-2 pts instead of 100 pts search)
  if (tastePool.length < 15 && fallbackPlaylistIds.length > 0) {
    const randomPlId =
      fallbackPlaylistIds[
        Math.floor(Math.random() * fallbackPlaylistIds.length)
      ];
    try {
      const sampled = await fetchSamplePlaylistTracks(token, randomPlId, 35);
      tastePool = [...tastePool, ...sampled];
    } catch {
      // ignore fallback sample error
    }
  }

  const artistPool = Array.from(
    new Set(
      tastePool
        .map((t) => t.artist.trim())
        .filter((a) => a.length >= 2 && a.toLowerCase() !== 'artista desconocido')
    )
  );

  // Quota-optimized: pick 1 seed artist (101 pts instead of 303 pts!)
  const pickedArtists = shuffleArray(artistPool).slice(0, 1);
  const discoveredTracks: PlaylistTrack[] = [];

  if (pickedArtists.length > 0) {
    const querySuffixes = ['música', 'mix', 'canciones'];
    const suffix =
      querySuffixes[Math.floor(Math.random() * querySuffixes.length)];
    try {
      const items = await searchMusicVideos(
        token,
        `${pickedArtists[0]} ${suffix}`,
        true
      );
      for (const item of items) {
        discoveredTracks.push({
          id: `temp_disc_${item.videoId}`,
          videoId: item.videoId,
          title: item.title,
          artist: item.artist,
          thumbnailUrl: item.thumbnailUrl,
          position: discoveredTracks.length,
          addedAt: item.publishedAt,
          durationSeconds: item.durationSeconds,
          durationFormatted: item.durationFormatted,
          isUnavailable: false,
        });
      }
    } catch {
      // fall back to tastePool / trending below
    }
  }

  // Fallback if user has an empty YouTube Music account (costs only 1 pt!)
  if (discoveredTracks.length === 0 && tastePool.length === 0) {
    const rotated = await fetchRotatedRecommendations(token, {
      category: 'global',
      rotationStep: Math.floor(Math.random() * GLOBAL_CHART_REGIONS.length),
    });
    for (const item of rotated.tracks) {
      discoveredTracks.push({
        id: `temp_rot_${item.videoId}`,
        videoId: item.videoId,
        title: item.title,
        artist: item.artist,
        thumbnailUrl: item.thumbnailUrl,
        position: discoveredTracks.length,
        addedAt: item.publishedAt,
        durationSeconds: item.durationSeconds,
        durationFormatted: item.durationFormatted,
        isUnavailable: false,
      });
    }
  }

  // Compact 14-track mix (~8 discovered + ~6 shuffled taste favorites) to keep saving cheap
  const TARGET_MIX_SIZE = 14;
  const shuffledDiscovered = shuffleArray(discoveredTracks);
  const shuffledFavorites = shuffleArray(tastePool);
  const combinedMap = new Map<string, PlaylistTrack>();

  for (const t of shuffledDiscovered.slice(0, 8)) {
    if (!combinedMap.has(t.videoId)) combinedMap.set(t.videoId, t);
  }
  for (const t of shuffledFavorites.slice(0, 6)) {
    if (!combinedMap.has(t.videoId)) combinedMap.set(t.videoId, t);
  }
  for (const t of [...shuffledDiscovered, ...shuffledFavorites]) {
    if (combinedMap.size >= TARGET_MIX_SIZE) break;
    if (!combinedMap.has(t.videoId)) combinedMap.set(t.videoId, t);
  }

  const finalTracks = shuffleArray(Array.from(combinedMap.values()))
    .slice(0, TARGET_MIX_SIZE)
    .map((t, idx) => ({
      ...t,
      id: `temp_${t.videoId}_${idx}`,
      position: idx,
    }));

  const title = generateUniqueTempMixTitle(usedTitles, pickedArtists);
  const description =
    pickedArtists.length > 0
      ? `Playlist temporal aleatoria generada según tus gustos (${pickedArtists.join(
          ', '
        )}). Guárdala si quieres conservarla.`
      : 'Playlist temporal aleatoria generada para ti. Guárdala si quieres conservarla.';

  const playlist: YouTubePlaylist = {
    id: '__TEMP_MIX__',
    title,
    description,
    privacyStatus: 'private',
    itemCount: finalTracks.length,
    thumbnailUrl: finalTracks[0]?.thumbnailUrl || '',
    publishedAt: new Date().toISOString(),
    channelTitle: 'Mix temporal · Para ti',
    isTempMix: true,
  };

  return {
    playlist,
    tracks: finalTracks,
    seedArtists: pickedArtists,
  };
}

export async function addTrackToPlaylist(
  token: string,
  playlistId: string,
  videoId: string,
  position?: number
): Promise<void> {
  const snippet: Record<string, unknown> = {
    playlistId,
    resourceId: {
      kind: 'youtube#video',
      videoId,
    },
  };
  if (typeof position === 'number') {
    snippet.position = position;
  }

  await ytFetch('/playlistItems?part=snippet', token, {
    method: 'POST',
    body: JSON.stringify({ snippet }),
  });
}

export async function removeTrackFromPlaylist(
  token: string,
  playlistItemId: string
): Promise<void> {
  await ytFetch(
    `/playlistItems?id=${encodeURIComponent(playlistItemId)}`,
    token,
    {
      method: 'DELETE',
    }
  );
}

/**
 * Computes the minimal sequence of YouTube `playlistItems.update` position moves
 * to transform `currentOrder` into `targetOrder` and executes them sequentially.
 */
export async function savePlaylistOrder(
  token: string,
  playlistId: string,
  currentOrder: PlaylistTrack[],
  targetOrder: PlaylistTrack[],
  onProgress?: (completed: number, total: number) => void
): Promise<void> {
  const simulated = [...currentOrder];
  const operations: Array<{ track: PlaylistTrack; position: number }> = [];

  for (let targetIdx = 0; targetIdx < targetOrder.length; targetIdx++) {
    const desired = targetOrder[targetIdx];
    const currentIdx = simulated.findIndex((item) => item.id === desired.id);
    if (currentIdx !== -1 && currentIdx !== targetIdx) {
      operations.push({ track: desired, position: targetIdx });
      const [moved] = simulated.splice(currentIdx, 1);
      simulated.splice(targetIdx, 0, moved);
    }
  }

  if (operations.length === 0) return;

  for (let i = 0; i < operations.length; i++) {
    const { track, position } = operations[i];
    await ytFetch('/playlistItems?part=snippet', token, {
      method: 'PUT',
      body: JSON.stringify({
        id: track.id,
        snippet: {
          playlistId,
          resourceId: {
            kind: 'youtube#video',
            videoId: track.videoId,
          },
          position,
        },
      }),
    });
    if (onProgress) {
      onProgress(i + 1, operations.length);
    }
  }
}

export function countOrderChanges(
  currentOrder: PlaylistTrack[],
  targetOrder: PlaylistTrack[]
): number {
  const simulated = [...currentOrder];
  let moves = 0;
  for (let targetIdx = 0; targetIdx < targetOrder.length; targetIdx++) {
    const desired = targetOrder[targetIdx];
    const currentIdx = simulated.findIndex((item) => item.id === desired.id);
    if (currentIdx !== -1 && currentIdx !== targetIdx) {
      moves++;
      const [moved] = simulated.splice(currentIdx, 1);
      simulated.splice(targetIdx, 0, moved);
    }
  }
  return moves;
}

function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}
