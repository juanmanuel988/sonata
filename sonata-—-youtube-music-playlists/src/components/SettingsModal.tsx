import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CarFront,
  Check,
  Download,
  Gamepad2,
  Image as ImageIcon,
  Keyboard,
  LayoutGrid,
  Palette,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_MOBILE_PREFS,
  getNotificationPermission,
  MobilePrefs,
  requestNotificationPermission,
  requestPersistentStorage,
  triggerHaptic,
} from '../lib/mobileFeatures';
import {
  AmbientGlowLevel,
  DEFAULT_EXTENDED_APPEARANCE,
  DensityId,
  exportThemeJson,
  ExtendedAppearance,
  ExtendedBgMode,
  FontStyleId,
  LORE_ENGINE_PALETTE,
  parseImportedThemeJson,
  SavedUserTheme,
  TextScaleId,
} from '../lib/appearanceStudio';
import {
  downloadSonataBackup,
  FLOATING_WIDGET_OPTIONS,
  FloatingWidgetId,
  importSonataBackupJson,
} from '../lib/sonataBackup';
import {
  HomeDesktopPrefs,
  RadiusStyleId,
  StartPageId,
  SURFACE_STYLES,
  SurfaceStyleId,
  THEME_PRESETS,
  UPCOMING_WIDGET_CATALOG,
  UserPreferences,
  WidgetLayoutMode,
} from '../lib/userPreferences';
import { SilverGoldDiscIcon } from './SecretUserDiscModal';

interface SettingsModalProps {
  open: boolean;
  initialTab?: 'appearance' | 'widgets' | 'extras';
  preferences: UserPreferences;
  extendedAppearance?: ExtendedAppearance;
  savedThemes?: SavedUserTheme[];
  dynamicAccentHex?: string | null;
  homePreferences: HomeDesktopPrefs;
  autoQueueEnabled: boolean;
  floatingWidgetIds: FloatingWidgetId[];
  likedExceptionsCount: number;
  userEmail?: string | null;
  isSignedIn: boolean;
  isSavingCloud: boolean;
  onChangePreferences: (next: UserPreferences) => void;
  onChangeExtendedAppearance?: (next: ExtendedAppearance) => void;
  onSaveCurrentTheme?: (name: string) => void;
  onApplySavedTheme?: (theme: SavedUserTheme) => void;
  onDeleteSavedTheme?: (id: string) => void;
  onImportSavedTheme?: (theme: SavedUserTheme) => void;
  onShareTheme?: (theme: SavedUserTheme) => void;
  onOpenZenMode?: () => void;
  onChangeHomePreferences: (next: HomeDesktopPrefs) => void;
  onChangeAutoQueue: (enabled: boolean) => void;
  onChangeFloatingWidgetIds: (ids: FloatingWidgetId[]) => void;
  onClearLikedExceptions: () => void;
  onResetPreferences: () => void;
  onOpenSecretDisc?: () => void;
  onNotify?: (type: 'info' | 'error', text: string) => void;
  onBackupRestored?: () => void;
  mobilePrefs?: MobilePrefs;
  onChangeMobilePrefs?: (next: MobilePrefs) => void;
  onOpenGamingMode?: () => void;
  onOpenDriveMode?: () => void;
  onClose: () => void;
}

