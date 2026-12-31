import React, { useEffect } from 'react';
import {
  CarFront,
  Gamepad2,
  HardDrive,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { triggerHaptic } from '../lib/mobileFeatures';
import type { PlayableTrack } from './YouTubePlayerBar';
import type { QuickPlaylistChip } from './GamingModeOverlay';

interface DriveModeOverlayProps {
  open: boolean;
  track: PlayableTrack | null;
  isPlaying: boolean;
  hasPrevious: boolean;
  hasNext: boolean;
  quickPlaylists: QuickPlaylistChip[];
  activePlaylistId?: string | null;
  onTogglePlay: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSelectPlaylist: (playlistId: string) => void;
  onSwitchToGamingMode: () => void;
  onClose: () => void;
}

export const DriveModeOverlay: React.FC<DriveModeOverlayProps> = ({
  open,
  track,
  isPlaying,
  hasPrevious,
  hasNext,
  quickPlaylists,
  activePlaylistId,
  onTogglePlay,
  onPrevious,
  onNext,
  onSelectPlaylist,
  onSwitchToGamingMode,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[58] bg-black text-white flex flex-col justify-between p-5 sm:p-8 sonata-safe-top sonata-safe-bottom"
      role="dialog"
      aria-modal="true"
      aria-label="Modo Auto y Escritorio"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#D4D4DC] uppercase tracking-wider">
          <CarFront className="h-4 w-4 text-[#FF5263]" />
          <span>Modo Auto / Escritorio</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onSwitchToGamingMode();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.14] text-xs font-semibold text-white"
          >
            <Gamepad2 className="h-4 w-4" />
            <span className="hidden sm:inline">Videojuegos</span>
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onClose();
            }}
            aria-label="Cerrar Modo Auto"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/15 bg-white/[0.08] hover:bg-white/[0.18] text-xs font-semibold text-white"
          >
            <X className="h-4 w-4" />
            <span>Salir</span>
          </button>
        </div>
      </div>

      {/* Main High-Contrast Cover & Title */}
      <div className="flex-1 flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-10 max-w-4xl w-full mx-auto py-4">
        <div className="h-40 w-40 sm:h-52 sm:w-52 rounded-3xl overflow-hidden bg-[#121218] border border-white/15 flex items-center justify-center shrink-0 shadow-2xl">
          {track ? (
            track.source === 'local' ? (
              <HardDrive className="h-16 w-16 text-[#FF5263]" />
            ) : (
              <img
                src={
                  track.thumbnailUrl ||
                  '/src/assets/images/empty_playlist_vinyl_1795127664091.jpg'
                }
                alt={track.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            )
          ) : (
            <CarFront className="h-16 w-16 text-white/30" />
          )}
        </div>

        <div className="text-center sm:text-left min-w-0 max-w-md space-y-2">
          <h2 className="text-2xl sm:text-4xl font-black tracking-tight leading-tight line-clamp-2">
            {track?.title || 'Sin canción activa'}
          </h2>
          <p className="text-base sm:text-xl text-[#A8A8B6] truncate font-medium">
            {track?.artist || 'Toca una lista rápida abajo'}
          </p>
        </div>
      </div>

      {/* 3 Giant High-Contrast Controls */}
      <div className="space-y-4 max-w-3xl w-full mx-auto">
        <div className="grid grid-cols-3 gap-3 sm:gap-5">
          <button
            type="button"
            disabled={!hasPrevious}
            onClick={() => {
              triggerHaptic(14);
              onPrevious();
            }}
            aria-label="Anterior"
            className="h-24 sm:h-28 rounded-3xl bg-[#14141C] hover:bg-[#1E1E28] border border-white/15 active:scale-95 disabled:opacity-30 flex items-center justify-center transition-all"
          >
            <SkipBack className="h-10 w-10 sm:h-12 sm:w-12 fill-current" />
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(18);
              onTogglePlay();
            }}
            aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
            className="h-24 sm:h-28 rounded-3xl bg-white text-black hover:bg-[#EAEAEF] active:scale-95 flex items-center justify-center transition-all shadow-2xl"
          >
            {isPlaying ? (
              <Pause className="h-12 w-12 sm:h-14 sm:w-14 fill-current" />
            ) : (
              <Play className="h-12 w-12 sm:h-14 sm:w-14 fill-current ml-1" />
            )}
          </button>

          <button
            type="button"
            disabled={!hasNext}
            onClick={() => {
              triggerHaptic(14);
              onNext();
            }}
            aria-label="Siguiente"
            className="h-24 sm:h-28 rounded-3xl bg-[#14141C] hover:bg-[#1E1E28] border border-white/15 active:scale-95 disabled:opacity-30 flex items-center justify-center transition-all"
          >
            <SkipForward className="h-10 w-10 sm:h-12 sm:w-12 fill-current" />
          </button>
        </div>

        {/* Big Quick Playlist Chips */}
        {quickPlaylists.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {quickPlaylists.slice(0, 6).map((pl) => {
              const active = activePlaylistId === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(12);
                    onSelectPlaylist(pl.id);
                  }}
                  className={`px-4 py-2.5 rounded-2xl border text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                      : 'bg-[#121218] border-white/15 text-[#E4E4EC] hover:bg-white/10'
                  }`}
                >
                  {pl.title}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
