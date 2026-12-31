export interface MobilePrefs {
  showBottomNav: boolean;
  hapticsEnabled: boolean;
  wakeLockEnabled: boolean;
  shakeToShuffle: boolean;
  batterySaver: boolean;
  showQuickModes: boolean;
}

export const DEFAULT_MOBILE_PREFS: MobilePrefs = {
  showBottomNav: true,
  hapticsEnabled: true,
  wakeLockEnabled: false,
  shakeToShuffle: false,
  batterySaver: false,
  showQuickModes: true,
};

function getMobilePrefsKey(userId?: string | null): string {
  return `sonata_mobile_prefs_v1_${userId || 'guest'}`;
}

export function loadMobilePrefs(userId?: string | null): MobilePrefs {
  try {
    if (typeof window === 'undefined') return { ...DEFAULT_MOBILE_PREFS };
    const raw = window.localStorage.getItem(getMobilePrefsKey(userId));
    if (!raw) return { ...DEFAULT_MOBILE_PREFS };
    const p = JSON.parse(raw) as Partial<MobilePrefs>;
    return {
      showBottomNav: p.showBottomNav ?? true,
      hapticsEnabled: p.hapticsEnabled ?? true,
      wakeLockEnabled: Boolean(p.wakeLockEnabled),
      shakeToShuffle: Boolean(p.shakeToShuffle),
      batterySaver: Boolean(p.batterySaver),
      showQuickModes: p.showQuickModes ?? true,
    };
  } catch {
    return { ...DEFAULT_MOBILE_PREFS };
  }
}

export function saveMobilePrefs(
  userId: string | null | undefined,
  prefs: MobilePrefs
): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(getMobilePrefsKey(userId), JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

let hapticsAllowedGlobal = true;
export function setHapticsEnabledGlobal(enabled: boolean): void {
  hapticsAllowedGlobal = enabled;
}

export function triggerHaptic(durationMs = 12): void {
  if (!hapticsAllowedGlobal) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(durationMs);
    }
  } catch {
    // unsupported browser
  }
}

export async function nativeShareOrCopy(payload: {
  title: string;
  text?: string;
  url: string;
}): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function'
    ) {
      await navigator.share(payload);
      return 'shared';
    }
  } catch (err) {
    // If user cancelled share sheet, don't overwrite clipboard
    if (err instanceof Error && err.name === 'AbortError') {
      return 'shared';
    }
  }
  try {
    await navigator.clipboard.writeText(payload.url);
    return 'copied';
  } catch {
    return 'failed';
  }
}

export async function checkStoragePersisted(): Promise<boolean> {
  try {
    if (navigator.storage && typeof navigator.storage.persisted === 'function') {
      return await navigator.storage.persisted();
    }
  } catch {
    // ignore
  }
  return false;
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      return await navigator.storage.persist();
    }
  } catch {
    // ignore
  }
  return false;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

let activeWakeLockSentinel: WakeLockSentinel | null = null;

export async function acquireWakeLock(): Promise<boolean> {
  try {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinel> };
    };
    if (!nav.wakeLock) return false;
    if (activeWakeLockSentinel && !activeWakeLockSentinel.released) return true;
    activeWakeLockSentinel = await nav.wakeLock.request('screen');
    activeWakeLockSentinel.addEventListener('release', () => {
      activeWakeLockSentinel = null;
    });
    return true;
  } catch {
    return false;
  }
}

export async function releaseWakeLock(): Promise<void> {
  try {
    if (activeWakeLockSentinel && !activeWakeLockSentinel.released) {
      await activeWakeLockSentinel.release();
    }
  } catch {
    // ignore
  } finally {
    activeWakeLockSentinel = null;
  }
}
