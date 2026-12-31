import { User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from './auth';
import { OperationType } from './quotaSync';

export type ThemePresetId =
  | 'crimson'
  | 'ocean'
  | 'emerald'
  | 'amber'
  | 'violet'
  | 'mono'
  | 'custom';

export type SurfaceStyleId = 'obsidian' | 'midnight' | 'slate' | 'warm';
export type RadiusStyleId = 'sharp' | 'default' | 'rounded';
export type WidgetLayoutMode = 'top' | 'cards';

export interface UserPreferences {
  themeId: ThemePresetId;
  surfaceStyle: SurfaceStyleId;
  accentHex: string;
  radiusStyle: RadiusStyleId;
  widgetsEnabled: boolean;
  widgetLayout: WidgetLayoutMode;
  pendingWidgets: string[];
}

export interface ThemePresetDefinition {
  id: Exclude<ThemePresetId, 'custom'>;
  name: string;
  description: string;
  accentHex: string;
  surfaceStyle: SurfaceStyleId;
}

export interface SurfaceStyleDefinition {
  id: SurfaceStyleId;
  name: string;
  bg: string;
  sidebar: string;
  card: string;
  elevated: string;
}

export interface UpcomingWidgetDefinition {
  id: string;
  title: string;
  description: string;
}

export const THEME_PRESETS: ThemePresetDefinition[] = [
  {
    id: 'crimson',
    name: 'Sonata Carmesí',
    description: 'Estilo original de alto contraste',
    accentHex: '#FF3B4E',
    surfaceStyle: 'obsidian',
  },
  {
    id: 'ocean',
    name: 'Obsidiana Azul',
    description: 'Azul eléctrico sobre fondo nocturno',
    accentHex: '#3B82F6',
    surfaceStyle: 'midnight',
  },
  {
    id: 'emerald',
    name: 'Esmeralda Estudio',
    description: 'Verde neón sutil estilo consola DAW',
    accentHex: '#10B981',
    surfaceStyle: 'slate',
  },
  {
    id: 'amber',
    name: 'Ámbar Vinilo',
    description: 'Dorado cálido sobre carbón analógico',
    accentHex: '#F59E0B',
    surfaceStyle: 'warm',
  },
  {
    id: 'violet',
    name: 'Violeta Neón',
    description: 'Púrpura synthwave sobre azul profundo',
    accentHex: '#A855F7',
    surfaceStyle: 'midnight',
  },
  {
    id: 'mono',
    name: 'Monocromo Studio',
    description: 'Plata minimalista sin saturación',
    accentHex: '#E4E4EA',
    surfaceStyle: 'obsidian',
  },
];

export const SURFACE_STYLES: SurfaceStyleDefinition[] = [
  {
    id: 'obsidian',
    name: 'Obsidiana clásica',
    bg: '#09090B',
    sidebar: '#101014',
    card: '#111115',
    elevated: '#181820',
  },
  {
    id: 'midnight',
    name: 'Azul medianoche',
    bg: '#060A14',
    sidebar: '#0B1120',
    card: '#0F172A',
    elevated: '#162038',
  },
  {
    id: 'slate',
    name: 'Pizarra estudio',
    bg: '#060D0B',
    sidebar: '#0A1411',
    card: '#0E1A16',
    elevated: '#142620',
  },
  {
    id: 'warm',
    name: 'Carbón cálido',
    bg: '#0C0A09',
    sidebar: '#120F0D',
    card: '#171412',
    elevated: '#201C19',
  },
];

export const UPCOMING_WIDGET_CATALOG: UpcomingWidgetDefinition[] = [
  {
    id: 'quick_clock',
    title: 'Reloj y temporizador visual',
    description: 'Hora actual y control directo del temporizador de apagado.',
  },
  {
    id: 'favorite_shortcuts',
    title: 'Accesos a listas fijadas',
    description: 'Atajos de 1 toque para abrir o mezclar tus playlists favoritas.',
  },
  {
    id: 'lyrics_pin',
    title: 'Notas y letras fijadas',
    description: 'Consulta rápida de tus letras guardadas sin conexión.',
  },
  {
    id: 'studio_pad',
    title: 'Mini pad / Metrónomo rápido',
    description: 'Metrónomo por BPM y 4 pads de percusión sintetizada en vivo.',
  },
  {
    id: 'listening_pulse',
    title: 'Resumen rápido de escucha',
    description: 'Minutos escuchados, reproducciones y tu top de pistas.',
  },
  {
    id: 'quick_eq',
    title: 'Selector rápido de Ecualizador',
    description: 'Presets de audio (Bass Boost, Voz clara, Noche) y modo Karaoke.',
  },
  {
    id: 'voice_recorder',
    title: 'Grabadora rápida de ideas',
    description: 'Graba notas de voz o melodías y guárdalas en Música local.',
  },
  {
    id: 'recent_history',
    title: 'Historial "Seguir escuchando"',
    description: 'Acceso inmediato a las últimas canciones reproducidas.',
  },
  {
    id: 'pomodoro_focus',
    title: 'Temporizador Pomodoro',
    description: 'Bloques de enfoque y descanso con pausa automática opcional.',
  },
  {
    id: 'chord_notes',
    title: 'Bloc de acordes y metas',
    description: 'Notas musicales rápidas y botones de acordes para tus ideas.',
  },
  {
    id: 'offline_storage',
    title: 'Monitor de espacio offline',
    description: 'Pistas guardadas, playlists locales, letras y uso del dispositivo.',
  },
  {
    id: 'local_yt_playlist',
    title: 'Playlist local de YouTube (Sin cuenta)',
    description:
      'Guarda enlaces de YouTube en este equipo para escucharlos con internet sin iniciar sesión.',
  },
  {
    id: 'gemini_assistant',
    title: 'Asistente Gemini (Solo con internet)',
    description:
      'Da órdenes en lenguaje natural para controlar reproducción, playlists, modos, ecualizador, temporizador y paletas.',
  },
];

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  themeId: 'crimson',
  surfaceStyle: 'obsidian',
  accentHex: '#FF3B4E',
  radiusStyle: 'default',
  widgetsEnabled: false,
  widgetLayout: 'cards',
  pendingWidgets: ['quick_clock', 'favorite_shortcuts', 'quick_eq'],
};

