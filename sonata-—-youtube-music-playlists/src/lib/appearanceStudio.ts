export type ExtendedBgMode = 'preset' | 'oled' | 'light' | 'lore_engine' | 'custom';
export type FontStyleId = 'studio' | 'editorial' | 'mono' | 'compact';
export type TextScaleId = 'sm' | 'md' | 'lg';
export type DensityId = 'compact' | 'normal' | 'comfortable';
export type AmbientGlowLevel = 'off' | 'subtle' | 'rich';

export interface ExtendedAppearance {
  bgMode: ExtendedBgMode;
  secondaryHex: string;
  gradientAccent: boolean;
  customBg: string;
  customSidebar: string;
  customCard: string;
  customElevated: string;
  customText: string;
  customMuted: string;
  useCustomText: boolean;
  dynamicCoverColor: boolean;
  fontStyle: FontStyleId;
  textScale: TextScaleId;
  density: DensityId;
  glassIntensity: number; // 0-100
  ambientGlow: AmbientGlowLevel;
  backgroundImageDataUrl: string;
  bgBlurPx: number; // 0-32
  bgDimPct: number; // 25-92
  reducedMotion: boolean;
  activeSavedThemeId: string | null;
  // Optional advanced visual features (toggled in Widgets)
  beatReactiveAura: boolean;
  autoDayNight: boolean;
  dayBgMode: ExtendedBgMode;
  nightBgMode: ExtendedBgMode;
  perPlaylistTheme: boolean;
  animatedBg: boolean;
  zenModeEnabled: boolean;
  themeShareEnabled: boolean;
}

export interface SavedUserTheme {
  id: string;
  name: string;
  accentHex: string;
  radiusStyle: 'sharp' | 'default' | 'rounded';
  surfaceStyle: 'obsidian' | 'midnight' | 'slate' | 'warm';
  extended: ExtendedAppearance;
  createdAt: number;
}

export const LORE_ENGINE_PALETTE = {
  name: 'Lore Engine',
  description: 'Índigo cósmico, cian eléctrico, amatista y oro champán',
  accentHex: '#5CD8EE',
  secondaryHex: '#7F48C8',
  goldHex: '#F3E2B8',
  bg: '#0F0C1B',
  sidebar: '#141024',
  card: '#1A1530',
  elevated: '#231D3D',
  text: '#F5EAD0',
  muted: '#A89BB8',
} as const;

export const OLED_PALETTE = {
  bg: '#000000',
  sidebar: '#060608',
  card: '#0C0C10',
  elevated: '#14141B',
  text: '#F4F4F6',
  muted: '#8E8E9B',
} as const;

export const LIGHT_PAPER_PALETTE = {
  bg: '#F4F1EB',
  sidebar: '#EAE6DE',
  card: '#FFFFFF',
  elevated: '#E4DFD5',
  text: '#1B1815',
  muted: '#5D564E',
} as const;

export const DEFAULT_EXTENDED_APPEARANCE: ExtendedAppearance = {
  bgMode: 'preset',
  secondaryHex: '#7F48C8',
  gradientAccent: false,
  customBg: '#0F0C1B',
  customSidebar: '#141024',
  customCard: '#1A1530',
  customElevated: '#231D3D',
  customText: '#F4F4F6',
  customMuted: '#8E8E9B',
  useCustomText: false,
  dynamicCoverColor: false,
  fontStyle: 'studio',
  textScale: 'md',
  density: 'normal',
  glassIntensity: 60,
  ambientGlow: 'subtle',
  backgroundImageDataUrl: '',
  bgBlurPx: 14,
  bgDimPct: 72,
  reducedMotion: false,
  activeSavedThemeId: null,
  beatReactiveAura: false,
  autoDayNight: false,
  dayBgMode: 'light',
  nightBgMode: 'lore_engine',
  perPlaylistTheme: false,
  animatedBg: false,
  zenModeEnabled: false,
  themeShareEnabled: false,
};

function getExtKey(userId?: string | null): string {
  return `sonata_extended_appearance_v1_${userId || 'guest'}`;
}

