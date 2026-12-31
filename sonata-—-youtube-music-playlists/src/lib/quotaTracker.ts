export const DAILY_QUOTA_LIMIT = 10000;
export const CREATOR_EMAIL = 'becerrareyesjuanmanuel62@gmail.com';

const LOCAL_STORAGE_KEY = 'sonata_yt_quota_v1';

export interface QuotaSnapshot {
  pacificDate: string;
  usedPoints: number;
  remainingPoints: number;
  limit: number;
  exhausted: boolean;
  requestsCount: number;
  activeUsersToday?: number;
  scope: 'local' | 'shared';
}

type QuotaListener = (snapshot: QuotaSnapshot) => void;
type SharedReporter = (
  pacificDate: string,
  cost: number,
  exhausted?: boolean
) => void;

const listeners = new Set<QuotaListener>();
let sharedReporter: SharedReporter | null = null;
let sharedState: {
  pacificDate: string;
  usedPoints: number;
  exhausted: boolean;
  requestsCount: number;
  activeUsersToday?: number;
} | null = null;

export function isCreatorEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === CREATOR_EMAIL;
}

/**
 * YouTube Data API v3 resets daily quotas at midnight Pacific Time (PT).
 */
export function getPacificDateKey(now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function getYouTubeRequestQuotaCost(
  endpoint: string,
  method = 'GET'
): number {
  const upperMethod = method.toUpperCase();
  const path = endpoint.split('?')[0].toLowerCase();

  if (path.startsWith('/search')) {
    return 100;
  }

  if (
    upperMethod === 'POST' ||
    upperMethod === 'PUT' ||
    upperMethod === 'DELETE'
  ) {
    if (path.startsWith('/playlists') || path.startsWith('/playlistitems')) {
      return 50;
    }
    return 50;
  }

  return 1;
}

function readLocalState(): {
  pacificDate: string;
  usedPoints: number;
  exhausted: boolean;
  requestsCount: number;
} {
  const today = getPacificDateKey();
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      return { pacificDate: today, usedPoints: 0, exhausted: false, requestsCount: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<{
      pacificDate: string;
      usedPoints: number;
      exhausted: boolean;
      requestsCount: number;
    }>;
    if (parsed.pacificDate !== today) {
      return { pacificDate: today, usedPoints: 0, exhausted: false, requestsCount: 0 };
    }
    return {
      pacificDate: today,
      usedPoints: Math.max(0, Number(parsed.usedPoints) || 0),
      exhausted: Boolean(parsed.exhausted),
      requestsCount: Math.max(0, Number(parsed.requestsCount) || 0),
    };
  } catch {
    return { pacificDate: today, usedPoints: 0, exhausted: false, requestsCount: 0 };
  }
}

function writeLocalState(state: {
  pacificDate: string;
  usedPoints: number;
  exhausted: boolean;
  requestsCount: number;
}) {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage limits
  }
}

export function getQuotaSnapshot(): QuotaSnapshot {
  const today = getPacificDateKey();
  if (sharedState && sharedState.pacificDate === today) {
    const usedPoints = sharedState.exhausted
      ? Math.max(DAILY_QUOTA_LIMIT, sharedState.usedPoints)
      : sharedState.usedPoints;
    return {
      pacificDate: today,
      usedPoints,
      remainingPoints: Math.max(0, DAILY_QUOTA_LIMIT - usedPoints),
      limit: DAILY_QUOTA_LIMIT,
      exhausted: sharedState.exhausted || usedPoints >= DAILY_QUOTA_LIMIT,
      requestsCount: sharedState.requestsCount,
      activeUsersToday: sharedState.activeUsersToday,
      scope: 'shared',
    };
  }

  const local = readLocalState();
  const usedPoints = local.exhausted
    ? Math.max(DAILY_QUOTA_LIMIT, local.usedPoints)
    : local.usedPoints;

  return {
    pacificDate: today,
    usedPoints,
    remainingPoints: Math.max(0, DAILY_QUOTA_LIMIT - usedPoints),
    limit: DAILY_QUOTA_LIMIT,
    exhausted: local.exhausted || usedPoints >= DAILY_QUOTA_LIMIT,
    requestsCount: local.requestsCount,
    scope: 'local',
  };
}

function notifyListeners() {
  const snapshot = getQuotaSnapshot();
  for (const listener of listeners) {
    listener(snapshot);
  }
}

export function subscribeQuota(listener: QuotaListener): () => void {
  listeners.add(listener);
  listener(getQuotaSnapshot());
  return () => {
    listeners.delete(listener);
  };
}

export function recordQuotaUsage(endpoint: string, method = 'GET'): number {
  const cost = getYouTubeRequestQuotaCost(endpoint, method);
  const current = readLocalState();
  const next = {
    pacificDate: current.pacificDate,
    usedPoints: current.usedPoints + cost,
    exhausted: current.exhausted,
    requestsCount: current.requestsCount + 1,
  };
  writeLocalState(next);

  if (sharedState && sharedState.pacificDate === current.pacificDate) {
    sharedState = {
      ...sharedState,
      usedPoints: sharedState.usedPoints + cost,
      requestsCount: sharedState.requestsCount + 1,
    };
  }

  if (sharedReporter) {
    sharedReporter(current.pacificDate, cost, false);
  }

  notifyListeners();
  return cost;
}

export function markQuotaExhausted() {
  const current = readLocalState();
  const next = {
    ...current,
    exhausted: true,
    usedPoints: Math.max(DAILY_QUOTA_LIMIT, current.usedPoints),
  };
  writeLocalState(next);

  if (sharedState && sharedState.pacificDate === current.pacificDate) {
    sharedState = {
      ...sharedState,
      exhausted: true,
      usedPoints: Math.max(DAILY_QUOTA_LIMIT, sharedState.usedPoints),
    };
  }

  if (sharedReporter) {
    sharedReporter(current.pacificDate, 0, true);
  }

  notifyListeners();
}

export function setSharedQuotaReporter(reporter: SharedReporter | null) {
  sharedReporter = reporter;
}

export function updateSharedQuotaState(
  next: {
    pacificDate: string;
    usedPoints: number;
    exhausted: boolean;
    requestsCount: number;
    activeUsersToday?: number;
  } | null
) {
  sharedState = next;
  notifyListeners();
}