const VALID_THEME_IDS = new Set<ThemePresetId>([
  'crimson',
  'ocean',
  'emerald',
  'amber',
  'violet',
  'mono',
  'custom',
]);
const VALID_SURFACE_IDS = new Set<SurfaceStyleId>([
  'obsidian',
  'midnight',
  'slate',
  'warm',
]);
const VALID_RADIUS_IDS = new Set<RadiusStyleId>([
  'sharp',
  'default',
  'rounded',
]);
const VALID_WIDGET_IDS = new Set(UPCOMING_WIDGET_CATALOG.map((w) => w.id));

function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value);
}

export function sanitizePreferences(
  raw: Partial<UserPreferences> | null | undefined
): UserPreferences {
  const themeId =
    raw?.themeId && VALID_THEME_IDS.has(raw.themeId)
      ? raw.themeId
      : DEFAULT_USER_PREFERENCES.themeId;
  const surfaceStyle =
    raw?.surfaceStyle && VALID_SURFACE_IDS.has(raw.surfaceStyle)
      ? raw.surfaceStyle
      : DEFAULT_USER_PREFERENCES.surfaceStyle;
  const accentHex = isValidHexColor(raw?.accentHex)
    ? raw!.accentHex.toUpperCase()
    : DEFAULT_USER_PREFERENCES.accentHex;
  const radiusStyle =
    raw?.radiusStyle && VALID_RADIUS_IDS.has(raw.radiusStyle)
      ? raw.radiusStyle
      : DEFAULT_USER_PREFERENCES.radiusStyle;
  const widgetsEnabled = Boolean(raw?.widgetsEnabled);
  const widgetLayout: WidgetLayoutMode =
    raw?.widgetLayout === 'top' ? 'top' : 'cards';
  const pendingWidgets = Array.isArray(raw?.pendingWidgets)
    ? Array.from(
        new Set(
          raw.pendingWidgets.filter(
            (id): id is string =>
              typeof id === 'string' && VALID_WIDGET_IDS.has(id)
          )
        )
      ).slice(0, 16)
    : [...DEFAULT_USER_PREFERENCES.pendingWidgets];

  return {
    themeId,
    surfaceStyle,
    accentHex,
    radiusStyle,
    widgetsEnabled,
    widgetLayout,
    pendingWidgets,
  };
}