function getSavedThemesKey(userId?: string | null): string {
  return `sonata_saved_themes_v1_${userId || 'guest'}`;
}

function getPlaylistThemesKey(userId?: string | null): string {
  return `sonata_playlist_themes_v1_${userId || 'guest'}`;
}

function isHex(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v);
}

export function sanitizeExtendedAppearance(
  raw: Partial<ExtendedAppearance> | null | undefined
): ExtendedAppearance {
  const d = DEFAULT_EXTENDED_APPEARANCE;
  if (!raw || typeof raw !== 'object') return { ...d };

  const validBgModes = new Set<ExtendedBgMode>([
    'preset',
    'oled',
    'light',
    'lore_engine',
    'custom',
  ]);
  const validFonts = new Set<FontStyleId>([
    'studio',
    'editorial',
    'mono',
    'compact',
  ]);
  const validScales = new Set<TextScaleId>(['sm', 'md', 'lg']);
  const validDensities = new Set<DensityId>([
    'compact',
    'normal',
    'comfortable',
  ]);
  const validGlows = new Set<AmbientGlowLevel>(['off', 'subtle', 'rich']);

  return {
    bgMode: raw.bgMode && validBgModes.has(raw.bgMode) ? raw.bgMode : d.bgMode,
    secondaryHex: isHex(raw.secondaryHex)
      ? raw.secondaryHex.toUpperCase()
      : d.secondaryHex,
    gradientAccent: Boolean(raw.gradientAccent),
    customBg: isHex(raw.customBg) ? raw.customBg.toUpperCase() : d.customBg,
    customSidebar: isHex(raw.customSidebar)
      ? raw.customSidebar.toUpperCase()
      : d.customSidebar,
    customCard: isHex(raw.customCard)
      ? raw.customCard.toUpperCase()
      : d.customCard,
    customElevated: isHex(raw.customElevated)
      ? raw.customElevated.toUpperCase()
      : d.customElevated,
    customText: isHex(raw.customText)
      ? raw.customText.toUpperCase()
      : d.customText,
    customMuted: isHex(raw.customMuted)
      ? raw.customMuted.toUpperCase()
      : d.customMuted,
    useCustomText: Boolean(raw.useCustomText),
    dynamicCoverColor: Boolean(raw.dynamicCoverColor),
    fontStyle:
      raw.fontStyle && validFonts.has(raw.fontStyle)
        ? raw.fontStyle
        : d.fontStyle,
    textScale:
      raw.textScale && validScales.has(raw.textScale)
        ? raw.textScale
        : d.textScale,
    density:
      raw.density && validDensities.has(raw.density) ? raw.density : d.density,
    glassIntensity: Math.min(
      100,
      Math.max(0, Number.isFinite(raw.glassIntensity) ? Number(raw.glassIntensity) : d.glassIntensity)
    ),
    ambientGlow:
      raw.ambientGlow && validGlows.has(raw.ambientGlow)
        ? raw.ambientGlow
        : d.ambientGlow,
    backgroundImageDataUrl:
      typeof raw.backgroundImageDataUrl === 'string' &&
      raw.backgroundImageDataUrl.length < 1_800_000
        ? raw.backgroundImageDataUrl
        : '',
    bgBlurPx: Math.min(
      32,
      Math.max(0, Number.isFinite(raw.bgBlurPx) ? Number(raw.bgBlurPx) : d.bgBlurPx)
    ),
    bgDimPct: Math.min(
      92,
      Math.max(25, Number.isFinite(raw.bgDimPct) ? Number(raw.bgDimPct) : d.bgDimPct)
    ),
    reducedMotion: Boolean(raw.reducedMotion),
    activeSavedThemeId:
      typeof raw.activeSavedThemeId === 'string'
        ? raw.activeSavedThemeId
        : null,
    beatReactiveAura: Boolean(raw.beatReactiveAura),
    autoDayNight: Boolean(raw.autoDayNight),
    dayBgMode:
      raw.dayBgMode && validBgModes.has(raw.dayBgMode)
        ? raw.dayBgMode
        : d.dayBgMode,
    nightBgMode:
      raw.nightBgMode && validBgModes.has(raw.nightBgMode)
        ? raw.nightBgMode
        : d.nightBgMode,
    perPlaylistTheme: Boolean(raw.perPlaylistTheme),
    animatedBg: Boolean(raw.animatedBg),
    zenModeEnabled: Boolean(raw.zenModeEnabled),
    themeShareEnabled: Boolean(raw.themeShareEnabled),
  };
}