const CUSTOM_ACCENT_SWATCHES = [
  '#FF3B4E',
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#A855F7',
  '#EC4899',
  '#06B6D4',
  '#E4E4EA',
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialTab = 'appearance',
  preferences,
  extendedAppearance = DEFAULT_EXTENDED_APPEARANCE,
  savedThemes = [],
  dynamicAccentHex = null,
  homePreferences,
  autoQueueEnabled,
  floatingWidgetIds,
  likedExceptionsCount,
  userEmail,
  isSignedIn,
  isSavingCloud,
  onChangePreferences,
  onChangeExtendedAppearance,
  onSaveCurrentTheme,
  onApplySavedTheme,
  onDeleteSavedTheme,
  onImportSavedTheme,
  onShareTheme,
  onOpenZenMode,
  onChangeHomePreferences,
  onChangeAutoQueue,
  onChangeFloatingWidgetIds,
  onClearLikedExceptions,
  onResetPreferences,
  onOpenSecretDisc,
  onNotify,
  onBackupRestored,
  mobilePrefs = DEFAULT_MOBILE_PREFS,
  onChangeMobilePrefs,
  onOpenGamingMode,
  onOpenDriveMode,
  onClose,
}) => {
  const [activeSection, setActiveSection] = useState<
    'appearance' | 'widgets' | 'extras'
  >(initialTab);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [newThemeName, setNewThemeName] = useState('');
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const themeImportInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setActiveSection(initialTab);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, initialTab, onClose]);

  if (!open) return null;

  const toggleWidgetSlot = (widgetId: string) => {
    const exists = preferences.pendingWidgets.includes(widgetId);
    const nextWidgets = exists
      ? preferences.pendingWidgets.filter((id) => id !== widgetId)
      : [...preferences.pendingWidgets, widgetId].slice(0, 16);
    onChangePreferences({
      ...preferences,
      pendingWidgets: nextWidgets,
    });
  };

  const toggleFloatingWidget = (id: FloatingWidgetId) => {
    const exists = floatingWidgetIds.includes(id);
    const next = exists
      ? floatingWidgetIds.filter((item) => item !== id)
      : [...floatingWidgetIds, id];
    onChangeFloatingWidgetIds(next);
  };

  const handleExportBackup = () => {
    try {
      const { filename } = downloadSonataBackup();
      onNotify?.('info', `Respaldo descargado: ${filename}`);
    } catch {
      onNotify?.('error', 'No se pudo generar el archivo de respaldo.');
    }
  };

  const handleImportBackupFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      importSonataBackupJson(text);
      onNotify?.('info', 'Respaldo restaurado correctamente.');
      onBackupRestored?.();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo importar el archivo de respaldo.';
      onNotify?.('error', msg);
    }
  };

  const handleCheckUpdate = async () => {
    setIsCheckingUpdate(true);
    try {
      const hasUpdate = await window.__SONATA_CHECK_SW_UPDATE__?.();
      if (!hasUpdate) {
        onNotify?.('info', 'Ya estás usando la versión más reciente disponible.');
      }
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const updateExt = (patch: Partial<ExtendedAppearance>) => {
    onChangeExtendedAppearance?.({
      ...extendedAppearance,
      activeSavedThemeId: null,
      ...patch,
    });
  };

  const handleActivateLoreEngine = () => {
    onChangePreferences({
      ...preferences,
      themeId: 'custom',
      accentHex: LORE_ENGINE_PALETTE.accentHex,
      surfaceStyle: 'midnight',
    });
    onChangeExtendedAppearance?.({
      ...extendedAppearance,
      bgMode: 'lore_engine',
      secondaryHex: LORE_ENGINE_PALETTE.secondaryHex,
      gradientAccent: true,
      ambientGlow: 'rich',
      useCustomText: false,
      activeSavedThemeId: null,
    });
    onNotify?.('info', 'Paleta Lore Engine activada.');
  };

  const handleWallpaperUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify?.('error', 'Selecciona una imagen válida (JPG, PNG o WebP).');
      return;
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('Imagen no compatible.'));
          img.onload = () => {
            const maxDim = 1400;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('No se pudo procesar la imagen.'));
              return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.8));
          };
          img.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
      });
      if (dataUrl.length > 1_700_000) {
        onNotify?.('error', 'La imagen sigue siendo muy pesada. Prueba una más pequeña.');
        return;
      }
      updateExt({ backgroundImageDataUrl: dataUrl });
      onNotify?.('info', 'Fondo de pantalla aplicado.');
    } catch (err) {
      onNotify?.(
        'error',
        err instanceof Error ? err.message : 'No se pudo cargar el fondo.'
      );
    }
  };

  const handleSaveTheme = () => {
    const trimmed = newThemeName.trim();
    if (!trimmed) {
      onNotify?.('error', 'Escribe un nombre para guardar tu tema.');
      return;
    }
    onSaveCurrentTheme?.(trimmed.slice(0, 40));
    setNewThemeName('');
  };

  const handleExportSingleTheme = (theme: SavedUserTheme) => {
    try {
      const json = exportThemeJson(theme);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = theme.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      a.download = `sonata-tema-${safeName || 'personal'}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onNotify?.('info', `Tema «${theme.name}» exportado.`);
    } catch {
      onNotify?.('error', 'No se pudo exportar el tema.');
    }
  };

  const handleImportThemeFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseImportedThemeJson(text);
      onImportSavedTheme?.(imported);
      onNotify?.('info', `Tema «${imported.name}» importado y aplicado.`);
    } catch (err) {
      onNotify?.(
        'error',
        err instanceof Error ? err.message : 'No se pudo importar el tema.'
      );
    }
  };

  const isLoreActive = extendedAppearance.bgMode === 'lore_engine';
  const previewPrimary =
    extendedAppearance.dynamicCoverColor && dynamicAccentHex
      ? dynamicAccentHex
      : preferences.accentHex;
  const previewGradient = isLoreActive
    ? `linear-gradient(135deg, ${LORE_ENGINE_PALETTE.secondaryHex} 0%, ${previewPrimary} 55%, ${LORE_ENGINE_PALETTE.goldHex} 100%)`
    : `linear-gradient(135deg, ${previewPrimary} 0%, ${extendedAppearance.secondaryHex} 100%)`;
  const previewBg =
    extendedAppearance.bgMode === 'oled'
      ? '#000000'
      : extendedAppearance.bgMode === 'light'
        ? '#F4F1EB'
        : isLoreActive
          ? LORE_ENGINE_PALETTE.bg
          : extendedAppearance.bgMode === 'custom'
            ? extendedAppearance.customBg
            : (
                SURFACE_STYLES.find((s) => s.id === preferences.surfaceStyle) ||
                SURFACE_STYLES[0]
              ).bg;
  const previewCard =
    extendedAppearance.bgMode === 'oled'
      ? '#0C0C10'
      : extendedAppearance.bgMode === 'light'
        ? '#FFFFFF'
        : isLoreActive
          ? LORE_ENGINE_PALETTE.card
          : extendedAppearance.bgMode === 'custom'
            ? extendedAppearance.customCard
            : '#14141A';
  const previewText = extendedAppearance.useCustomText
    ? extendedAppearance.customText
    : extendedAppearance.bgMode === 'light'
      ? '#1B1815'
      : isLoreActive
        ? LORE_ENGINE_PALETTE.text
        : '#F4F4F6';
  const previewMuted = extendedAppearance.useCustomText
    ? extendedAppearance.customMuted
    : extendedAppearance.bgMode === 'light'
      ? '#5D564E'
      : isLoreActive
        ? LORE_ENGINE_PALETTE.muted
        : '#8E8E9B';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Ajustes de cuenta y apariencia"
    >
      <div
        className="w-full max-w-2xl max-h-[86dvh] rounded-2xl border border-white/[0.1] bg-[#101014] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-white/[0.06] border border-white/[0.08] flex items-center justify-center shrink-0">
              <Settings className="h-4 w-4 text-[#FF5263]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white tracking-tight">
                Ajustes personales
              </h2>
              <p className="text-xs text-[#8E8E9B] truncate">
                {isSignedIn
                  ? `Solo para tu cuenta (${userEmail || 'sesión activa'}) · No afecta a otros usuarios`
                  : 'Guardado solo en este dispositivo · No afecta a otros usuarios'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isSavingCloud && (
              <span className="text-[11px] text-[#9898A6] hidden sm:inline">
                Guardando…
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ajustes"
              className="p-2 rounded-lg text-[#8E8E9B] hover:bg-white/8 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="px-5 py-2.5 border-b border-white/[0.06] bg-[#0C0C10] flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveSection('appearance')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              activeSection === 'appearance'
                ? 'bg-[#FF3B4E] text-white'
                : 'text-[#9898A6] hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            <Palette className="h-3.5 w-3.5" />
            <span>Colores y estilo visual</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('widgets')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              activeSection === 'widgets'
                ? 'bg-[#FF3B4E] text-white'
                : 'text-[#9898A6] hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>Widgets</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('extras')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              activeSection === 'extras'
                ? 'bg-[#FF3B4E] text-white'
                : 'text-[#9898A6] hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Extras y respaldo</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {activeSection === 'appearance' ? (
            <>
              {/* Live Mini Preview */}
              <section
                className="rounded-2xl border border-white/10 p-4 relative overflow-hidden"
                style={{ backgroundColor: previewBg }}
              >
                <div
                  className="pointer-events-none absolute -top-12 -left-10 h-36 w-52 rounded-full blur-3xl opacity-35"
                  style={{ backgroundColor: previewPrimary }}
                />
                <div
                  className="pointer-events-none absolute -bottom-10 -right-8 h-32 w-48 rounded-full blur-3xl opacity-30"
                  style={{ backgroundColor: extendedAppearance.secondaryHex }}
                />
                <div className="relative flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="h-11 w-11 rounded-xl flex items-center justify-center shrink-0 shadow-md"
                      style={{
                        background: extendedAppearance.gradientAccent
                          ? previewGradient
                          : previewPrimary,
                      }}
                    >
                      <div className="flex items-end gap-0.5 h-4">
                        <span className="w-1 h-2.5 bg-white/95 rounded-full eq-bar-1" />
                        <span className="w-1 h-4 bg-white rounded-full eq-bar-2" />
                        <span className="w-1 h-3 bg-white/90 rounded-full eq-bar-3" />
                      </div>
                    </div>
                    <div className="min-w-0">
                      <p
                        className="text-[10px] font-semibold uppercase tracking-wider"
                        style={{ color: previewMuted }}
                      >
                        Vista previa en vivo
                      </p>
                      <p
                        className="text-sm font-bold truncate"
                        style={{ color: previewText }}
                      >
                        {isLoreActive
                          ? 'Sonata · Lore Engine'
                          : extendedAppearance.bgMode === 'oled'
                            ? 'Sonata · Negro OLED'
                            : extendedAppearance.bgMode === 'light'
                              ? 'Sonata · Papel Claro'
                              : 'Sonata · Tu estilo'}
                      </p>
                    </div>
                  </div>
                  <div
                    className="px-3 py-1.5 rounded-lg text-[11px] font-semibold text-white shrink-0"
                    style={{
                      background: extendedAppearance.gradientAccent
                        ? previewGradient
                        : previewPrimary,
                    }}
                  >
                    Reproducir
                  </div>
                </div>
                <div
                  className="relative mt-3 rounded-xl border border-white/10 px-3 py-2 flex items-center justify-between gap-3"
                  style={{ backgroundColor: previewCard }}
                >
                  <div className="min-w-0">
                    <p
                      className="text-xs font-semibold truncate"
                      style={{ color: previewText }}
                    >
                      Ecos de Medianoche
                    </p>
                    <p
                      className="text-[11px] truncate"
                      style={{ color: previewMuted }}
                    >
                      {extendedAppearance.dynamicCoverColor
                        ? 'Color dinámico desde portada activo'
                        : 'Tu biblioteca personal · Sin anuncios'}
                    </p>
                  </div>
                  <span
                    className="text-[11px] font-[var(--font-mono)] tabular-nums shrink-0"
                    style={{ color: previewMuted }}
                  >
                    03:42
                  </span>
                </div>
              </section>

              {/* Signature Theme: Lore Engine */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#5CD8EE]" />
                      <span>Paleta de autor: Lore Engine</span>
                    </h3>
                    <p className="text-xs text-[#8E8E9B]">
                      Extraída de tu identidad: índigo cósmico, amatista, cian eléctrico y oro champán.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onResetPreferences}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 hover:bg-white/6 text-xs font-medium text-[#B3B3BE] hover:text-white transition-colors shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restablecer</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleActivateLoreEngine}
                  className={`w-full rounded-2xl p-3 border text-left transition-all flex items-center justify-between gap-3 relative overflow-hidden ${
                    isLoreActive
                      ? 'border-[#5CD8EE]/70 ring-1 ring-[#5CD8EE]/35'
                      : 'border-white/12 hover:border-[#7F48C8]/60'
                  }`}
                  style={{
                    background:
                      'linear-gradient(125deg, #0F0C1B 0%, #1A1530 55%, #231D3D 100%)',
                  }}
                >
                  <div
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5"
                    style={{
                      background:
                        'linear-gradient(90deg, #7F48C8 0%, #5CD8EE 52%, #F3E2B8 100%)',
                    }}
                  />
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src="/assets/aistudio/Gemini_Generated_Image_v34aarv34aarv34a_c4879634.jpg"
                      alt="Lore Engine"
                      className="h-14 w-20 rounded-xl object-cover border border-white/15 shrink-0"
                    />
                    <div className="min-w-0 space-y-1">
                      <p
                        className="text-sm font-bold tracking-wide truncate"
                        style={{ color: LORE_ENGINE_PALETTE.text }}
                      >
                        Lore Engine
                      </p>
                      <p
                        className="text-[11px] truncate"
                        style={{ color: LORE_ENGINE_PALETTE.muted }}
                      >
                        Degradado prismático, aura intensa y tipografía en oro champán.
                      </p>
                      <div className="flex items-center gap-1.5 pt-0.5">
                        {[
                          LORE_ENGINE_PALETTE.bg,
                          LORE_ENGINE_PALETTE.secondaryHex,
                          LORE_ENGINE_PALETTE.accentHex,
                          LORE_ENGINE_PALETTE.goldHex,
                        ].map((hex) => (
                          <span
                            key={hex}
                            title={hex}
                            className="h-3.5 w-3.5 rounded-full border border-white/25"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                  <span
                    className="px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 whitespace-nowrap"
                    style={{
                      background: isLoreActive
                        ? 'linear-gradient(135deg, #7F48C8 0%, #5CD8EE 60%, #F3E2B8 100%)'
                        : 'rgba(92, 216, 238, 0.16)',
                      color: isLoreActive ? '#0F0C1B' : '#5CD8EE',
                    }}
                  >
                    {isLoreActive ? 'Activo' : 'Activar'}
                  </span>
                </button>
              </section>

              {/* Extended Surface Modes */}
              <section className="pt-4 border-t border-white/[0.07] space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Modo de fondo extendido
                  </h3>
                  <p className="text-xs text-[#8E8E9B]">
                    Prueba Negro puro OLED para pantallas oscuras, Papel claro de día o arma tu propia paleta.
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {(
                    [
                      { id: 'preset', label: 'Preset' },
                      { id: 'oled', label: 'OLED' },
                      { id: 'light', label: 'Papel claro' },
                      { id: 'lore_engine', label: 'Lore Engine' },
                      { id: 'custom', label: 'Manual' },
                    ] as { id: ExtendedBgMode; label: string }[]
                  ).map((mode) => {
                    const active = extendedAppearance.bgMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => {
                          if (mode.id === 'lore_engine') {
                            handleActivateLoreEngine();
                            return;
                          }
                          if (mode.id === 'oled') {
                            onChangePreferences({
                              ...preferences,
                              themeId: 'custom',
                              surfaceStyle: 'obsidian',
                            });
                          } else if (mode.id === 'light') {
                            onChangePreferences({
                              ...preferences,
                              themeId: 'custom',
                            });
                          } else if (mode.id === 'custom') {
                            onChangePreferences({
                              ...preferences,
                              themeId: 'custom',
                            });
                          }
                          updateExt({
                            bgMode: mode.id,
                            ...(mode.id === 'preset'
                              ? { useCustomText: false }
                              : {}),
                          });
                        }}
                        className={`px-2.5 py-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/50 text-white'
                            : 'bg-[#14141A] border-white/[0.07] text-[#B3B3BE] hover:text-white'
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Curated Palettes */}
              <section className="pt-4 border-t border-white/[0.07] space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Estilos predefinidos
                  </h3>
                  <p className="text-xs text-[#8E8E9B]">
                    Cambia al instante el color principal y el tono del fondo solo para ti.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {THEME_PRESETS.map((preset) => {
                    const surface =
                      SURFACE_STYLES.find((s) => s.id === preset.surfaceStyle) ||
                      SURFACE_STYLES[0];
                    const isSelected =
                      extendedAppearance.bgMode === 'preset' &&
                      preferences.themeId === preset.id &&
                      preferences.accentHex.toUpperCase() ===
                        preset.accentHex.toUpperCase() &&
                      preferences.surfaceStyle === preset.surfaceStyle;

                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          onChangePreferences({
                            ...preferences,
                            themeId: preset.id,
                            accentHex: preset.accentHex,
                            surfaceStyle: preset.surfaceStyle,
                          });
                          updateExt({
                            bgMode: 'preset',
                            useCustomText: false,
                          });
                        }}
                        className={`flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-colors ${
                          isSelected
                            ? 'bg-white/[0.08] border-white/30'
                            : 'bg-[#14141A] border-white/[0.07] hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="h-9 w-9 rounded-lg border border-white/15 flex items-center justify-center shrink-0"
                            style={{ backgroundColor: surface.bg }}
                          >
                            <span
                              className="h-4 w-4 rounded-full shadow-sm"
                              style={{ backgroundColor: preset.accentHex }}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {preset.name}
                            </p>
                            <p className="text-[11px] text-[#8E8E9B] truncate">
                              {preset.description}
                            </p>
                          </div>
                        </div>
                        {isSelected && (
                          <Check className="h-4 w-4 text-white shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Advanced Custom Palette: Primary, Secondary, Gradient & Dynamic Cover Color */}
              <section className="pt-4 border-t border-white/[0.07] space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Paleta avanzada y color dinámico
                  </h3>
                  <p className="text-xs text-[#8E8E9B]">
                    Combina dos colores en degradado o deja que Sonata adopte el tono de la portada que suena.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-white/10 bg-[#14141A] cursor-pointer">
                    <input
                      type="color"
                      value={preferences.accentHex}
                      onChange={(e) =>
                        onChangePreferences({
                          ...preferences,
                          themeId: 'custom',
                          accentHex: e.target.value.toUpperCase(),
                        })
                      }
                      aria-label="Color principal"
                      className="h-6 w-6 rounded cursor-pointer bg-transparent border-0 p-0"
                    />
                    <span className="text-[11px] text-[#8E8E9B]">Principal</span>
                    <span className="text-xs font-[var(--font-mono)] text-white uppercase tabular-nums">
                      {preferences.accentHex}
                    </span>
                  </label>

                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-white/10 bg-[#14141A] cursor-pointer">
                    <input
                      type="color"
                      value={extendedAppearance.secondaryHex}
                      onChange={(e) =>
                        updateExt({
                          secondaryHex: e.target.value.toUpperCase(),
                        })
                      }
                      aria-label="Color secundario"
                      className="h-6 w-6 rounded cursor-pointer bg-transparent border-0 p-0"
                    />
                    <span className="text-[11px] text-[#8E8E9B]">Secundario</span>
                    <span className="text-xs font-[var(--font-mono)] text-white uppercase tabular-nums">
                      {extendedAppearance.secondaryHex}
                    </span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[...CUSTOM_ACCENT_SWATCHES, '#5CD8EE', '#7F48C8', '#F3E2B8'].map(
                    (hex) => {
                      const active =
                        preferences.accentHex.toUpperCase() ===
                        hex.toUpperCase();
                      return (
                        <button
                          key={hex}
                          type="button"
                          onClick={() =>
                            onChangePreferences({
                              ...preferences,
                              themeId: 'custom',
                              accentHex: hex,
                            })
                          }
                          aria-label={`Color ${hex}`}
                          className={`h-7 w-7 rounded-full border transition-transform ${
                            active
                              ? 'scale-110 border-white ring-2 ring-white/30'
                              : 'border-white/20 hover:scale-105'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      );
                    }
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateExt({
                        gradientAccent: !extendedAppearance.gradientAccent,
                      })
                    }
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left text-xs transition-colors ${
                      extendedAppearance.gradientAccent
                        ? 'bg-white/[0.08] border-white/25 text-white'
                        : 'bg-[#14141A] border-white/[0.07] text-[#8E8E9B] hover:text-white'
                    }`}
                  >
                    <span>Degradado prismático en botones</span>
                    <span
                      className={`h-4 w-4 rounded flex items-center justify-center border shrink-0 ${
                        extendedAppearance.gradientAccent
                          ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                          : 'border-white/20 bg-[#09090B]'
                      }`}
                    >
                      {extendedAppearance.gradientAccent && (
                        <Check className="h-3 w-3" />
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updateExt({
                        dynamicCoverColor: !extendedAppearance.dynamicCoverColor,
                      })
                    }
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left text-xs transition-colors ${
                      extendedAppearance.dynamicCoverColor
                        ? 'bg-white/[0.08] border-white/25 text-white'
                        : 'bg-[#14141A] border-white/[0.07] text-[#8E8E9B] hover:text-white'
                    }`}
                  >
                    <span>Color dinámico según la portada</span>
                    <span
                      className={`h-4 w-4 rounded flex items-center justify-center border shrink-0 ${
                        extendedAppearance.dynamicCoverColor
                          ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                          : 'border-white/20 bg-[#09090B]'
                      }`}
                    >
                      {extendedAppearance.dynamicCoverColor && (
                        <Check className="h-3 w-3" />
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updateExt({
                        useCustomText: !extendedAppearance.useCustomText,
                      })
                    }
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left text-xs transition-colors sm:col-span-2 ${
                      extendedAppearance.useCustomText
                        ? 'bg-white/[0.08] border-white/25 text-white'
                        : 'bg-[#14141A] border-white/[0.07] text-[#8E8E9B] hover:text-white'
                    }`}
                  >
                    <span>Personalizar colores de texto (principal y secundario)</span>
                    <span
                      className={`h-4 w-4 rounded flex items-center justify-center border shrink-0 ${
                        extendedAppearance.useCustomText
                          ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                          : 'border-white/20 bg-[#09090B]'
                      }`}
                    >
                      {extendedAppearance.useCustomText && (
                        <Check className="h-3 w-3" />
                      )}
                    </span>
                  </button>
                </div>

                {/* Manual Surface & Text Color Pickers */}
                {(extendedAppearance.bgMode === 'custom' ||
                  extendedAppearance.useCustomText) && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                    {extendedAppearance.bgMode === 'custom' && (
                      <>
                        {(
                          [
                            { key: 'customBg', label: 'Fondo base' },
                            { key: 'customSidebar', label: 'Barra lateral' },
                            { key: 'customCard', label: 'Tarjetas' },
                            { key: 'customElevated', label: 'Elevado' },
                          ] as {
                            key:
                              | 'customBg'
                              | 'customSidebar'
                              | 'customCard'
                              | 'customElevated';
                            label: string;
                          }[]
                        ).map((field) => (
                          <label
                            key={field.key}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-white/10 bg-[#14141A] cursor-pointer text-xs"
                          >
                            <span className="text-[#B3B3BE] truncate">
                              {field.label}
                            </span>
                            <input
                              type="color"
                              value={extendedAppearance[field.key]}
                              onChange={(e) =>
                                updateExt({
                                  [field.key]: e.target.value.toUpperCase(),
                                })
                              }
                              className="h-5 w-5 rounded cursor-pointer bg-transparent border-0 p-0 shrink-0"
                            />
                          </label>
                        ))}
                      </>
                    )}
                    {extendedAppearance.useCustomText && (
                      <>
                        <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-white/10 bg-[#14141A] cursor-pointer text-xs">
                          <span className="text-[#B3B3BE] truncate">
                            Texto principal
                          </span>
                          <input
                            type="color"
                            value={extendedAppearance.customText}
                            onChange={(e) =>
                              updateExt({
                                customText: e.target.value.toUpperCase(),
                              })
                            }
                            className="h-5 w-5 rounded cursor-pointer bg-transparent border-0 p-0 shrink-0"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-white/10 bg-[#14141A] cursor-pointer text-xs">
                          <span className="text-[#B3B3BE] truncate">
                            Texto secundario
                          </span>
                          <input
                            type="color"
                            value={extendedAppearance.customMuted}
                            onChange={(e) =>
                              updateExt({
                                customMuted: e.target.value.toUpperCase(),
                              })
                            }
                            className="h-5 w-5 rounded cursor-pointer bg-transparent border-0 p-0 shrink-0"
                          />
                        </label>
                      </>
                    )}
                  </div>
                )}
              </section>

              {/* Typography, Scale & Density */}
              <section className="pt-4 border-t border-white/[0.07] space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Tipografía, tamaño y densidad
                  </h3>
                  <p className="text-xs text-[#8E8E9B]">
                    Ajusta la personalidad del texto y cuántas canciones caben en pantalla.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'studio', label: 'Estudio' },
                      { id: 'editorial', label: 'Editorial' },
                      { id: 'mono', label: 'Consola Mono' },
                      { id: 'compact', label: 'Compacta' },
                    ] as { id: FontStyleId; label: string }[]
                  ).map((f) => {
                    const active = extendedAppearance.fontStyle === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => updateExt({ fontStyle: f.id })}
                        className={`px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${
                          active
                            ? 'bg-white/[0.09] border-white/30 text-white'
                            : 'bg-[#14141A] border-white/[0.07] text-[#B3B3BE] hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#D4D4DC]">
                      Tamaño de texto
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'sm', label: 'S' },
                          { id: 'md', label: 'M' },
                          { id: 'lg', label: 'L' },
                        ] as { id: TextScaleId; label: string }[]
                      ).map((sc) => {
                        const active = extendedAppearance.textScale === sc.id;
                        return (
                          <button
                            key={sc.id}
                            type="button"
                            onClick={() => updateExt({ textScale: sc.id })}
                            className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                              active
                                ? 'bg-white/[0.09] border-white/30 text-white'
                                : 'bg-[#14141A] border-white/[0.07] text-[#B3B3BE] hover:text-white'
                            }`}
                          >
                            {sc.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#D4D4DC]">
                      Espaciado de listas
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'compact', label: 'Compacta' },
                          { id: 'normal', label: 'Normal' },
                          { id: 'comfortable', label: 'Amplia' },
                        ] as { id: DensityId; label: string }[]
                      ).map((dn) => {
                        const active = extendedAppearance.density === dn.id;
                        return (
                          <button
                            key={dn.id}
                            type="button"
                            onClick={() => updateExt({ density: dn.id })}
                            className={`px-2 py-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-white/[0.09] border-white/30 text-white'
                                : 'bg-[#14141A] border-white/[0.07] text-[#B3B3BE] hover:text-white'
                            }`}
                          >
                            {dn.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>

              {/* Glass, Ambient Aura, Custom Wallpaper & Reduced Motion */}
              <section className="pt-4 border-t border-white/[0.07] space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Cristal, aura ambiental y fondo
                  </h3>
                  <p className="text-xs text-[#8E8E9B]">
                    Añade profundidad cósmica, sube una imagen de fondo o reduce las animaciones.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#D4D4DC] font-medium">
                        Desenfoque de cristal
                      </span>
                      <span className="text-[#8E8E9B] tabular-nums">
                        {extendedAppearance.glassIntensity}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={extendedAppearance.glassIntensity}
                      onChange={(e) =>
                        updateExt({ glassIntensity: Number(e.target.value) })
                      }
                      className="w-full accent-[#FF3B4E]"
                    />
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#D4D4DC]">
                      Aura ambiental
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'off', label: 'Apagado' },
                          { id: 'subtle', label: 'Sutil' },
                          { id: 'rich', label: 'Intenso' },
                        ] as { id: AmbientGlowLevel; label: string }[]
                      ).map((gl) => {
                        const active = extendedAppearance.ambientGlow === gl.id;
                        return (
                          <button
                            key={gl.id}
                            type="button"
                            onClick={() => updateExt({ ambientGlow: gl.id })}
                            className={`px-2 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                              active
                                ? 'bg-white/[0.09] border-white/30 text-white'
                                : 'bg-[#14141A] border-white/[0.07] text-[#B3B3BE] hover:text-white'
                            }`}
                          >
                            {gl.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Custom Background Wallpaper */}
                <div className="rounded-xl border border-white/[0.08] bg-[#14141A] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-white font-semibold">
                      <ImageIcon className="h-4 w-4 text-[#FF5263]" />
                      <span>Imagen de fondo personalizada</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => wallpaperInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white transition-colors"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>
                          {extendedAppearance.backgroundImageDataUrl
                            ? 'Cambiar'
                            : 'Subir imagen'}
                        </span>
                      </button>
                      {extendedAppearance.backgroundImageDataUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            updateExt({ backgroundImageDataUrl: '' })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/10 hover:bg-white/8 text-xs text-[#B3B3BE] hover:text-white"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Quitar</span>
                        </button>
                      )}
                      <input
                        ref={wallpaperInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleWallpaperUpload}
                        className="hidden"
                      />
                    </div>
                  </div>

                  {extendedAppearance.backgroundImageDataUrl && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#B3B3BE]">Desenfoque</span>
                          <span className="text-[#8E8E9B] tabular-nums">
                            {extendedAppearance.bgBlurPx}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={32}
                          value={extendedAppearance.bgBlurPx}
                          onChange={(e) =>
                            updateExt({ bgBlurPx: Number(e.target.value) })
                          }
                          className="w-full accent-[#FF3B4E]"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#B3B3BE]">Oscuridad</span>
                          <span className="text-[#8E8E9B] tabular-nums">
                            {extendedAppearance.bgDimPct}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={25}
                          max={92}
                          value={extendedAppearance.bgDimPct}
                          onChange={(e) =>
                            updateExt({ bgDimPct: Number(e.target.value) })
                          }
                          className="w-full accent-[#FF3B4E]"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    updateExt({
                      reducedMotion: !extendedAppearance.reducedMotion,
                    })
                  }
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left text-xs transition-colors ${
                    extendedAppearance.reducedMotion
                      ? 'bg-white/[0.08] border-white/25 text-white'
                      : 'bg-[#14141A] border-white/[0.07] text-[#8E8E9B] hover:text-white'
                  }`}
                >
                  <span>Reducir animaciones y transiciones</span>
                  <span
                    className={`h-4 w-4 rounded flex items-center justify-center border shrink-0 ${
                      extendedAppearance.reducedMotion
                        ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                        : 'border-white/20 bg-[#09090B]'
                    }`}
                  >
                    {extendedAppearance.reducedMotion && (
                      <Check className="h-3 w-3" />
                    )}
                  </span>
                </button>
              </section>

              {/* Saved Personal Themes + JSON Share */}
              <section className="pt-4 border-t border-white/[0.07] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Mis temas guardados ({savedThemes.length})
                    </h3>
                    <p className="text-xs text-[#8E8E9B]">
                      Guarda combinaciones favoritas o compártelas en un archivo JSON.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => themeImportInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 hover:bg-white/8 text-xs font-medium text-[#D4D4DC] hover:text-white transition-colors"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Importar JSON</span>
                  </button>
                  <input
                    ref={themeImportInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportThemeFile}
                    className="hidden"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newThemeName}
                    onChange={(e) => setNewThemeName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveTheme();
                    }}
                    placeholder="Nombre de tu tema (ej. Noche Lore)..."
                    className="flex-1 min-w-0 rounded-xl bg-[#09090B] border border-white/10 px-3 py-2 text-xs text-white placeholder:text-[#636370] focus:outline-none focus:border-[#FF3B4E]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveTheme}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors shrink-0 whitespace-nowrap"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Guardar actual</span>
                  </button>
                </div>

                {savedThemes.length > 0 && (
                  <div className="space-y-2">
                    {savedThemes.map((t) => {
                      const active =
                        extendedAppearance.activeSavedThemeId === t.id;
                      return (
                        <div
                          key={t.id}
                          className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border ${
                            active
                              ? 'bg-white/[0.08] border-white/30'
                              : 'bg-[#14141A] border-white/[0.07]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="h-5 w-5 rounded-full border border-white/25 shrink-0"
                              style={{
                                background: t.extended.gradientAccent
                                  ? `linear-gradient(135deg, ${t.accentHex}, ${t.extended.secondaryHex})`
                                  : t.accentHex,
                              }}
                            />
                            <span className="text-xs font-semibold text-white truncate">
                              {t.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onApplySavedTheme?.(t)}
                              className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[11px] font-medium text-white transition-colors"
                            >
                              {active ? 'Activo' : 'Aplicar'}
                            </button>
                            {extendedAppearance.themeShareEnabled && onShareTheme && (
                              <button
                                type="button"
                                onClick={() => onShareTheme(t)}
                                aria-label={`Compartir ${t.name} con QR`}
                                title="Compartir con enlace o QR"
                                className="p-1.5 rounded-lg text-[#9898A6] hover:text-white hover:bg-white/8 transition-colors"
                              >
                                <QrCode className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleExportSingleTheme(t)}
                              aria-label={`Exportar ${t.name}`}
                              title="Exportar tema JSON"
                              className="p-1.5 rounded-lg text-[#9898A6] hover:text-white hover:bg-white/8 transition-colors"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSavedTheme?.(t.id)}
                              aria-label={`Eliminar ${t.name}`}
                              title="Eliminar tema"
                              className="p-1.5 rounded-lg text-[#9898A6] hover:text-red-400 hover:bg-white/8 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Surface Tone & Corner Style */}
              <section className="pt-4 border-t border-white/[0.07] grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-white">
                    Tono de fondo base
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {SURFACE_STYLES.map((surf) => {
                      const active =
                        extendedAppearance.bgMode === 'preset' &&
                        preferences.surfaceStyle === surf.id;
                      return (
                        <button
                          key={surf.id}
                          type="button"
                          onClick={() => {
                            onChangePreferences({
                              ...preferences,
                              surfaceStyle: surf.id as SurfaceStyleId,
                            });
                            if (extendedAppearance.bgMode !== 'preset') {
                              updateExt({ bgMode: 'preset', useCustomText: false });
                            }
                          }}
                          className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left text-xs transition-colors ${
                            active
                              ? 'bg-white/[0.09] border-white/30 text-white font-semibold'
                              : 'bg-[#14141A] border-white/[0.07] text-[#B3B3BE] hover:text-white'
                          }`}
                        >
                          <span
                            className="h-4 w-4 rounded-md border border-white/20 shrink-0"
                            style={{ backgroundColor: surf.bg }}
                          />
                          <span className="truncate">{surf.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-white">
                    Estilo de bordes
                  </h3>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'sharp', label: 'Recto' },
                        { id: 'default', label: 'Estándar' },
                        { id: 'rounded', label: 'Suave' },
                      ] as { id: RadiusStyleId; label: string }[]
                    ).map((rad) => {
                      const active = preferences.radiusStyle === rad.id;
                      return (
                        <button
                          key={rad.id}
                          type="button"
                          onClick={() =>
                            onChangePreferences({
                              ...preferences,
                              radiusStyle: rad.id,
                            })
                          }
                          className={`px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${
                            active
                              ? 'bg-white/[0.09] border-white/30 text-white'
                              : 'bg-[#14141A] border-white/[0.07] text-[#B3B3BE] hover:text-white'
                          }`}
                        >
                          {rad.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* Desktop Home Start Page & Sections */}
              <section className="pt-4 border-t border-white/[0.07] space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Escritorio y pantalla inicial
                  </h3>
                  <p className="text-xs text-[#8E8E9B]">
                    Elige en qué vista abre Sonata para ti y qué bloques ves en el Inicio.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#D4D4DC]">
                    Al abrir la aplicación mostrar:
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        { id: 'home', label: 'Inicio (Escritorio)' },
                        { id: 'library', label: 'Mis playlists' },
                        { id: 'local', label: 'Música local' },
                        { id: 'studio', label: 'Estudio' },
                      ] as { id: StartPageId; label: string }[]
                    ).map((opt) => {
                      const active = homePreferences.startPage === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onChangeHomePreferences({
                              ...homePreferences,
                              startPage: opt.id,
                            })
                          }
                          className={`px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${
                            active
                              ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/50 text-white'
                              : 'bg-[#14141A] border-white/[0.07] text-[#B3B3BE] hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      {
                        key: 'showQuickApps',
                        label: 'Accesos rápidos de escritorio',
                      },
                      {
                        key: 'showPlaylists',
                        label: 'Cuadrícula de playlists y locales',
                      },
                      {
                        key: 'showRecent',
                        label: 'Canciones recientes',
                      },
                      {
                        key: 'showWidgetsOnHome',
                        label: 'Widgets integrados en Inicio',
                      },
                    ] as {
                      key:
                        | 'showQuickApps'
                        | 'showPlaylists'
                        | 'showRecent'
                        | 'showWidgetsOnHome';
                      label: string;
                    }[]
                  ).map((item) => {
                    const enabled = homePreferences[item.key];
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() =>
                          onChangeHomePreferences({
                            ...homePreferences,
                            [item.key]: !enabled,
                          })
                        }
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left text-xs transition-colors ${
                          enabled
                            ? 'bg-white/[0.07] border-white/25 text-white'
                            : 'bg-[#14141A] border-white/[0.07] text-[#8E8E9B] hover:text-white'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        <span
                          className={`h-4 w-4 rounded flex items-center justify-center border shrink-0 ${
                            enabled
                              ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                              : 'border-white/20 bg-[#09090B]'
                          }`}
                        >
                          {enabled && <Check className="h-3 w-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          ) : activeSection === 'widgets' ? (
            /* Tab 2: Widgets */
            <div className="space-y-5">
              <div className="rounded-xl border border-white/[0.08] bg-[#14141A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-white">
                    Panel de widgets modulares
                  </p>
                  <p className="text-xs text-[#8E8E9B] leading-relaxed">
                    Activa los widgets interactivos en tu pantalla principal y
                    local. Todos funcionan en tu navegador sin consumir puntos de
                    cuota de YouTube ni afectar a otros usuarios.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.widgetsEnabled}
                  onClick={() =>
                    onChangePreferences({
                      ...preferences,
                      widgetsEnabled: !preferences.widgetsEnabled,
                    })
                  }
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    preferences.widgetsEnabled
                      ? 'bg-[#FF3B4E] text-white'
                      : 'bg-white/[0.08] text-[#D4D4DC] hover:bg-white/[0.14]'
                  }`}
                >
                  {preferences.widgetsEnabled ? 'Activado' : 'Desactivado'}
                </button>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-white">
                  Diseño de vista
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      {
                        id: 'top',
                        title: 'Franja horizontal',
                        desc: 'Carrusel compacto arriba de tus canciones',
                      },
                      {
                        id: 'cards',
                        title: 'Cuadrícula de tarjetas',
                        desc: 'Bloques amplios en columnas',
                      },
                    ] as { id: WidgetLayoutMode; title: string; desc: string }[]
                  ).map((opt) => {
                    const active = preferences.widgetLayout === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onChangePreferences({
                            ...preferences,
                            widgetLayout: opt.id,
                          })
                        }
                        className={`p-3 rounded-xl border text-left transition-colors ${
                          active
                            ? 'bg-white/[0.09] border-white/30 text-white'
                            : 'bg-[#14141A] border-white/[0.07] text-[#B3B3BE] hover:text-white'
                        }`}
                      >
                        <p className="text-xs font-semibold">{opt.title}</p>
                        <p className="text-[11px] text-[#8E8E9B] mt-0.5">
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-white/[0.07]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">
                    Widgets disponibles ({UPCOMING_WIDGET_CATALOG.length})
                  </h3>
                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="text-[#8E8E9B] tabular-nums">
                      {preferences.pendingWidgets.length} activos
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangePreferences({
                          ...preferences,
                          widgetsEnabled: true,
                          pendingWidgets: UPCOMING_WIDGET_CATALOG.map(
                            (w) => w.id
                          ),
                        })
                      }
                      className="text-[#FF8A96] hover:text-white font-medium"
                    >
                      Activar todos
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[#8E8E9B]">
                  Marca o desmarca los widgets que quieres ver en tu espacio:
                </p>

                <div className="space-y-2">
                  {UPCOMING_WIDGET_CATALOG.map((widget) => {
                    const selected = preferences.pendingWidgets.includes(
                      widget.id
                    );
                    return (
                      <button
                        key={widget.id}
                        type="button"
                        onClick={() => toggleWidgetSlot(widget.id)}
                        className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-colors ${
                          selected
                            ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/45 text-white'
                            : 'bg-[#14141A] border-white/[0.07] text-[#D4D4DC] hover:border-white/20'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white">
                            {widget.title}
                          </p>
                          <p className="text-[11px] text-[#8E8E9B] mt-0.5">
                            {widget.description}
                          </p>
                        </div>
                        <div
                          className={`h-5 w-5 rounded-md border flex items-center justify-center shrink-0 ${
                            selected
                              ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                              : 'border-white/20 bg-[#09090B]'
                          }`}
                        >
                          {selected && <Check className="h-3.5 w-3.5" />}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Floating Mini Widgets Dock when Scrolling */}
                <div className="space-y-2.5 pt-4 border-t border-white/[0.07]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        Mini widgets flotantes al bajar
                      </h3>
                      <p className="text-xs text-[#8E8E9B]">
                        Cuando bajes por una playlist, estos mini widgets se
                        quedan en una barra compacta sobre el reproductor sin
                        estorbar.
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {FLOATING_WIDGET_OPTIONS.map((opt) => {
                      const active = floatingWidgetIds.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleFloatingWidget(opt.id)}
                          className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-colors ${
                            active
                              ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/45 text-white'
                              : 'bg-[#14141A] border-white/[0.07] text-[#D4D4DC] hover:border-white/20'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white">
                              {opt.title}
                            </p>
                            <p className="text-[11px] text-[#8E8E9B] mt-0.5">
                              {opt.description}
                            </p>
                          </div>
                          <div
                            className={`h-5 w-5 rounded-md border flex items-center justify-center shrink-0 ${
                              active
                                ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                                : 'border-white/20 bg-[#09090B]'
                            }`}
                          >
                            {active && <Check className="h-3.5 w-3.5" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Optional Advanced Visual Functions */}
                <div className="space-y-3 pt-4 border-t border-white/[0.07]">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Funciones visuales opcionales
                    </h3>
                    <p className="text-xs text-[#8E8E9B]">
                      Activa solo las que quieras usar. Todo funciona en tu cuenta sin afectar a nadie más.
                    </p>
                  </div>

                  <div className="space-y-2">
                    {(
                      [
                        {
                          key: 'beatReactiveAura',
                          title: 'Aura y acento reactivos al ritmo',
                          desc: 'El halo de fondo late suavemente al compás de la música (en audio local lee los graves reales).',
                        },
                        {
                          key: 'autoDayNight',
                          title: 'Cambio automático Día / Noche',
                          desc: 'Alterna solo entre dos temas según la hora (Día: 7:00–19:00 · Noche: 19:00–7:00).',
                        },
                        {
                          key: 'perPlaylistTheme',
                          title: 'Tema distinto por playlist',
                          desc: 'Añade un selector compacto dentro de cada lista para darle su propia paleta.',
                        },
                        {
                          key: 'animatedBg',
                          title: 'Fondos animados sutiles',
                          desc: 'Estrellas lentas y aurora suave en movimiento (se pausa si activas Reducir animaciones).',
                        },
                        {
                          key: 'zenModeEnabled',
                          title: 'Modo Zen / Enfoque',
                          desc: 'Muestra un botón en la barra superior para ocultar menús y dejar solo portada y controles.',
                        },
                        {
                          key: 'themeShareEnabled',
                          title: 'Compartir temas con enlace o código QR',
                          desc: 'Habilita botones para generar un enlace directo y un código QR escaneable para tus temas.',
                        },
                      ] as {
                        key:
                          | 'beatReactiveAura'
                          | 'autoDayNight'
                          | 'perPlaylistTheme'
                          | 'animatedBg'
                          | 'zenModeEnabled'
                          | 'themeShareEnabled';
                        title: string;
                        desc: string;
                      }[]
                    ).map((opt) => {
                      const active = extendedAppearance[opt.key];
                      return (
                        <div key={opt.key} className="space-y-2">
                          <button
                            type="button"
                            onClick={() =>
                              onChangeExtendedAppearance?.({
                                ...extendedAppearance,
                                [opt.key]: !active,
                              })
                            }
                            className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-colors ${
                              active
                                ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/45 text-white'
                                : 'bg-[#14141A] border-white/[0.07] text-[#D4D4DC] hover:border-white/20'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-white">
                                {opt.title}
                              </p>
                              <p className="text-[11px] text-[#8E8E9B] mt-0.5">
                                {opt.desc}
                              </p>
                            </div>
                            <div
                              className={`h-5 w-5 rounded-md border flex items-center justify-center shrink-0 ${
                                active
                                  ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                                  : 'border-white/20 bg-[#09090B]'
                              }`}
                            >
                              {active && <Check className="h-3.5 w-3.5" />}
                            </div>
                          </button>

                          {opt.key === 'autoDayNight' && active && (
                            <div className="grid grid-cols-2 gap-2 px-2">
                              <label className="space-y-1 text-[11px] text-[#B3B3BE]">
                                <span>Tema de día (7:00–19:00)</span>
                                <select
                                  value={extendedAppearance.dayBgMode}
                                  onChange={(e) =>
                                    onChangeExtendedAppearance?.({
                                      ...extendedAppearance,
                                      dayBgMode: e.target.value as ExtendedBgMode,
                                    })
                                  }
                                  className="w-full rounded-lg bg-[#09090B] border border-white/12 px-2.5 py-1.5 text-xs text-white focus:outline-none"
                                >
                                  <option value="light">Papel claro</option>
                                  <option value="preset">Preset actual</option>
                                  <option value="oled">Negro OLED</option>
                                  <option value="lore_engine">Lore Engine</option>
                                </select>
                              </label>
                              <label className="space-y-1 text-[11px] text-[#B3B3BE]">
                                <span>Tema de noche (19:00–7:00)</span>
                                <select
                                  value={extendedAppearance.nightBgMode}
                                  onChange={(e) =>
                                    onChangeExtendedAppearance?.({
                                      ...extendedAppearance,
                                      nightBgMode: e.target.value as ExtendedBgMode,
                                    })
                                  }
                                  className="w-full rounded-lg bg-[#09090B] border border-white/12 px-2.5 py-1.5 text-xs text-white focus:outline-none"
                                >
                                  <option value="lore_engine">Lore Engine</option>
                                  <option value="oled">Negro OLED</option>
                                  <option value="preset">Preset actual</option>
                                  <option value="light">Papel claro</option>
                                </select>
                              </label>
                            </div>
                          )}

                          {opt.key === 'zenModeEnabled' && active && onOpenZenMode && (
                            <div className="px-2">
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenZenMode();
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white transition-colors"
                              >
                                <Sparkles className="h-3.5 w-3.5" />
                                <span>Probar Modo Zen ahora</span>
                              </button>
                            </div>
                          )}

                          {opt.key === 'themeShareEnabled' && active && onShareTheme && (
                            <div className="px-2">
                              <button
                                type="button"
                                onClick={() =>
                                  onShareTheme({
                                    id: 'current',
                                    name:
                                      extendedAppearance.bgMode === 'lore_engine'
                                        ? 'Lore Engine'
                                        : 'Mi tema Sonata',
                                    accentHex: preferences.accentHex,
                                    radiusStyle: preferences.radiusStyle,
                                    surfaceStyle: preferences.surfaceStyle,
                                    extended: extendedAppearance,
                                    createdAt: Date.now(),
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white transition-colors"
                              >
                                <QrCode className="h-3.5 w-3.5" />
                                <span>Generar QR de mi tema actual</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Subtle hidden Silver & Gold Sonata Disc button */}
                {onOpenSecretDisc && (
                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSecretDisc();
                      }}
                      title="Disco Sonata"
                      aria-label="Abrir edición plateada de Sonata"
                      className="p-1.5 rounded-full opacity-45 hover:opacity-100 focus-visible:opacity-100 hover:scale-110 transition-all"
                    >
                      <SilverGoldDiscIcon className="h-6 w-6" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Tab 3: Extras, Keyboard Shortcuts, Updates & Full Backup */
            <div className="space-y-5">
              {/* Auto-queue */}
              <section className="rounded-xl border border-white/[0.08] bg-[#14141A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-white">
                    Auto-continuación inteligente (0 cuota)
                  </p>
                  <p className="text-xs text-[#8E8E9B] leading-relaxed">
                    Cuando termine tu cola o playlist (con repetir desactivado),
                    Sonata añade canciones parecidas de tu biblioteca ya cargada
                    para que la música no se detenga.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoQueueEnabled}
                  onClick={() => onChangeAutoQueue(!autoQueueEnabled)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    autoQueueEnabled
                      ? 'bg-[#FF3B4E] text-white'
                      : 'bg-white/[0.08] text-[#D4D4DC] hover:bg-white/[0.14]'
                  }`}
                >
                  {autoQueueEnabled ? 'Activado' : 'Desactivado'}
                </button>
              </section>

              {/* Liked Exceptions Reset */}
              <section className="rounded-xl border border-white/[0.08] bg-[#14141A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-white">
                    Excepciones manuales en «Tus Me Gusta»
                  </p>
                  <p className="text-xs text-[#8E8E9B] leading-relaxed">
                    Desde cada canción de Tus Me Gusta puedes elegir siempre
                    incluirla o esconderla en los modos Solo canciones /
                    Flexible. Actualmente tienes{' '}
                    <strong className="text-white tabular-nums">
                      {likedExceptionsCount}
                    </strong>{' '}
                    {likedExceptionsCount === 1 ? 'excepción' : 'excepciones'}.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={likedExceptionsCount === 0}
                  onClick={onClearLikedExceptions}
                  className="px-3.5 py-2 rounded-xl border border-white/10 hover:bg-white/8 text-xs font-medium text-[#D4D4DC] hover:text-white disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  Limpiar todas
                </button>
              </section>

              {/* Full Backup Export / Import */}
              <section className="space-y-3 pt-2 border-t border-white/[0.07]">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Respaldo total en un archivo (.json)
                  </h3>
                  <p className="text-xs text-[#8E8E9B]">
                    Guarda o restaura tus playlists locales de YouTube, widgets,
                    mini widgets, notas de acordes, preferencias del escritorio,
                    excepciones de Me Gusta y estadísticas.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Exportar respaldo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-white/12 bg-[#14141A] hover:bg-white/8 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Importar respaldo</span>
                  </button>
                  <input
                    ref={backupInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportBackupFile}
                    className="hidden"
                  />
                </div>
              </section>

              {/* Check App Update */}
              <section className="rounded-xl border border-white/[0.08] bg-[#14141A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-white">
                    Actualizaciones de la app (PWA)
                  </p>
                  <p className="text-xs text-[#8E8E9B] leading-relaxed">
                    Sonata te avisará automáticamente arriba del reproductor
                    cuando haya una versión nueva lista para aplicar.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isCheckingUpdate}
                  onClick={handleCheckUpdate}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border border-white/12 hover:bg-white/8 text-xs font-medium text-white disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isCheckingUpdate ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {isCheckingUpdate ? 'Buscando…' : 'Buscar actualización'}
                  </span>
                </button>
              </section>

              {/* Mobile & Optional Permissions */}
              {onChangeMobilePrefs && (
                <section className="space-y-3 pt-2 border-t border-white/[0.07]">
                  <div className="flex items-center gap-2">
                    <Smartphone className="h-4 w-4 text-[#FF5263]" />
                    <h3 className="text-sm font-semibold text-white">
                      Teléfono y permisos opcionales
                    </h3>
                  </div>
                  <p className="text-xs text-[#8E8E9B]">
                    Mejora la experiencia en celular. Cada permiso se pide solo si tú decides activarlo.
                  </p>

                  <div className="space-y-2">
                    {(
                      [
                        {
                          key: 'showBottomNav',
                          title: 'Barra de navegación inferior en teléfono',
                          desc: 'Muestra accesos fijos abajo (Inicio, Playlists, Local, Estudio) al alcance del pulgar.',
                        },
                        {
                          key: 'hapticsEnabled',
                          title: 'Vibración suave al tocar (háptica)',
                          desc: 'Pequeña respuesta táctil en botones de reproducción, navegación y teclado musical.',
                        },
                        {
                          key: 'wakeLockEnabled',
                          title: 'Mantener pantalla encendida',
                          desc: 'Evita que el teléfono se bloquee mientras suena música, estás en Modo Zen o tocas instrumentos.',
                        },
                        {
                          key: 'shakeToShuffle',
                          title: 'Agitar el teléfono para cambiar canción',
                          desc: 'Usa el sensor de movimiento para saltar a la siguiente pista (en iOS pide permiso al activar).',
                        },
                        {
                          key: 'batterySaver',
                          title: 'Modo ahorro de batería',
                          desc: 'Pausa el fondo animado y las auras brillantes para alargar la duración de la carga.',
                        },
                        {
                          key: 'showQuickModes',
                          title: 'Botones rápidos de Modo Videojuegos y Auto',
                          desc: 'Muestra accesos compactos arriba para abrir estos modos en un solo toque.',
                        },
                      ] as {
                        key: keyof MobilePrefs;
                        title: string;
                        desc: string;
                      }[]
                    ).map((opt) => {
                      const active = mobilePrefs[opt.key];
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={async () => {
                            if (opt.key === 'shakeToShuffle' && !active) {
                              const dm = DeviceMotionEvent as unknown as {
                                requestPermission?: () => Promise<'granted' | 'denied'>;
                              };
                              if (typeof dm?.requestPermission === 'function') {
                                try {
                                  const res = await dm.requestPermission();
                                  if (res !== 'granted') {
                                    onNotify?.('error', 'No se concedió permiso de movimiento.');
                                    return;
                                  }
                                } catch {
                                  onNotify?.('error', 'No se pudo solicitar permiso de movimiento.');
                                  return;
                                }
                              }
                            }
                            triggerHaptic(10);
                            onChangeMobilePrefs({
                              ...mobilePrefs,
                              [opt.key]: !active,
                            });
                          }}
                          className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-colors ${
                            active
                              ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/45 text-white'
                              : 'bg-[#14141A] border-white/[0.07] text-[#D4D4DC] hover:border-white/20'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white">
                              {opt.title}
                            </p>
                            <p className="text-[11px] text-[#8E8E9B] mt-0.5">
                              {opt.desc}
                            </p>
                          </div>
                          <div
                            className={`h-5 w-5 rounded-md border flex items-center justify-center shrink-0 ${
                              active
                                ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                                : 'border-white/20 bg-[#09090B]'
                            }`}
                          >
                            {active && <Check className="h-3.5 w-3.5" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        triggerHaptic(10);
                        const ok = await requestPersistentStorage();
                        onNotify?.(
                          ok ? 'info' : 'error',
                          ok
                            ? 'Almacenamiento local protegido contra limpieza automática.'
                            : 'El navegador no confirmó almacenamiento persistente en este dispositivo.'
                        );
                      }}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/12 bg-[#14141A] hover:bg-white/8 text-xs font-medium text-white transition-colors"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Proteger almacenamiento local</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        triggerHaptic(10);
                        const current = getNotificationPermission();
                        if (current === 'unsupported') {
                          onNotify?.('error', 'Este navegador no admite notificaciones.');
                          return;
                        }
                        const res = await requestNotificationPermission();
                        onNotify?.(
                          res === 'granted' ? 'info' : 'error',
                          res === 'granted'
                            ? 'Notificaciones habilitadas correctamente.'
                            : 'Permiso de notificaciones no concedido.'
                        );
                      }}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/12 bg-[#14141A] hover:bg-white/8 text-xs font-medium text-white transition-colors"
                    >
                      <Bell className="h-3.5 w-3.5 text-[#5CD8EE]" />
                      <span>Activar notificaciones</span>
                    </button>

                    {onOpenGamingMode && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          onClose();
                          onOpenGamingMode();
                        }}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#FF3B4E]/35 bg-[#FF3B4E]/15 hover:bg-[#FF3B4E]/25 text-xs font-semibold text-white transition-colors"
                      >
                        <Gamepad2 className="h-3.5 w-3.5 text-[#FF5263]" />
                        <span>Abrir Modo Videojuegos</span>
                      </button>
                    )}

                    {onOpenDriveMode && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          onClose();
                          onOpenDriveMode();
                        }}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-white transition-colors"
                      >
                        <CarFront className="h-3.5 w-3.5 text-white" />
                        <span>Abrir Modo Auto / Escritorio</span>
                      </button>
                    )}
                  </div>
                </section>
              )}

              {/* Keyboard Shortcuts Guide */}
              <section className="space-y-3 pt-2 border-t border-white/[0.07]">
                <div className="flex items-center gap-2">
                  <Keyboard className="h-4 w-4 text-[#FF5263]" />
                  <h3 className="text-sm font-semibold text-white">
                    Atajos de teclado globales
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    { key: 'Espacio', action: 'Reproducir / Pausar' },
                    { key: '← / →', action: 'Retroceder / Adelantar 5 s' },
                    { key: 'N / P', action: 'Siguiente / Anterior canción' },
                    { key: 'Shift + ← / →', action: 'Anterior / Siguiente canción' },
                    { key: 'M', action: 'Silenciar / Activar sonido' },
                    { key: 'L', action: 'Abrir / Cerrar letra' },
                    { key: 'Q', action: 'Abrir / Cerrar cola' },
                  ].map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#14141A] border border-white/[0.06] text-xs"
                    >
                      <span className="text-[#B3B3BE]">{item.action}</span>
                      <kbd className="px-2 py-0.5 rounded bg-[#09090B] border border-white/12 text-[11px] font-[var(--font-mono)] text-white whitespace-nowrap shrink-0">
                        {item.key}
                      </kbd>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