function getStorageKey(userId?: string | null): string {
  return `sonata_user_prefs_v1_${userId || 'guest'}`;
}

export function loadLocalPreferences(userId?: string | null): UserPreferences {
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    if (!raw) return { ...DEFAULT_USER_PREFERENCES };
    return sanitizePreferences(JSON.parse(raw) as Partial<UserPreferences>);
  } catch {
    return { ...DEFAULT_USER_PREFERENCES };
  }
}

export function saveLocalPreferences(
  userId: string | null | undefined,
  prefs: UserPreferences
): void {
  try {
    const clean = sanitizePreferences(prefs);
    window.localStorage.setItem(getStorageKey(userId), JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPinnedPlaylistIds(userId?: string | null): string[] {
  try {
    const raw = window.localStorage.getItem(
      `sonata_pinned_lists_v1_${userId || 'guest'}`
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string').slice(0, 12)
      : [];
  } catch {
    return [];
  }
}

export function savePinnedPlaylistIds(
  userId: string | null | undefined,
  ids: string[]
): void {
  try {
    window.localStorage.setItem(
      `sonata_pinned_lists_v1_${userId || 'guest'}`,
      JSON.stringify(ids.slice(0, 12))
    );
  } catch {
    // Ignore
  }
}

export function loadUserChordNotes(userId?: string | null): string {
  try {
    return (
      window.localStorage.getItem(
        `sonata_chord_notes_v1_${userId || 'guest'}`
      ) || ''
    );
  } catch {
    return '';
  }
}

export function saveUserChordNotes(
  userId: string | null | undefined,
  notes: string
): void {
  try {
    window.localStorage.setItem(
      `sonata_chord_notes_v1_${userId || 'guest'}`,
      notes.slice(0, 4000)
    );
  } catch {
    // Ignore
  }
}

export type StartPageId = 'home' | 'library' | 'local' | 'studio';

export interface HomeDesktopPrefs {
  startPage: StartPageId;
  showQuickApps: boolean;
  showPlaylists: boolean;
  showRecent: boolean;
  showWidgetsOnHome: boolean;
}

export const DEFAULT_HOME_DESKTOP_PREFS: HomeDesktopPrefs = {
  startPage: 'home',
  showQuickApps: true,
  showPlaylists: true,
  showRecent: true,
  showWidgetsOnHome: true,
};

const VALID_START_PAGES = new Set<StartPageId>([
  'home',
  'library',
  'local',
  'studio',
]);

export function loadHomeDesktopPrefs(userId?: string | null): HomeDesktopPrefs {
  try {
    const raw = window.localStorage.getItem(
      `sonata_home_desktop_v1_${userId || 'guest'}`
    );
    if (!raw) return { ...DEFAULT_HOME_DESKTOP_PREFS };
    const parsed = JSON.parse(raw) as Partial<HomeDesktopPrefs>;
    return {
      startPage:
        parsed.startPage && VALID_START_PAGES.has(parsed.startPage)
          ? parsed.startPage
          : DEFAULT_HOME_DESKTOP_PREFS.startPage,
      showQuickApps:
        typeof parsed.showQuickApps === 'boolean'
          ? parsed.showQuickApps
          : DEFAULT_HOME_DESKTOP_PREFS.showQuickApps,
      showPlaylists:
        typeof parsed.showPlaylists === 'boolean'
          ? parsed.showPlaylists
          : DEFAULT_HOME_DESKTOP_PREFS.showPlaylists,
      showRecent:
        typeof parsed.showRecent === 'boolean'
          ? parsed.showRecent
          : DEFAULT_HOME_DESKTOP_PREFS.showRecent,
      showWidgetsOnHome:
        typeof parsed.showWidgetsOnHome === 'boolean'
          ? parsed.showWidgetsOnHome
          : DEFAULT_HOME_DESKTOP_PREFS.showWidgetsOnHome,
    };
  } catch {
    return { ...DEFAULT_HOME_DESKTOP_PREFS };
  }
}

export function saveHomeDesktopPrefs(
  userId: string | null | undefined,
  prefs: HomeDesktopPrefs
): void {
  try {
    const clean: HomeDesktopPrefs = {
      startPage: VALID_START_PAGES.has(prefs.startPage)
        ? prefs.startPage
        : 'home',
      showQuickApps: Boolean(prefs.showQuickApps),
      showPlaylists: Boolean(prefs.showPlaylists),
      showRecent: Boolean(prefs.showRecent),
      showWidgetsOnHome: Boolean(prefs.showWidgetsOnHome),
    };
    window.localStorage.setItem(
      `sonata_home_desktop_v1_${userId || 'guest'}`,
      JSON.stringify(clean)
    );
  } catch {
    // Ignore
  }
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function mixRgb(
  a: { r: number; g: number; b: number },
  b: { r: number; g: number; b: number },
  ratio: number
): string {
  const r = Math.round(a.r + (b.r - a.r) * ratio);
  const g = Math.round(a.g + (b.g - a.g) * ratio);
  const bl = Math.round(a.b + (b.b - a.b) * ratio);
  return `#${[r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function getRelativeLuminance({ r, g, b }: { r: number; g: number; b: number }): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function applyPreferencesToDocument(prefs: UserPreferences): void {
  if (typeof document === 'undefined') return;
  const clean = sanitizePreferences(prefs);
  const surface =
    SURFACE_STYLES.find((s) => s.id === clean.surfaceStyle) ||
    SURFACE_STYLES[0];
  const rgb = hexToRgb(clean.accentHex);
  const hoverHex = mixRgb(rgb, { r: 255, g: 255, b: 255 }, 0.16);
  const lightTintHex = mixRgb(rgb, { r: 255, g: 255, b: 255 }, 0.28);
  const onAccent = getRelativeLuminance(rgb) > 0.45 ? '#09090B' : '#FFFFFF';

  const root = document.documentElement;
  root.style.setProperty('--sonata-bg', surface.bg);
  root.style.setProperty('--sonata-sidebar', surface.sidebar);
  root.style.setProperty('--sonata-card', surface.card);
  root.style.setProperty('--sonata-elevated', surface.elevated);

  root.style.setProperty('--sonata-accent', clean.accentHex);
  root.style.setProperty('--sonata-accent-hover', hoverHex);
  root.style.setProperty('--sonata-accent-tint', lightTintHex);
  root.style.setProperty('--sonata-on-accent', onAccent);
  root.style.setProperty(
    '--sonata-accent-soft',
    `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.14)`
  );
  root.style.setProperty(
    '--sonata-accent-border',
    `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.42)`
  );

  const isDefault =
    clean.themeId === DEFAULT_USER_PREFERENCES.themeId &&
    clean.surfaceStyle === DEFAULT_USER_PREFERENCES.surfaceStyle &&
    clean.accentHex.toUpperCase() === DEFAULT_USER_PREFERENCES.accentHex &&
    clean.radiusStyle === DEFAULT_USER_PREFERENCES.radiusStyle;

  if (isDefault) {
    root.removeAttribute('data-sonata-themed');
  } else {
    root.setAttribute('data-sonata-themed', 'true');
  }
  root.setAttribute('data-sonata-radius', clean.radiusStyle);
}

function logFirestorePrefsError(
  error: unknown,
  operationType: OperationType,
  path: string
): void {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
  };
  console.error('Firestore Preferences Error: ', JSON.stringify(errInfo));
}

export async function fetchUserPreferencesFromFirestore(
  user: User
): Promise<UserPreferences | null> {
  if (!user.emailVerified) return null;
  const path = `users/${user.uid}/preferences/app`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid, 'preferences', 'app'));
    if (!snap.exists()) return null;
    return sanitizePreferences(snap.data() as Partial<UserPreferences>);
  } catch (error) {
    logFirestorePrefsError(error, OperationType.GET, path);
    return null;
  }
}

export async function saveUserPreferencesToFirestore(
  user: User,
  prefs: UserPreferences
): Promise<boolean> {
  if (!user.emailVerified) return false;
  const clean = sanitizePreferences(prefs);
  const path = `users/${user.uid}/preferences/app`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'preferences', 'app'), {
      userId: user.uid,
      themeId: clean.themeId,
      surfaceStyle: clean.surfaceStyle,
      accentHex: clean.accentHex,
      radiusStyle: clean.radiusStyle,
      widgetsEnabled: clean.widgetsEnabled,
      widgetLayout: clean.widgetLayout,
      pendingWidgets: clean.pendingWidgets,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    logFirestorePrefsError(error, OperationType.WRITE, path);
    return false;
  }
}
