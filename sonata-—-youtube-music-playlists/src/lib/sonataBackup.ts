import { loadLikedExceptions, LikedExceptionsMap, saveLikedExceptions } from './likedExceptions';

const AUTO_QUEUE_KEY = 'sonata_auto_queue_v1';
const FLOATING_WIDGETS_KEY = 'sonata_floating_widgets_v1';
const LIKED_FILTER_MODE_KEY = 'sonata_liked_filter_mode_v1';

export type FloatingWidgetId =
  | 'quick_clock'
  | 'pomodoro_focus'
  | 'quick_eq'
  | 'local_yt_playlist'
  | 'chord_notes';

export const FLOATING_WIDGET_OPTIONS: {
  id: FloatingWidgetId;
  title: string;
  description: string;
}[] = [
  {
    id: 'quick_clock',
    title: 'Mini reloj y apagado',
    description: 'Hora actual y cuenta atrás del temporizador de sueño.',
  },
  {
    id: 'quick_eq',
    title: 'Mini EQ y Karaoke',
    description: 'Cambia presets o activa Karaoke rápido sin subir.',
  },
  {
    id: 'local_yt_playlist',
    title: 'Mini playlist YouTube local',
    description: 'Atajo rápido para reproducir tu playlist guardada en local.',
  },
  {
    id: 'chord_notes',
    title: 'Mini nota rápida',
    description: 'Muestra un extracto de tus acordes o notas musicales.',
  },
  {
    id: 'pomodoro_focus',
    title: 'Mini Pomodoro',
    description: 'Temporizador compacto de enfoque (25/5 min) mientras escuchas.',
  },
];

const VALID_FLOATING_IDS = new Set<FloatingWidgetId>(
  FLOATING_WIDGET_OPTIONS.map((w) => w.id)
);

export function loadAutoQueueEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(AUTO_QUEUE_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export function saveAutoQueueEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(AUTO_QUEUE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export function loadFloatingWidgetIds(): FloatingWidgetId[] {
  try {
    const raw = window.localStorage.getItem(FLOATING_WIDGETS_KEY);
    if (!raw) return ['quick_clock'];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return ['quick_clock'];
    return Array.from(
      new Set(
        parsed.filter(
          (id): id is FloatingWidgetId =>
            typeof id === 'string' && VALID_FLOATING_IDS.has(id as FloatingWidgetId)
        )
      )
    );
  } catch {
    return ['quick_clock'];
  }
}

export function saveFloatingWidgetIds(ids: FloatingWidgetId[]): void {
  try {
    const clean = Array.from(
      new Set(ids.filter((id) => VALID_FLOATING_IDS.has(id)))
    );
    window.localStorage.setItem(FLOATING_WIDGETS_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage errors
  }
}

export interface SonataBackupPayload {
  app: 'Sonata';
  version: 1;
  exportedAt: string;
  localStorage: Record<string, string>;
  likedExceptions: LikedExceptionsMap;
  autoQueueEnabled: boolean;
  floatingWidgetIds: FloatingWidgetId[];
  likedFilterMode: string | null;
}

const BACKUP_KEY_PREFIXES = [
  'sonata_user_prefs_v1_',
  'sonata_home_desktop_v1_',
  'sonata_pinned_lists_v1_',
  'sonata_chord_notes_v1_',
  'sonata_local_yt_playlists',
  'sonata_listening_stats',
  'sonata_liked_exceptions_v1',
  'sonata_liked_filter_mode_v1',
  'sonata_auto_queue_v1',
  'sonata_floating_widgets_v1',
];

function shouldIncludeKey(key: string): boolean {
  return BACKUP_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
}

export function buildSonataBackup(): SonataBackupPayload {
  const entries: Record<string, string> = {};
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !shouldIncludeKey(key)) continue;
      const val = window.localStorage.getItem(key);
      if (val !== null) {
        entries[key] = val;
      }
    }
  } catch {
    // ignore storage read issues
  }

  return {
    app: 'Sonata',
    version: 1,
    exportedAt: new Date().toISOString(),
    localStorage: entries,
    likedExceptions: loadLikedExceptions(),
    autoQueueEnabled: loadAutoQueueEnabled(),
    floatingWidgetIds: loadFloatingWidgetIds(),
    likedFilterMode: (() => {
      try {
        return window.localStorage.getItem(LIKED_FILTER_MODE_KEY);
      } catch {
        return null;
      }
    })(),
  };
}

export function downloadSonataBackup(): { keysCount: number; filename: string } {
  const payload = buildSonataBackup();
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `sonata-respaldo-${dateStamp}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return {
    keysCount: Object.keys(payload.localStorage).length,
    filename,
  };
}

export function importSonataBackupJson(rawJson: string): {
  restoredKeys: number;
} {
  const parsed = JSON.parse(rawJson) as Partial<SonataBackupPayload>;
  if (!parsed || typeof parsed !== 'object' || parsed.app !== 'Sonata') {
    throw new Error('Este archivo no parece ser un respaldo válido de Sonata.');
  }

  let restoredKeys = 0;

  if (parsed.localStorage && typeof parsed.localStorage === 'object') {
    for (const [key, val] of Object.entries(parsed.localStorage)) {
      if (typeof key === 'string' && typeof val === 'string' && shouldIncludeKey(key)) {
        window.localStorage.setItem(key, val);
        restoredKeys += 1;
      }
    }
  }

  if (parsed.likedExceptions && typeof parsed.likedExceptions === 'object') {
    saveLikedExceptions(parsed.likedExceptions);
  }
  if (typeof parsed.autoQueueEnabled === 'boolean') {
    saveAutoQueueEnabled(parsed.autoQueueEnabled);
  }
  if (Array.isArray(parsed.floatingWidgetIds)) {
    saveFloatingWidgetIds(parsed.floatingWidgetIds);
  }
  if (
    parsed.likedFilterMode === 'music' ||
    parsed.likedFilterMode === 'flexible' ||
    parsed.likedFilterMode === 'all'
  ) {
    window.localStorage.setItem(LIKED_FILTER_MODE_KEY, parsed.likedFilterMode);
  }

  return { restoredKeys };
}