export function loadExtendedAppearance(
  userId?: string | null
): ExtendedAppearance {
  try {
    if (typeof window === 'undefined') return { ...DEFAULT_EXTENDED_APPEARANCE };
    const raw = window.localStorage.getItem(getExtKey(userId));
    if (!raw) return { ...DEFAULT_EXTENDED_APPEARANCE };
    return sanitizeExtendedAppearance(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_EXTENDED_APPEARANCE };
  }
}

export function saveExtendedAppearance(
  userId: string | null | undefined,
  ext: ExtendedAppearance
): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      getExtKey(userId),
      JSON.stringify(sanitizeExtendedAppearance(ext))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function loadSavedUserThemes(userId?: string | null): SavedUserTheme[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(getSavedThemesKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedUserTheme =>
          Boolean(
            item &&
              typeof item.id === 'string' &&
              typeof item.name === 'string' &&
              isHex(item.accentHex) &&
              item.extended
          )
      )
      .map((item) => ({
        ...item,
        extended: sanitizeExtendedAppearance(item.extended),
      }))
      .slice(0, 24);
  } catch {
    return [];
  }
}

export function saveSavedUserThemes(
  userId: string | null | undefined,
  themes: SavedUserTheme[]
): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      getSavedThemesKey(userId),
      JSON.stringify(themes.slice(0, 24))
    );
  } catch {
    // ignore
  }
}

export type PlaylistThemeMap = Record<string, ExtendedBgMode>;

