import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  HardDrive,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import {
  fetchLyricsForTrack,
  LyricsRecord,
} from '../lib/lyrics';
import { formatSeconds } from '../lib/youtube';
import { PlayableTrack } from './YouTubePlayerBar';

const FALLBACK_COVER =
  '/src/assets/images/empty_playlist_vinyl_1795127664091.jpg';

interface VisualizerModalProps {
  open: boolean;
  track: PlayableTrack;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  analyserNode: AnalyserNode | null;
  hasPrevious: boolean;
  hasNext: boolean;
  onPlayStateChange: (playing: boolean) => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onClose: () => void;
}

export const VisualizerModal: React.FC<VisualizerModalProps> = ({
  open,
  track,
  isPlaying,
  currentTime,
  duration,
  analyserNode,
  hasPrevious,
  hasNext,
  onPlayStateChange,
  onPrevious,
  onNext,
  onSeek,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const [lyricsRecord, setLyricsRecord] = useState<LyricsRecord | null>(null);
  const [loadingLyrics, setLoadingLyrics] = useState(false);

  // Close with Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Fetch / load cached lyrics when opened for track
  useEffect(() => {
    if (!open || !track) return;
    const controller = new AbortController();
    setLoadingLyrics(true);
    fetchLyricsForTrack({
      cacheKey: track.videoId || track.id,
      title: track.title,
      artist: track.artist,
      durationSeconds: track.durationSeconds,
      signal: controller.signal,
    })
      .then((res) => {
        setLyricsRecord(res.primary);
      })
      .catch(() => {
        setLyricsRecord(null);
      })
      .finally(() => {
        setLoadingLyrics(false);
      });

    return () => controller.abort();
  }, [open, track.id, track.videoId, track.title, track.artist, track.durationSeconds]);

  // Real-time spectrum / rhythmic visualizer animation
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let phase = 0;

    const renderFrame = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const w = canvas.clientWidth || 720;
        const h = canvas.clientHeight || 180;
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }

        const ctx2d = canvas.getContext('2d');
        if (ctx2d) {
          ctx2d.save();
          ctx2d.scale(dpr, dpr);
          ctx2d.clearRect(0, 0, w, h);

          const bars = 64;
          const barW = w / bars;
          const bins = analyserNode
            ? new Uint8Array(analyserNode.frequencyBinCount)
            : null;
          if (analyserNode && bins) {
            analyserNode.getByteFrequencyData(bins);
          }

          phase += isPlaying ? 0.08 : 0.015;

          for (let i = 0; i < bars; i++) {
            let amp = 0.08;
            if (bins && isPlaying && track.source === 'local') {
              const binIdx = Math.min(
                bins.length - 1,
                Math.floor((i / bars) * (bins.length * 0.72))
              );
              amp = Math.max(0.06, bins[binIdx] / 255);
            } else if (isPlaying) {
              // Smooth rhythmic visual envelope for iframe streams where cross-origin forbids raw PCM read
              const wave1 = Math.sin(phase * 1.4 + i * 0.28) * 0.5 + 0.5;
              const wave2 = Math.cos(phase * 0.9 - i * 0.14) * 0.5 + 0.5;
              const centerWeight = 1 - Math.abs((i / bars) - 0.5) * 0.75;
              amp = Math.max(0.1, (wave1 * 0.55 + wave2 * 0.45) * centerWeight * 0.78);
            }

            const barH = Math.max(4, amp * (h - 14));
            const x = i * barW + 2;
            const y = h - barH;
            ctx2d.fillStyle =
              amp > 0.7 ? '#FF3B4E' : amp > 0.45 ? 'rgba(255, 82, 99, 0.75)' : 'rgba(244, 244, 246, 0.35)';
            ctx2d.fillRect(x, y, Math.max(2, barW - 4), barH);
          }

          ctx2d.restore();
        }
      }
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [open, analyserNode, isPlaying, track.source]);

  const activeSyncedIdx = useMemo(() => {
    if (!lyricsRecord?.hasSynced || lyricsRecord.syncedLyrics.length === 0) {
      return -1;
    }
    let idx = -1;
    for (let i = 0; i < lyricsRecord.syncedLyrics.length; i++) {
      if (lyricsRecord.syncedLyrics[i].timeSeconds <= currentTime + 0.35) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyricsRecord, currentTime]);

  useEffect(() => {
    if (activeLineRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeSyncedIdx]);

  if (!open) return null;

  const effectiveDuration = duration || track.durationSeconds || 1;
  const progressPct = Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100));

  return (
    <div className="fixed inset-0 z-50 bg-[#09090B] flex flex-col">
      {/* Subtle radial glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          background:
            'radial-gradient(circle at 50% 25%, rgba(255,59,78,0.22), transparent 62%)',
        }}
        aria-hidden="true"
      />

      {/* Top header */}
      <header className="relative z-10 px-6 sm:px-10 py-4 border-b border-white/[0.07] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {track.source === 'local' ? (
            <div className="h-11 w-11 rounded-xl bg-[#181820] border border-white/10 flex items-center justify-center shrink-0">
              <HardDrive className="h-5 w-5 text-[#FF5263]" />
            </div>
          ) : (
            <img
              src={track.thumbnailUrl || FALLBACK_COVER}
              alt={track.title}
              referrerPolicy="no-referrer"
              className="h-11 w-11 rounded-xl object-cover border border-white/10 shrink-0"
            />
          )}
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-white truncate">
              {track.title}
            </h2>
            <p className="text-xs text-[#9898A6] truncate">
              {track.artist} · Modo Karaoke y Visualizador
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/12 bg-[#111115] hover:bg-white/10 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
        >
          <X className="h-4 w-4" />
          <span>Salir</span>
        </button>
      </header>

      {/* Center lyrics / karaoke stage */}
      <div className="relative z-10 flex-1 overflow-y-auto px-6 sm:px-12 py-8 flex flex-col items-center">
        <div className="w-full max-w-3xl flex-1 flex flex-col justify-center">
          {loadingLyrics ? (
            <p className="text-center text-sm text-[#8E8E9B]">
              Buscando letra sincronizada…
            </p>
          ) : lyricsRecord?.hasSynced && lyricsRecord.syncedLyrics.length > 0 ? (
            <div className="space-y-4 py-8 text-center">
              {lyricsRecord.syncedLyrics.map((line, i) => {
                const isActive = i === activeSyncedIdx;
                return (
                  <button
                    key={`${line.timeSeconds}_${i}`}
                    ref={isActive ? activeLineRef : undefined}
                    type="button"
                    onClick={() => onSeek(line.timeSeconds)}
                    className={`block w-full text-center transition-all duration-200 px-3 py-1 rounded-xl ${
                      isActive
                        ? 'text-2xl sm:text-4xl font-bold text-white scale-[1.02]'
                        : i < activeSyncedIdx
                        ? 'text-base sm:text-xl font-medium text-[#5E5E6B] hover:text-[#9898A6]'
                        : 'text-base sm:text-xl font-medium text-[#8E8E9B] hover:text-white'
                    }`}
                  >
                    {line.text}
                  </button>
                );
              })}
            </div>
          ) : lyricsRecord?.plainLyrics ? (
            <div className="max-w-xl mx-auto py-4 text-center whitespace-pre-line text-lg sm:text-xl leading-relaxed text-[#E4E4EC] font-medium">
              {lyricsRecord.plainLyrics}
            </div>
          ) : (
            <div className="text-center space-y-3 py-12">
              <Activity className="h-10 w-10 text-[#FF5263] mx-auto opacity-80" />
              <p className="text-lg font-semibold text-white">
                {track.title}
              </p>
              <p className="text-xs text-[#8E8E9B]">
                No hay letra guardada o disponible para esta canción todavía.
                Disfruta del visualizador de espectro en vivo.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Spectrum + Transport Bar */}
      <div className="relative z-10 border-t border-white/[0.08] bg-[#111115]/90 backdrop-blur-xl px-6 sm:px-10 pt-3 pb-5 space-y-3">
        <canvas
          ref={canvasRef}
          className="w-full h-[92px] block rounded-lg"
        />

        <div className="max-w-3xl mx-auto space-y-2.5">
          <div className="flex items-center gap-3">
            <span className="text-xs font-[var(--font-mono)] text-[#9898A6] tabular-nums w-11 text-right shrink-0">
              {formatSeconds(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={effectiveDuration}
              step={1}
              value={Math.min(currentTime, effectiveDuration)}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Progreso"
              className="studio-range flex-1"
              style={{
                background: `linear-gradient(to right, #FF3B4E ${progressPct}%, rgba(255,255,255,0.16) ${progressPct}%)`,
                height: '4px',
                borderRadius: '9999px',
              }}
            />
            <span className="text-xs font-[var(--font-mono)] text-[#9898A6] tabular-nums w-11 shrink-0">
              {formatSeconds(effectiveDuration)}
            </span>
          </div>

          <div className="flex items-center justify-center gap-6">
            <button
              type="button"
              onClick={onPrevious}
              disabled={!hasPrevious}
              aria-label="Canción anterior"
              className="p-2 rounded-lg text-[#D8D8E0] hover:text-white disabled:opacity-30"
            >
              <SkipBack className="h-5 w-5 fill-current" />
            </button>
            <button
              type="button"
              onClick={() => onPlayStateChange(!isPlaying)}
              aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
              className="h-12 w-12 rounded-full bg-white text-[#09090B] hover:scale-105 transition-transform flex items-center justify-center shadow-lg"
            >
              {isPlaying ? (
                <Pause className="h-5 w-5 fill-current" />
              ) : (
                <Play className="h-5 w-5 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={!hasNext}
              aria-label="Siguiente canción"
              className="p-2 rounded-lg text-[#D8D8E0] hover:text-white disabled:opacity-30"
            >
              <SkipForward className="h-5 w-5 fill-current" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
