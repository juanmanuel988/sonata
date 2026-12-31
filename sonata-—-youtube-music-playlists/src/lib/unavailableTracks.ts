import { PlaylistTrack } from './youtube';

const UNAVAILABLE_KEY = 'sonata_unavailable_videos_v1';

export interface UnavailableRecord {
  videoId: string;
  reason: string;
  detectedAt: number;
}

export function loadUnavailableMap(): Record<string, UnavailableRecord> {
  try {
    if (typeof window === 'undefined') return {};
    const raw = window.localStorage.getItem(UNAVAILABLE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, UnavailableRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveUnavailableMap(map: Record<string, UnavailableRecord>): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(UNAVAILABLE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function markVideoUnavailable(
  videoId: string,
  reason: string
): Record<string, UnavailableRecord> {
  const map = loadUnavailableMap();
  if (!videoId) return map;
  map[videoId] = {
    videoId,
    reason,
    detectedAt: Date.now(),
  };
  saveUnavailableMap(map);
  return map;
}

export function clearUnavailableVideo(
  videoId: string
): Record<string, UnavailableRecord> {
  const map = loadUnavailableMap();
  if (videoId in map) {
    delete map[videoId];
    saveUnavailableMap(map);
  }
  return map;
}

export function clearAllUnavailableVideos(): Record<string, UnavailableRecord> {
  saveUnavailableMap({});
  return {};
}

export function normalizeTrackSignature(title: string, artist: string): string {
  const cleanTitle = (title || '')
    .toLowerCase()
    .replace(/\((official|video|audio|lyrics?|letra|hd|4k|hq|visualizer|mv)[^)]*\)/gi, '')
    .replace(/\[(official|video|audio|lyrics?|letra|hd|4k|hq|visualizer|mv)[^\]]*\]/gi, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  const cleanArtist = (artist || '')
    .toLowerCase()
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\bvevo\b/gi, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  return `${cleanTitle}__${cleanArtist}`;
}

export interface DuplicateScanResult {
  duplicateIds: Set<string>;
  duplicateGroups: { signature: string; tracks: PlaylistTrack[] }[];
  totalExtras: number;
}

export function findDuplicateTracks(tracks: PlaylistTrack[]): DuplicateScanResult {
  const seenVideoId = new Map<string, PlaylistTrack[]>();
  const seenSig = new Map<string, PlaylistTrack[]>();

  for (const track of tracks) {
    if (track.videoId) {
      const list = seenVideoId.get(track.videoId) || [];
      list.push(track);
      seenVideoId.set(track.videoId, list);
    }
    const sig = normalizeTrackSignature(track.title, track.artist);
    if (sig && sig !== '__') {
      const list = seenSig.get(sig) || [];
      list.push(track);
      seenSig.set(sig, list);
    }
  }

  const duplicateIds = new Set<string>();
  const duplicateGroups: { signature: string; tracks: PlaylistTrack[] }[] = [];
  const countedPairs = new Set<string>();

  for (const [sig, group] of seenSig.entries()) {
    if (group.length > 1) {
      duplicateGroups.push({ signature: sig, tracks: group });
      // Mark all except the first track as removable duplicate extras
      for (let i = 1; i < group.length; i++) {
        duplicateIds.add(group[i].id);
        countedPairs.add(group[i].id);
      }
    }
  }

  for (const [vid, group] of seenVideoId.entries()) {
    if (group.length > 1) {
      const uncounted = group.slice(1).filter((t) => !countedPairs.has(t.id));
      if (uncounted.length > 0) {
        duplicateGroups.push({ signature: `video:${vid}`, tracks: group });
        for (const t of uncounted) {
          duplicateIds.add(t.id);
        }
      }
    }
  }

  return {
    duplicateIds,
    duplicateGroups,
    totalExtras: duplicateIds.size,
  };
}
