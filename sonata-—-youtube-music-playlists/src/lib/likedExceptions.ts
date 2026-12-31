export type LikedExceptionAction = 'include' | 'exclude';

export type LikedExceptionsMap = Record<string, LikedExceptionAction>;

const STORAGE_KEY = 'sonata_liked_exceptions_v1';

const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

export function loadLikedExceptions(): LikedExceptionsMap {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: LikedExceptionsMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof k === 'string' && k.length > 0 && (v === 'include' || v === 'exclude')) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveLikedExceptions(map: LikedExceptionsMap): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
  notify();
}

export function setLikedException(
  videoId: string,
  action: LikedExceptionAction | null
): LikedExceptionsMap {
  const current = loadLikedExceptions();
  if (!action) {
    delete current[videoId];
  } else {
    current[videoId] = action;
  }
  saveLikedExceptions(current);
  return current;
}

export function clearLikedExceptions(): void {
  saveLikedExceptions({});
}

export function subscribeLikedExceptions(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
