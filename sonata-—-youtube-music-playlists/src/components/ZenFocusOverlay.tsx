import React, { useEffect } from 'react';
import {
  Disc3,
  Minimize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { PlayableTrack } from './YouTubePlayerBar';

interface ZenFocusOverlayProps {
  open: boolean;
  track: PlayableTrack | null;
  isPlaying: boolean;
  hasPrevious: boolean;
  hasNext: boolean;
  onTogglePlay: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onClose: () => void;
}

export const ZenFocusOverlay: React.FC<ZenFocusOverlayProps> = ({
  open,
  track,
  isPlaying,
  hasPrevious,
  hasNext,
  onTogglePlay,
  onPrevious,
  onNext,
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
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 backdrop-blur-2xl sonata-backdrop-enter"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--sonata-bg) 88%, transparent)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Modo Zen de enfoque"
    >
      {/* Background blurred ambient cover glow */}
      {track?.thumbnailUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden opacity-25"
        >
          <img
            src={track.thumbnailUrl}
            alt=""
            className="h-full w-full object-cover blur-3xl scale-110"
          />
        </div>
      )}

      <button
        type="button"
        onClick={onClose}
        className="absolute top-5 right-5 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/12 bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-white transition-colors"
      >
        <Minimize2 className="h-4 w-4" />
        <span>Salir de Zen</span>
      </button>

      <div className="relative flex flex-col items-center text-center max-w-md w-full space-y-6">
        <div className="relative">
          {track?.thumbnailUrl ? (
            <img
              src={track.thumbnailUrl}
              alt={track.title}
              className={`h-56 w-56 sm:h-72 sm:w-72 rounded-3xl object-cover shadow-2xl border border-white/15 transition-transform duration-500 ${
                isPlaying ? 'scale-100' : 'scale-95 opacity-85'
              }`}
            />
          ) : (
            <div className="h-56 w-56 sm:h-72 sm:w-72 rounded-3xl bg-[#14141A] border border-white/10 flex items-center justify-center shadow-2xl">
              <Disc3 className={`h-20 w-20 text-[#FF5263] ${isPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '8s' }} />
            </div>
          )}
        </div>

        <div className="space-y-1.5 px-2 min-w-0 w-full">
          <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight truncate">
            {track ? track.title : 'Sin reproducción activa'}
          </h2>
          <p className="text-sm text-[#8E8E9B] truncate">
            {track
              ? track.artist
              : 'Elige una canción para disfrutar en modo enfoque'}
          </p>
        </div>

        <div className="flex items-center gap-5 pt-1">
          <button
            type="button"
            onClick={onPrevious}
            disabled={!hasPrevious}
            aria-label="Canción anterior"
            className="p-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-white disabled:opacity-30 transition-colors"
          >
            <SkipBack className="h-5 w-5 fill-current" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!track}
            aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
            className="sonata-play-btn h-16 w-16 rounded-full bg-[#FF3B4E] hover:bg-[#ff5263] text-white flex items-center justify-center shadow-xl active:scale-95 transition-transform disabled:opacity-40"
          >
            {isPlaying ? (
              <Pause className="h-7 w-7 fill-current" />
            ) : (
              <Play className="h-7 w-7 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            disabled={!hasNext}
            aria-label="Siguiente canción"
            className="p-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-white disabled:opacity-30 transition-colors"
          >
            <SkipForward className="h-5 w-5 fill-current" />
          </button>
        </div>

        {isPlaying && (
          <div className="flex items-end gap-1 h-4 pt-1" aria-hidden="true">
            <span className="w-1 h-3 rounded-full bg-[#FF3B4E] eq-bar-1" />
            <span className="w-1 h-4 rounded-full bg-[#FF3B4E] eq-bar-2" />
            <span className="w-1 h-2.5 rounded-full bg-[#FF3B4E] eq-bar-3" />
          </div>
        )}
      </div>
    </div>
  );
};
