import React, { useEffect } from 'react';
import {
  CarFront,
  Gamepad2,
  HardDrive,
  ListMusic,
  Pause,
  Play,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { triggerHaptic } from '../lib/mobileFeatures';
import type { PlayableTrack } from './YouTubePlayerBar';

export interface QuickPlaylistChip {
  id: string;
  title: string;
  itemCount?: number;
}

interface GamingModeOverlayProps {
  open: boolean;
  track: PlayableTrack | null;
  isPlaying: boolean;
  shuffle: boolean;
  hasPrevious: boolean;
  hasNext: boolean;
  eqBands: [number, number, number, number, number];
  quickPlaylists: QuickPlaylistChip[];
  activePlaylistId?: string | null;
  onTogglePlay: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onToggleShuffle: () => void;
  onToggleMute: () => void;
  onSelectEqPreset: (bands: [number, number, number, number, number], label: string) => void;
  onSelectPlaylist: (playlistId: string) => void;
  onSwitchToDriveMode: () => void;
  onClose: () => void;
}

const GAMING_EQ_PRESETS: {
  id: string;
  label: string;
  hint: string;
  bands: [number, number, number, number, number];
}[] = [
  { id: 'flat', label: 'Plano', hint: 'Natural', bands: [0, 0, 0, 0, 0] },
  { id: 'steps', label: 'Pasos / Detalles', hint: 'Medios y agudos', bands: [-3, -1, 4, 6, 4] },
  { id: 'epic', label: 'Ambiente Épico', hint: 'Graves profundos', bands: [7, 4, -1, 2, 4] },
  { id: 'voice', label: 'Voz / Discord', hint: 'Mucha claridad', bands: [-4, 0, 5, 4, 1] },
];

export const GamingModeOverlay: React.FC<GamingModeOverlayProps> = ({
  open,
  track,
  isPlaying,
  shuffle,
  hasPrevious,
  hasNext,
  eqBands,
  quickPlaylists,
  activePlaylistId,
  onTogglePlay,
  onPrevious,
  onNext,
  onToggleShuffle,
  onToggleMute,
  onSelectEqPreset,
  onSelectPlaylist,
  onSwitchToDriveMode,
  onClose,
}) => {
  const [mutedHint, setMutedHint] = React.useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isEqMatch = (bands: [number, number, number, number, number]) =>
    bands.every((v, i) => v === (eqBands[i] || 0));

  return (
    <div
      className="fixed inset-0 z-[58] bg-[#060608] text-white flex flex-col justify-between p-4 sm:p-6 sonata-safe-top sonata-safe-bottom overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Modo Videojuegos de bajo consumo"
    >
      {/* Top minimal bar */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-8 w-8 rounded-lg bg-[#FF3B4E]/15 border border-[#FF3B4E]/35 flex items-center justify-center shrink-0">
            <Gamepad2 className="h-4 w-4 text-[#FF5263]" />
          </span>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold leading-tight truncate">
              Modo Videojuegos
            </p>
            <p className="text-[10px] sm:text-[11px] text-[#8E8E9B] truncate">
              Bajo consumo activo · Animaciones pausadas · Listo para pantalla dividida
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onSwitchToDriveMode();
            }}
            title="Cambiar a Modo Auto / Escritorio"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.1] text-[11px] font-medium text-[#D4D4DC] hover:text-white"
          >
            <CarFront className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Modo Auto</span>
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onClose();
            }}
            aria-label="Salir de Modo Videojuegos"
            className="p-2 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.12] text-[#D4D4DC] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Center Track & Big Split-Screen Friendly Controls */}
      <div className="flex-1 flex flex-col items-center justify-center gap-5 py-4 max-w-2xl w-full mx-auto">
        {track ? (
          <div className="w-full flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-[#0D0D12] p-3">
            {track.source === 'local' ? (
              <div className="h-14 w-14 rounded-xl bg-[#181820] border border-white/10 flex items-center justify-center shrink-0">
                <HardDrive className="h-6 w-6 text-[#FF5263]" />
              </div>
            ) : (
              <img
                src={
                  track.thumbnailUrl ||
                  '/src/assets/images/empty_playlist_vinyl_1795127664091.jpg'
                }
                alt={track.title}
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-xl object-cover border border-white/10 shrink-0"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm sm:text-base font-bold text-white truncate">
                {track.title}
              </p>
              <p className="text-xs text-[#9E9EAB] truncate mt-0.5">
                {track.artist}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-[#8E8E9B] text-center">
            Elige una playlist abajo para empezar a reproducir.
          </p>
        )}

        {/* Giant Macro Transport Grid */}
        <div className="w-full grid grid-cols-3 gap-2.5 sm:gap-3">
          <button
            type="button"
            disabled={!hasPrevious}
            onClick={() => {
              triggerHaptic(12);
              onPrevious();
            }}
            aria-label="Canción anterior"
            className="h-20 sm:h-24 rounded-2xl border border-white/10 bg-[#121218] hover:bg-[#1A1A22] active:scale-95 disabled:opacity-30 flex flex-col items-center justify-center gap-1 transition-all"
          >
            <SkipBack className="h-7 w-7 fill-current" />
            <span className="text-[10px] font-semibold text-[#A8A8B6]">Anterior</span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(14);
              onTogglePlay();
            }}
            aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
            className="h-20 sm:h-24 rounded-2xl bg-[#FF3B4E] hover:bg-[#ff5263] active:scale-95 text-white flex flex-col items-center justify-center gap-1 transition-all shadow-lg"
          >
            {isPlaying ? (
              <Pause className="h-8 w-8 fill-current" />
            ) : (
              <Play className="h-8 w-8 fill-current ml-0.5" />
            )}
            <span className="text-[10px] font-bold">
              {isPlaying ? 'Pausar' : 'Play'}
            </span>
          </button>

          <button
            type="button"
            disabled={!hasNext}
            onClick={() => {
              triggerHaptic(12);
              onNext();
            }}
            aria-label="Siguiente canción"
            className="h-20 sm:h-24 rounded-2xl border border-white/10 bg-[#121218] hover:bg-[#1A1A22] active:scale-95 disabled:opacity-30 flex flex-col items-center justify-center gap-1 transition-all"
          >
            <SkipForward className="h-7 w-7 fill-current" />
            <span className="text-[10px] font-semibold text-[#A8A8B6]">Siguiente</span>
          </button>
        </div>

        {/* Secondary macro buttons */}
        <div className="w-full grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onToggleShuffle();
            }}
            className={`h-12 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
              shuffle
                ? 'bg-[#FF3B4E]/20 border-[#FF3B4E]/50 text-[#FF8A96]'
                : 'bg-[#121218] border-white/10 text-[#D4D4DC] hover:bg-[#1A1A22]'
            }`}
          >
            <Shuffle className="h-4 w-4" />
            <span>Aleatorio {shuffle ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              setMutedHint((m) => !m);
              onToggleMute();
            }}
            className={`h-12 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
              mutedHint
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                : 'bg-[#121218] border-white/10 text-[#D4D4DC] hover:bg-[#1A1A22]'
            }`}
          >
            {mutedHint ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
            <span>{mutedHint ? 'Silencio rápido' : 'Audio / Mute'}</span>
          </button>
        </div>

        {/* Gaming EQ Profiles */}
        <div className="w-full space-y-2 pt-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E8E9B]">
            Perfil EQ (aplica a Música local)
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {GAMING_EQ_PRESETS.map((preset) => {
              const active = isEqMatch(preset.bands);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    onSelectEqPreset(preset.bands, preset.label);
                  }}
                  className={`p-2.5 rounded-xl border text-left transition-colors ${
                    active
                      ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/50 text-white'
                      : 'bg-[#121218] border-white/[0.08] text-[#B8B8C6] hover:border-white/25'
                  }`}
                >
                  <p className="text-xs font-bold truncate">{preset.label}</p>
                  <p className="text-[10px] text-[#8E8E9B] truncate">{preset.hint}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quick Favorite Playlist Switcher */}
      {quickPlaylists.length > 0 && (
        <div className="pt-3 border-t border-white/[0.08] space-y-2">
          <p className="text-[11px] font-semibold text-[#8E8E9B] flex items-center gap-1.5">
            <ListMusic className="h-3.5 w-3.5" />
            <span>Cambio rápido de playlist</span>
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {quickPlaylists.slice(0, 8).map((pl) => {
              const active = activePlaylistId === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(12);
                    onSelectPlaylist(pl.id);
                  }}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-white text-[#09090B] border-white'
                      : 'bg-[#121218] border-white/10 text-[#D4D4DC] hover:bg-white/10'
                  }`}
                >
                  {pl.title}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
