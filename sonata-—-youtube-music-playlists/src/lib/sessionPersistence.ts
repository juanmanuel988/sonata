import { PlayableTrack, RepeatMode } from '../components/YouTubePlayerBar';

const SESSION_KEY = 'sonata_resume_session_v1';
const MAX_STORED_QUEUE = 300;

export interface SavedSessionState {
  queue: PlayableTrack[];
  currentIndex: number;
  currentTime: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  savedAt: number;
}

export function saveResumeSession(state: {
  queue: PlayableTrack[];
  currentIndex: number;
  currentTime: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
}): void {
  try {
    if (typeof window === 'undefined') return;
    const { queue, currentIndex, currentTime, shuffle, repeatMode } = state;
    // Skip persisting purely local blob tracks whose object URLs expire on reload
    const ytOnlyQueue = queue
      .filter((t) => t.source !== 'local' && Boolean(t.videoId))
      .slice(0, MAX_STORED_QUEUE);
    if (ytOnlyQueue.length === 0) return;

    const currentTrack = queue[currentIndex];
    const mappedIdx =
      currentTrack && currentTrack.source !== 'local'
        ? ytOnlyQueue.findIndex(
            (t) =>
              t.id === currentTrack.id && t.videoId === currentTrack.videoId
          )
        : 0;

    const prevRaw = window.localStorage.getItem(SESSION_KEY);
    let preservedTime = 0;
    if (prevRaw && currentTime <= 0) {
      const prev = JSON.parse(prevRaw) as Partial<SavedSessionState>;
      const prevTrack = Array.isArray(prev.queue)
        ? prev.queue[Number(prev.currentIndex) || 0]
        : undefined;
      if (
        prevTrack &&
        currentTrack &&
        prevTrack.videoId === currentTrack.videoId &&
        Number.isFinite(prev.currentTime)
      ) {
        preservedTime = Math.max(0, Number(prev.currentTime) || 0);
      }
    }

    const payload: SavedSessionState = {
      queue: ytOnlyQueue,
      currentIndex: mappedIdx >= 0 ? mappedIdx : 0,
      currentTime:
        Number.isFinite(currentTime) && currentTime > 0
          ? Math.floor(currentTime)
          : Math.floor(preservedTime),
      shuffle,
      repeatMode,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function updateResumeSessionTime(seconds: number): void {
  try {
    if (typeof window === 'undefined' || !Number.isFinite(seconds) || seconds < 0) {
      return;
    }
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<SavedSessionState>;
    if (!Array.isArray(parsed.queue) || parsed.queue.length === 0) return;
    parsed.currentTime = Math.floor(seconds);
    parsed.savedAt = Date.now();
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(parsed));
  } catch {
    // ignore
  }
}

export function loadResumeSession(): SavedSessionState | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSessionState>;
    if (!Array.isArray(parsed.queue) || parsed.queue.length === 0) return null;

    const validQueue = parsed.queue.filter(
      (t): t is PlayableTrack =>
        Boolean(t && typeof t.videoId === 'string' && typeof t.title === 'string')
    );
    if (validQueue.length === 0) return null;

    // Expire very old sessions (> 30 days)
    const savedAt = Number(parsed.savedAt) || 0;
    if (savedAt > 0 && Date.now() - savedAt > 30 * 24 * 60 * 60 * 1000) {
      return null;
    }

    const idx = Math.min(
      Math.max(0, Number(parsed.currentIndex) || 0),
      validQueue.length - 1
    );
    const repeatMode: RepeatMode =
      parsed.repeatMode === 'all' || parsed.repeatMode === 'one'
        ? parsed.repeatMode
        : 'off';

    return {
      queue: validQueue,
      currentIndex: idx,
      currentTime: Math.max(0, Number(parsed.currentTime) || 0),
      shuffle: Boolean(parsed.shuffle),
      repeatMode,
      savedAt,
    };
  } catch {
    return null;
  }
}

export function clearResumeSession(): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}
