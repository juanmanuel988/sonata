import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Languages,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { fetchLyricsForTrack, LyricsRecord } from '../lib/lyrics';
import { formatSeconds } from '../lib/youtube';
import type { PlayableTrack } from './YouTubePlayerBar';

interface TvLyricsModalProps {
  open: boolean;
  track: PlayableTrack | null;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  hasPrevious: boolean;
  hasNext: boolean;
  onTogglePlay: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onClose: () => void;
}

export const TvLyricsModal: React.FC<TvLyricsModalProps> = ({
  open,
  track,
  currentTime,
  duration,
  isPlaying,
  hasPrevious,
  hasNext,
  onTogglePlay,
  onPrevious,
  onNext,
  onSeek,
  onClose,
}) => {
  const [record, setRecord] = useState<LyricsRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [showTranslation, setShowTranslation] = useState(false);
  const [autoFollow, setAutoFollow] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [artFailed, setArtFailed] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const trackKey = track ? track.videoId || track.id : null;

  useEffect(() => {
    setArtFailed(false);
    setShowTranslation(false);
    setAutoFollow(true);
    lineRefs.current = [];
  }, [trackKey]);

  useEffect(() => {
    if (!open || !track || !trackKey) return;
    const controller = new AbortController();
    setLoading(true);
    fetchLyricsForTrack({
      cacheKey: trackKey,
      title: track.title,
      artist: track.artist,
      durationSeconds: track.durationSeconds,
      signal: controller.signal,
    })
      .then((res) => {
        if (!controller.signal.aborted) {
          setRecord(res.primary);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setRecord(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [open, track, trackKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        }
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const activeLineIndex = useMemo(() => {
    if (!record?.hasSynced) return -1;
    const lookahead = currentTime + 0.25;
    let active = -1;
    for (let i = 0; i < record.syncedLyrics.length; i++) {
      if (record.syncedLyrics[i].timeSeconds <= lookahead) {
        active = i;
      } else {
        break;
      }
    }
    return active;
  }, [record, currentTime]);

  useEffect(() => {
    if (!open || !autoFollow || activeLineIndex < 0) return;
    lineRefs.current[activeLineIndex]?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  }, [open, autoFollow, activeLineIndex]);

  if (!open || !track) return null;

  const firstTranslation = record?.translations
    ? Object.values(record.translations)[0]
    : undefined;
  const safeDuration = Math.max(duration || track.durationSeconds || 0, 1);
  const pct = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore if browser blocks fullscreen
    }
  };

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label="Modo TV con letras sincronizadas"
      className="fixed inset-0 z-[70] bg-[#07070A] text-white flex flex-col overflow-hidden sonata-backdrop-enter"
    >
      {/* Blurred Ambient Backdrop */}
      {track.source !== 'local' && track.thumbnailUrl && !artFailed && (
        <img
          src={track.thumbnailUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setArtFailed(true)}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover scale-110 blur-[64px] opacity-35"
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/70 via-black/55 to-black/85"
      />

      {/* Top Minimal Bar */}
      <header className="relative z-10 px-6 sm:px-10 py-5 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3.5 min-w-0">
          {track.source !== 'local' && track.thumbnailUrl && !artFailed && (
            <img
              src={track.thumbnailUrl}
              alt={track.title}
              referrerPolicy="no-referrer"
              className="h-12 w-12 rounded-xl object-cover shadow-xl shrink-0"
            />
          )}
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-white truncate leading-tight">
              {track.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#C4C4D0] truncate">
              {track.artist}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {firstTranslation && (
            <button
              type="button"
              onClick={() => setShowTranslation((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                showTranslation
                  ? 'bg-[var(--sonata-accent)] text-[var(--sonata-on-accent)]'
                  : 'bg-white/10 hover:bg-white/15 text-white'
              }`}
            >
              <Languages className="h-4 w-4" />
              <span className="hidden sm:inline">Traducción</span>
            </button>
          )}
          {!autoFollow && record?.hasSynced && (
            <button
              type="button"
              onClick={() => setAutoFollow(true)}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white whitespace-nowrap"
            >
              Seguir letra
            </button>
          )}
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-white transition-colors"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modo TV"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Center Stage Lyrics */}
      <main
        onWheel={() => record?.hasSynced && autoFollow && setAutoFollow(false)}
        onTouchMove={() => record?.hasSynced && autoFollow && setAutoFollow(false)}
        className="relative z-10 flex-1 overflow-y-auto px-6 sm:px-14 lg:px-24 py-12"
      >
        <div className="max-w-4xl mx-auto">
          {loading ? (
            <div className="space-y-6 py-16">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-8 rounded-lg bg-white/[0.08] animate-pulse mx-auto"
                  style={{ width: `${48 + ((idx * 17) % 36)}%` }}
                />
              ))}
            </div>
          ) : !record ? (
            <div className="py-24 text-center space-y-2">
              <p className="text-2xl sm:text-3xl font-semibold text-white/90">
                Sin letra disponible
              </p>
              <p className="text-sm text-[#A8A8B5]">
                Puedes buscar o escribir una letra desde el panel de Letras.
              </p>
            </div>
          ) : record.instrumental ? (
            <div className="py-24 text-center">
              <p className="text-3xl sm:text-4xl font-semibold text-white/90">
                Instrumental
              </p>
            </div>
          ) : record.hasSynced ? (
            <div className="space-y-5 sm:space-y-7 py-[18vh] text-center">
              {record.syncedLyrics.map((line, index) => {
                const isActive = index === activeLineIndex;
                const isPast = activeLineIndex >= 0 && index < activeLineIndex;
                const translated =
                  showTranslation && firstTranslation?.syncedLines?.[index]
                    ? firstTranslation.syncedLines[index]
                    : '';
                return (
                  <button
                    key={`${line.timeSeconds}-${index}`}
                    ref={(el) => {
                      lineRefs.current[index] = el;
                    }}
                    type="button"
                    onClick={() => {
                      setAutoFollow(true);
                      onSeek(line.timeSeconds);
                    }}
                    className={`block w-full text-center transition-all duration-300 px-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sonata-accent)] ${
                      isActive
                        ? 'text-white scale-[1.03] opacity-100 font-bold text-3xl sm:text-4xl lg:text-5xl leading-tight'
                        : isPast
                        ? 'text-white/32 hover:text-white/75 font-medium text-xl sm:text-2xl lg:text-3xl leading-snug'
                        : 'text-white/50 hover:text-white/85 font-medium text-xl sm:text-2xl lg:text-3xl leading-snug'
                    }`}
                  >
                    <span className="block">{line.text}</span>
                    {translated && (
                      <span
                        className={`block mt-1.5 font-normal ${
                          isActive
                            ? 'text-lg sm:text-2xl text-[#D6DCED]'
                            : 'text-sm sm:text-lg text-[#A6B2CA]/70'
                        }`}
                      >
                        {translated}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="max-w-3xl mx-auto py-6 text-center">
              <p className="whitespace-pre-line text-xl sm:text-2xl lg:text-3xl leading-relaxed text-white/88 font-medium">
                {showTranslation && firstTranslation?.plainLines?.length
                  ? firstTranslation.plainLines.join('\n')
                  : record.plainLyrics}
              </p>
            </div>
          )}
        </div>
      </main>

      {/* Bottom Floating Playback Controls */}
      <footer className="relative z-10 px-6 sm:px-10 pb-6 pt-4 shrink-0">
        <div className="max-w-2xl mx-auto space-y-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-[var(--font-mono)] tabular-nums text-[#C4C4D0] w-11 text-right">
              {formatSeconds(currentTime)}
            </span>
            <div className="relative flex-1 h-4 flex items-center">
              <div className="w-full h-1 rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full bg-[var(--sonata-accent)] rounded-full transition-[width] duration-150"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={safeDuration}
                step={0.5}
                value={Math.min(currentTime, safeDuration)}
                aria-label="Progreso en modo TV"
                onChange={(e) => onSeek(Number(e.target.value))}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
            <span className="text-xs font-[var(--font-mono)] tabular-nums text-[#C4C4D0] w-11">
              {formatSeconds(safeDuration)}
            </span>
          </div>

          <div className="flex items-center justify-center gap-6">
            <button
              type="button"
              disabled={!hasPrevious}
              onClick={onPrevious}
              aria-label="Anterior"
              className="p-2.5 rounded-full text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-30 transition-colors"
            >
              <SkipBack className="h-5 w-5 fill-current" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
              className="h-14 w-14 rounded-full bg-white text-[#09090B] hover:scale-105 active:scale-95 flex items-center justify-center shadow-2xl transition-transform"
            >
              {isPlaying ? (
                <Pause className="h-6 w-6 fill-current" />
              ) : (
                <Play className="h-6 w-6 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              disabled={!hasNext}
              onClick={onNext}
              aria-label="Siguiente"
              className="p-2.5 rounded-full text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-30 transition-colors"
            >
              <SkipForward className="h-5 w-5 fill-current" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