export function loadPlaylistThemeMap(userId?: string | null): PlaylistThemeMap {
  try {
    if (typeof window === 'undefined') return {};
    const raw = window.localStorage.getItem(getPlaylistThemesKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const valid = new Set<ExtendedBgMode>([
      'preset',
      'oled',
      'light',
      'lore_engine',
      'custom',
    ]);
    const out: PlaylistThemeMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && valid.has(v as ExtendedBgMode)) {
        out[k] = v as ExtendedBgMode;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function savePlaylistThemeMap(
  userId: string | null | undefined,
  map: PlaylistThemeMap
): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(getPlaylistThemesKey(userId), JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function encodeThemeToShareUrl(theme: SavedUserTheme): string {
  const payload = {
    n: theme.name.slice(0, 36),
    a: theme.accentHex,
    r: theme.radiusStyle,
    s: theme.surfaceStyle,
    b: theme.extended.bgMode,
    sec: theme.extended.secondaryHex,
    g: theme.extended.gradientAccent ? 1 : 0,
    f: theme.extended.fontStyle,
    ts: theme.extended.textScale,
    dn: theme.extended.density,
    gl: theme.extended.ambientGlow,
    c:
      theme.extended.bgMode === 'custom'
        ? [
            theme.extended.customBg,
            theme.extended.customSidebar,
            theme.extended.customCard,
            theme.extended.customElevated,
          ]
        : undefined,
    ut: theme.extended.useCustomText ? 1 : 0,
    tx: theme.extended.useCustomText
      ? [theme.extended.customText, theme.extended.customMuted]
      : undefined,
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const base =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://sonata.app/';
  return `${base}#sonata-theme=${b64}`;
}

export function decodeThemeFromHash(hash: string): SavedUserTheme | null {
  try {
    const match = hash.match(/sonata-theme=([A-Za-z0-9_-]+)/);
    if (!match) return null;
    const b64 = match[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const bin = atob(b64 + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const p = JSON.parse(json) as Record<string, unknown>;
    const customArr = Array.isArray(p.c) ? (p.c as string[]) : [];
    const textArr = Array.isArray(p.tx) ? (p.tx as string[]) : [];
    return {
      id: `theme_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name:
        typeof p.n === 'string' && p.n.trim()
          ? p.n.trim().slice(0, 40)
          : 'Tema compartido',
      accentHex: isHex(p.a) ? p.a.toUpperCase() : '#5CD8EE',
      radiusStyle:
        p.r === 'sharp' || p.r === 'rounded' ? p.r : 'default',
      surfaceStyle:
        p.s === 'midnight' || p.s === 'slate' || p.s === 'warm'
          ? p.s
          : 'obsidian',
      extended: sanitizeExtendedAppearance({
        bgMode: p.b as ExtendedBgMode,
        secondaryHex: typeof p.sec === 'string' ? p.sec : undefined,
        gradientAccent: Boolean(p.g),
        fontStyle: p.f as FontStyleId,
        textScale: p.ts as TextScaleId,
        density: p.dn as DensityId,
        ambientGlow: p.gl as AmbientGlowLevel,
        customBg: customArr[0],
        customSidebar: customArr[1],
        customCard: customArr[2],
        customElevated: customArr[3],
        useCustomText: Boolean(p.ut),
        customText: textArr[0],
        customMuted: textArr[1],
      }),
      createdAt: Date.now(),
    };
  } catch {
    return null;
  }
}

export function exportThemeJson(theme: SavedUserTheme): string {
  return JSON.stringify(
    {
      format: 'sonata-theme-v1',
      name: theme.name,
      accentHex: theme.accentHex,
      radiusStyle: theme.radiusStyle,
      surfaceStyle: theme.surfaceStyle,
      extended: {
        ...theme.extended,
        // Omit large embedded wallpaper binary for clean sharing
        backgroundImageDataUrl: '',
      },
    },
    null,
    2
  );
}

export function parseImportedThemeJson(rawJson: string): SavedUserTheme {
  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Archivo de tema inválido.');
  }
  const name =
    typeof parsed.name === 'string' && parsed.name.trim()
      ? parsed.name.trim().slice(0, 40)
      : 'Tema importado';
  const accentHex = isHex(parsed.accentHex)
    ? parsed.accentHex.toUpperCase()
    : '#5CD8EE';
  const radiusStyle =
    parsed.radiusStyle === 'sharp' || parsed.radiusStyle === 'rounded'
      ? parsed.radiusStyle
      : 'default';
  const surfaceStyle =
    parsed.surfaceStyle === 'midnight' ||
    parsed.surfaceStyle === 'slate' ||
    parsed.surfaceStyle === 'warm'
      ? parsed.surfaceStyle
      : 'obsidian';

  return {
    id: `theme_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    accentHex,
    radiusStyle,
    surfaceStyle,
    extended: sanitizeExtendedAppearance(
      parsed.extended as Partial<ExtendedAppearance>
    ),
    createdAt: Date.now(),
  };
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

function getLuminance({ r, g, b }: { r: number; g: number; b: number }): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Attempt to extract a vibrant dominant color from an image URL using an offscreen canvas.
 * Falls back cleanly to null if CORS blocks pixel access.
 */
export async function extractVibrantColorFromImage(
  url: string
): Promise<string | null> {
  if (!url || typeof document === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timeout = window.setTimeout(() => resolve(null), 3500);
    img.onload = () => {
      window.clearTimeout(timeout);
      try {
        const canvas = document.createElement('canvas');
        const size = 28;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);
        let bestR = 0;
        let bestG = 0;
        let bestB = 0;
        let bestScore = -1;

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let count = 0;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 200) continue;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const sat = max === 0 ? 0 : (max - min) / max;
          const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
          if (lum > 0.14 && lum < 0.88) {
            sumR += r;
            sumG += g;
            sumB += b;
            count++;
            const score = sat * 1.6 + (1 - Math.abs(lum - 0.55));
            if (score > bestScore && sat > 0.25) {
              bestScore = score;
              bestR = r;
              bestG = g;
              bestB = b;
            }
          }
        }

        if (bestScore > 0) {
          const hex = `#${[bestR, bestG, bestB]
            .map((v) => v.toString(16).padStart(2, '0'))
            .join('')}`;
          resolve(hex.toUpperCase());
        } else if (count > 0) {
          const hex = `#${[
            Math.round(sumR / count),
            Math.round(sumG / count),
            Math.round(sumB / count),
          ]
            .map((v) => v.toString(16).padStart(2, '0'))
            .join('')}`;
          resolve(hex.toUpperCase());
        } else {
          resolve(null);
        }
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };
    img.src = url;
  });
}

export function applyExtendedAppearanceToDocument(
  ext: ExtendedAppearance,
  baseAccentHex: string,
  dynamicAccentOverride?: string | null,
  bgModeOverride?: ExtendedBgMode | null
): void {
  if (typeof document === 'undefined') return;
  const clean = sanitizeExtendedAppearance(ext);
  const root = document.documentElement;
  const effectiveBgMode: ExtendedBgMode = bgModeOverride || clean.bgMode;

  // Apply secondary accent & gradient tokens
  const isEffectiveLore = effectiveBgMode === 'lore_engine';
  const activePrimary =
    clean.dynamicCoverColor && dynamicAccentOverride
      ? dynamicAccentOverride
      : isEffectiveLore && clean.bgMode !== 'lore_engine'
        ? LORE_ENGINE_PALETTE.accentHex
        : baseAccentHex;
  const activeSecondary =
    isEffectiveLore && clean.bgMode !== 'lore_engine'
      ? LORE_ENGINE_PALETTE.secondaryHex
      : clean.secondaryHex;
  const pRgb = hexToRgb(activePrimary);
  const sRgb = hexToRgb(activeSecondary);

  if (
    (clean.dynamicCoverColor && dynamicAccentOverride) ||
    (isEffectiveLore && clean.bgMode !== 'lore_engine')
  ) {
    const hoverHex = mixRgb(pRgb, { r: 255, g: 255, b: 255 }, 0.16);
    const tintHex = mixRgb(pRgb, { r: 255, g: 255, b: 255 }, 0.28);
    const onAccent = getLuminance(pRgb) > 0.45 ? '#09090B' : '#FFFFFF';
    root.style.setProperty('--sonata-accent', activePrimary);
    root.style.setProperty('--sonata-accent-hover', hoverHex);
    root.style.setProperty('--sonata-accent-tint', tintHex);
    root.style.setProperty('--sonata-on-accent', onAccent);
    root.style.setProperty(
      '--sonata-accent-soft',
      `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.15)`
    );
    root.style.setProperty(
      '--sonata-accent-border',
      `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.44)`
    );
    root.setAttribute('data-sonata-themed', 'true');
  }

  root.style.setProperty('--sonata-secondary', activeSecondary);
  root.style.setProperty(
    '--sonata-secondary-soft',
    `rgba(${sRgb.r}, ${sRgb.g}, ${sRgb.b}, 0.16)`
  );
  root.style.setProperty(
    '--sonata-accent-gradient',
    isEffectiveLore
      ? `linear-gradient(135deg, #6F38BA 0%, #2CBAD4 45%, #E0B864 100%)`
      : `linear-gradient(135deg, ${activePrimary} 0%, ${activeSecondary} 100%)`
  );

  // Extended bg modes
  if (effectiveBgMode === 'oled') {
    root.style.setProperty('--sonata-bg', OLED_PALETTE.bg);
    root.style.setProperty('--sonata-sidebar', OLED_PALETTE.sidebar);
    root.style.setProperty('--sonata-card', OLED_PALETTE.card);
    root.style.setProperty('--sonata-elevated', OLED_PALETTE.elevated);
    root.style.setProperty('--sonata-text', OLED_PALETTE.text);
    root.style.setProperty('--sonata-muted', OLED_PALETTE.muted);
    root.setAttribute('data-sonata-themed', 'true');
    root.setAttribute('data-sonata-scheme', 'dark');
  } else if (effectiveBgMode === 'light') {
    root.style.setProperty('--sonata-bg', LIGHT_PAPER_PALETTE.bg);
    root.style.setProperty('--sonata-sidebar', LIGHT_PAPER_PALETTE.sidebar);
    root.style.setProperty('--sonata-card', LIGHT_PAPER_PALETTE.card);
    root.style.setProperty('--sonata-elevated', LIGHT_PAPER_PALETTE.elevated);
    root.style.setProperty('--sonata-text', LIGHT_PAPER_PALETTE.text);
    root.style.setProperty('--sonata-muted', LIGHT_PAPER_PALETTE.muted);
    root.setAttribute('data-sonata-themed', 'true');
    root.setAttribute('data-sonata-scheme', 'light');
  } else if (effectiveBgMode === 'lore_engine') {
    root.style.setProperty('--sonata-bg', LORE_ENGINE_PALETTE.bg);
    root.style.setProperty('--sonata-sidebar', LORE_ENGINE_PALETTE.sidebar);
    root.style.setProperty('--sonata-card', LORE_ENGINE_PALETTE.card);
    root.style.setProperty('--sonata-elevated', LORE_ENGINE_PALETTE.elevated);
    root.style.setProperty('--sonata-text', LORE_ENGINE_PALETTE.text);
    root.style.setProperty('--sonata-muted', LORE_ENGINE_PALETTE.muted);
    root.setAttribute('data-sonata-themed', 'true');
    root.setAttribute('data-sonata-scheme', 'dark');
  } else if (effectiveBgMode === 'custom') {
    root.style.setProperty('--sonata-bg', clean.customBg);
    root.style.setProperty('--sonata-sidebar', clean.customSidebar);
    root.style.setProperty('--sonata-card', clean.customCard);
    root.style.setProperty('--sonata-elevated', clean.customElevated);
    const bgLum = getLuminance(hexToRgb(clean.customBg));
    root.setAttribute('data-sonata-scheme', bgLum > 0.55 ? 'light' : 'dark');
    root.setAttribute('data-sonata-themed', 'true');
  } else {
    root.setAttribute('data-sonata-scheme', 'dark');
    root.style.removeProperty('--sonata-text');
    root.style.removeProperty('--sonata-muted');
  }

  // Optional custom text override
  if (clean.useCustomText) {
    root.style.setProperty('--sonata-text', clean.customText);
    root.style.setProperty('--sonata-muted', clean.customMuted);
    root.setAttribute('data-sonata-custom-text', 'true');
  } else if (effectiveBgMode === 'lore_engine') {
    root.setAttribute('data-sonata-custom-text', 'true');
  } else {
    root.removeAttribute('data-sonata-custom-text');
  }

  // Gradient accent flag
  if (clean.gradientAccent || isEffectiveLore) {
    root.setAttribute('data-sonata-gradient', 'true');
  } else {
    root.removeAttribute('data-sonata-gradient');
  }

  // Lore Engine exclusive animated prismatic buttons & equalizer shimmer
  if (isEffectiveLore && !clean.reducedMotion) {
    root.setAttribute('data-sonata-lore-motion', 'true');
  } else {
    root.removeAttribute('data-sonata-lore-motion');
  }

  // Beat reactive aura flag
  if (clean.beatReactiveAura && !clean.reducedMotion) {
    root.setAttribute('data-sonata-beat', 'true');
  } else {
    root.removeAttribute('data-sonata-beat');
    root.style.setProperty('--sonata-beat-energy', '0');
  }

  // Typography, scale, density, glass, motion
  root.setAttribute('data-sonata-font', clean.fontStyle);
  root.setAttribute('data-sonata-scale', clean.textScale);
  root.setAttribute('data-sonata-density', clean.density);
  root.setAttribute('data-sonata-glow', clean.ambientGlow);
  root.style.setProperty(
    '--sonata-glass-blur',
    `${Math.round((clean.glassIntensity / 100) * 20)}px`
  );
  root.style.setProperty(
    '--sonata-glass-alpha',
    `${Math.max(0.55, Math.min(0.96, 1 - (clean.glassIntensity / 100) * 0.32)).toFixed(2)}`
  );

  if (clean.reducedMotion) {
    root.setAttribute('data-sonata-motion', 'reduced');
  } else {
    root.removeAttribute('data-sonata-motion');
  }
}
