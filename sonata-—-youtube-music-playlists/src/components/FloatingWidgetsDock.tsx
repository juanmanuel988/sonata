import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  ListMusic,
  NotebookPen,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Timer,
} from 'lucide-react';
import {
  loadLocalYoutubePlaylists,
  LocalYouTubePlaylist,
  localYouTubeTrackToPlayable,
  subscribeLocalYoutubePlaylists,
} from '../lib/localYoutubePlaylist';
import { FloatingWidgetId } from '../lib/sonataBackup';
import { loadUserChordNotes } from '../lib/userPreferences';
import { PlayableTrack } from './YouTubePlayerBar';

interface FloatingWidgetsDockProps {
  userId?: string | null;
  enabledIds: FloatingWidgetId[];
  hasPlayerBar: boolean;
  hasMobileBottomNav?: boolean;
  sleepMode: 'off' | 'timer' | 'end_of_track';
  sleepRemainingSec: number;
  eqBands: [number, number, number, number, number];
  karaokeMode: boolean;
  onEqBandsChange: (bands: [number, number, number, number, number]) => void;
  onToggleKaraoke: () => void;
  onPlayTrack: (track: PlayableTrack, queue?: PlayableTrack[]) => void;
  onOpenWidgetsSettings: () => void;
}

const MINI_EQ_PRESETS: {
  label: string;
  bands: [number, number, number, number, number];
}[] = [
  { label: 'Plano', bands: [0, 0, 0, 0, 0] },
  { label: 'Bass', bands: [8, 4, 0, 1, 2] },
  { label: 'Voz', bands: [-2, 1, 5, 4, 2] },
];

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const FloatingWidgetsDock: React.FC<FloatingWidgetsDockProps> = ({
  userId,
  enabledIds,
  hasPlayerBar,
  hasMobileBottomNav = false,
  sleepMode,
  sleepRemainingSec,
  eqBands,
  karaokeMode,
  onEqBandsChange,
  onToggleKaraoke,
  onPlayTrack,
  onOpenWidgetsSettings,
}) => {
  const [scrolled, setScrolled] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [pomodoroSec, setPomodoroSec] = useState(25 * 60);
  const [pomodoroRunning, setPomodoroRunning] = useState(false);
  const [localYtLists, setLocalYtLists] = useState<LocalYouTubePlaylist[]>(() =>
    loadLocalYoutubePlaylists()
  );
  const [notesPreview, setNotesPreview] = useState(() =>
    loadUserChordNotes(userId)
  );

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 240);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!enabledIds.includes('quick_clock')) return;
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, [enabledIds]);

  useEffect(() => {
    if (!pomodoroRunning) return;
    const t = window.setInterval(() => {
      setPomodoroSec((prev) => {
        if (prev <= 1) {
          setPomodoroRunning(false);
          return 25 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [pomodoroRunning]);

  useEffect(() => {
    return subscribeLocalYoutubePlaylists(() => {
      setLocalYtLists(loadLocalYoutubePlaylists());
    });
  }, []);

  useEffect(() => {
    if (!scrolled) return;
    setNotesPreview(loadUserChordNotes(userId));
  }, [scrolled, userId]);

  if (enabledIds.length === 0 || !scrolled) return null;

  const firstLocalYtList = localYtLists.find((l) => l.tracks.length > 0) || null;
  const timeText = now.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const isEqPreset = (bands: [number, number, number, number, number]) =>
    bands.every((v, i) => v === (eqBands[i] || 0));

  return (
    <div
      className={`fixed left-3 sm:left-5 lg:left-[280px] z-[26] max-w-[calc(100vw-24px)] sm:max-w-lg transition-all duration-200 ${
        hasPlayerBar
          ? hasMobileBottomNav
            ? 'bottom-[calc(138px+env(safe-area-inset-bottom))] lg:bottom-[86px]'
            : 'bottom-[82px] sm:bottom-[86px]'
          : hasMobileBottomNav
            ? 'bottom-[calc(68px+env(safe-area-inset-bottom))] lg:bottom-4'
            : 'bottom-4'
      }`}
    >
      <div className="rounded-2xl border border-white/[0.12] bg-[#101016]/90 backdrop-blur-xl shadow-[0_12px_32px_rgba(0,0,0,0.65)] px-2.5 py-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          title={
            collapsed
              ? 'Expandir mini widgets'
              : 'Contraer mini widgets'
          }
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[10px] font-semibold text-[#D4D4DC] hover:text-white transition-colors shrink-0"
        >
          <span>Mini</span>
          {collapsed ? (
            <ChevronUp className="h-3 w-3" />
          ) : (
            <ChevronDown className="h-3 w-3" />
          )}
        </button>

        {!collapsed && (
          <>
            {enabledIds.includes('quick_clock') && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.07] text-[11px] font-[var(--font-mono)] text-white tabular-nums shrink-0">
                <Clock className="h-3 w-3 text-[#FF5263]" />
                <span>{timeText}</span>
                {sleepMode === 'timer' && sleepRemainingSec > 0 && (
                  <span className="text-[#FF8A96] pl-1 border-l border-white/10">
                    {formatTimer(sleepRemainingSec)}
                  </span>
                )}
              </div>
            )}

            {enabledIds.includes('pomodoro_focus') && (
              <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/[0.04] border border-white/[0.07] text-[11px] font-[var(--font-mono)] text-white tabular-nums shrink-0">
                <Timer className="h-3 w-3 text-amber-400" />
                <span>{formatTimer(pomodoroSec)}</span>
                <button
                  type="button"
                  onClick={() => setPomodoroRunning((r) => !r)}
                  aria-label={
                    pomodoroRunning ? 'Pausar Pomodoro' : 'Iniciar Pomodoro'
                  }
                  className="p-0.5 rounded text-[#D4D4DC] hover:text-white"
                >
                  {pomodoroRunning ? (
                    <Pause className="h-3 w-3" />
                  ) : (
                    <Play className="h-3 w-3 fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPomodoroRunning(false);
                    setPomodoroSec(25 * 60);
                  }}
                  aria-label="Reiniciar Pomodoro"
                  className="p-0.5 rounded text-[#8E8E9B] hover:text-white"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                </button>
              </div>
            )}

            {enabledIds.includes('quick_eq') && (
              <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.04] border border-white/[0.07] shrink-0">
                <Sliders className="h-3 w-3 text-[#8E8E9B] mr-0.5" />
                {MINI_EQ_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => onEqBandsChange(p.bands)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${
                      isEqPreset(p.bands)
                        ? 'bg-[#FF3B4E]/25 text-white'
                        : 'text-[#9E9EAB] hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onToggleKaraoke}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${
                    karaokeMode
                      ? 'bg-[#FF3B4E] text-white'
                      : 'text-[#9E9EAB] hover:text-white'
                  }`}
                >
                  Voz-
                </button>
              </div>
            )}

            {enabledIds.includes('local_yt_playlist') && firstLocalYtList && (
              <button
                type="button"
                onClick={() => {
                  const queue = firstLocalYtList.tracks.map(
                    localYouTubeTrackToPlayable
                  );
                  if (queue.length > 0) {
                    onPlayTrack(queue[0], queue);
                  }
                }}
                title={`Reproducir «${firstLocalYtList.name}»`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.07] text-[11px] font-medium text-white max-w-[160px] transition-colors shrink-0"
              >
                <ListMusic className="h-3 w-3 text-[#FF5263] shrink-0" />
                <span className="truncate">{firstLocalYtList.name}</span>
              </button>
            )}

            {enabledIds.includes('chord_notes') && notesPreview.trim() && (
              <button
                type="button"
                onClick={onOpenWidgetsSettings}
                title={notesPreview}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.07] text-[11px] text-[#D4D4DC] max-w-[150px] transition-colors shrink-0"
              >
                <NotebookPen className="h-3 w-3 text-[#9E9EAB] shrink-0" />
                <span className="truncate">{notesPreview.trim()}</span>
              </button>
            )}
          </>
        )}

        {collapsed && enabledIds.includes('quick_clock') && (
          <span className="text-[11px] font-[var(--font-mono)] text-white tabular-nums pr-1">
            {timeText}
          </span>
        )}
      </div>
    </div>
  );
};
