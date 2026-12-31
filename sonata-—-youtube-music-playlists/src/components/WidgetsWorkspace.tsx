import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Clock,
  Download,
  Drum,
  FileText,
  HardDrive,
  History,
  LayoutGrid,
  Link2,
  ListMusic,
  Mic,
  Music,
  NotebookPen,
  Pause,
  Pin,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  Shuffle,
  Sliders,
  Square,
  Timer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { LocalTrack } from '../lib/localAudio';
import { getListeningStats, LocalPlaylist, TrackStatEntry } from '../lib/localStore';
import {
  addTrackToLocalYoutubePlaylist,
  createLocalYoutubePlaylist,
  deleteLocalYoutubePlaylist,
  exportLocalYoutubePlaylistsJson,
  importLocalYoutubePlaylistJson,
  loadLocalYoutubePlaylists,
  LocalYouTubePlaylist,
  localYouTubeTrackToPlayable,
  playableToLocalYouTubeTrack,
  removeTrackFromLocalYoutubePlaylist,
  resolveYouTubeTrackFromInput,
  subscribeLocalYoutubePlaylists,
} from '../lib/localYoutubePlaylist';
import {
  listAllSavedLyrics,
  SavedLyricsEntry,
  saveLyricsOffline,
} from '../lib/lyrics';
import {
  loadPinnedPlaylistIds,
  loadUserChordNotes,
  savePinnedPlaylistIds,
  saveUserChordNotes,
  UPCOMING_WIDGET_CATALOG,
  WidgetLayoutMode,
} from '../lib/userPreferences';
import { YouTubePlaylist } from '../lib/youtube';
import { AssistantAction } from '../lib/geminiAssistant';
import { GeminiAssistantWidget } from './GeminiAssistantWidget';
import { SilverGoldDiscIcon } from './SecretUserDiscModal';
import { PlayableTrack } from './YouTubePlayerBar';

interface WidgetsWorkspaceProps {
  userId?: string | null;
  widgetLayout: WidgetLayoutMode;
  activeWidgets: string[];
  playlists: YouTubePlaylist[];
  localPlaylists: LocalPlaylist[];
  localTracks: LocalTrack[];
  recentHistory: PlayableTrack[];
  currentTrack: PlayableTrack | null;
  isPlaying: boolean;
  activeTab?: string;
  sleepMode: 'off' | 'timer' | 'end_of_track';
  sleepRemainingSec: number;
  onSleepTimerChange: (
    mode: 'off' | 'timer' | 'end_of_track',
    remainingSec: number
  ) => void;
  eqBands: [number, number, number, number, number];
  onEqBandsChange: (bands: [number, number, number, number, number]) => void;
  karaokeMode: boolean;
  onToggleKaraoke: () => void;
  onSelectPlaylist: (playlistId: string) => void;
  onShufflePlaylist: (playlist: YouTubePlaylist) => void;
  onPlayTrack: (track: PlayableTrack, queue?: PlayableTrack[]) => void;
  onSaveVoiceNoteToLocal: (
    blob: Blob,
    durationSec: number,
    title: string,
    openInStudio?: boolean
  ) => Promise<void>;
  onPausePlayback: () => void;
  onOpenLocalLibrary: () => void;
  onOpenStudio: () => void;
  onOpenSettingsWidgets: () => void;
  onOpenSecretDisc: () => void;
  onExecuteAssistantAction?: (action: AssistantAction) => void;
  onNotify: (type: 'info' | 'error', text: string) => void;
}

const EQ_PRESETS: {
  label: string;
  bands: [number, number, number, number, number];
}[] = [
  { label: 'Plano', bands: [0, 0, 0, 0, 0] },
  { label: 'Bass Boost', bands: [8, 4, 0, 1, 2] },
  { label: 'Voz clara', bands: [-2, 1, 5, 4, 2] },
  { label: 'Acústico', bands: [4, 2, 0, 2, 3] },
  { label: 'Noche', bands: [3, 1, -2, -2, -4] },
];

const QUICK_CHORDS = ['Am', 'C', 'G', 'F', 'Dm', 'Em', 'D', 'E7'];

function formatMmSs(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const WidgetsWorkspace: React.FC<WidgetsWorkspaceProps> = ({
  userId,
  widgetLayout,
  activeWidgets,
  playlists,
  localPlaylists,
  localTracks,
  recentHistory,
  currentTrack,
  isPlaying,
  activeTab,
  sleepMode,
  sleepRemainingSec,
  onSleepTimerChange,
  eqBands,
  onEqBandsChange,
  karaokeMode,
  onToggleKaraoke,
  onSelectPlaylist,
  onShufflePlaylist,
  onPlayTrack,
  onSaveVoiceNoteToLocal,
  onPausePlayback,
  onOpenLocalLibrary,
  onOpenStudio,
  onOpenSettingsWidgets,
  onOpenSecretDisc,
  onExecuteAssistantAction,
  onNotify,
}) => {
  const enabledSet = useMemo(() => new Set(activeWidgets), [activeWidgets]);

  // 1. Live Clock state (only interval when quick_clock is enabled)
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    if (!enabledSet.has('quick_clock')) return;
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, [enabledSet]);

  // 2. Pinned playlists (per-user in localStorage)
  const [pinnedIds, setPinnedIds] = useState<string[]>(() =>
    loadPinnedPlaylistIds(userId)
  );
  useEffect(() => {
    setPinnedIds(loadPinnedPlaylistIds(userId));
  }, [userId]);

  const togglePinPlaylist = (id: string) => {
    setPinnedIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [id, ...prev].slice(0, 12);
      savePinnedPlaylistIds(userId, next);
      return next;
    });
  };

  // 3. Saved Offline Lyrics widget state
  const [savedLyrics, setSavedLyrics] = useState<SavedLyricsEntry[]>([]);
  const [selectedLyric, setSelectedLyric] = useState<SavedLyricsEntry | null>(
    null
  );
  const [showWidgetTranslation, setShowWidgetTranslation] = useState(false);
  const loadLyricsSnapshot = useCallback(async () => {
    const entries = await listAllSavedLyrics();
    setSavedLyrics(entries);
    setSelectedLyric((prev) => {
      if (entries.length === 0) return null;
      if (prev) {
        return entries.find((e) => e.storageKey === prev.storageKey) || entries[0];
      }
      return entries[0];
    });
  }, []);

  useEffect(() => {
    if (!enabledSet.has('lyrics_pin')) return;
    void loadLyricsSnapshot();
  }, [enabledSet, currentTrack?.id, loadLyricsSnapshot]);

  // 4. Mini Pad & Metronome Web Audio synthesizer
  const synthCtxRef = useRef<AudioContext | null>(null);
  const [metroBpm, setMetroBpm] = useState(110);
  const [metroRunning, setMetroRunning] = useState(false);
  const [metroBeat, setMetroBeat] = useState(0);
  const tapTimesRef = useRef<number[]>([]);

  const ensureSynthCtx = (): AudioContext | null => {
    try {
      if (!synthCtxRef.current || synthCtxRef.current.state === 'closed') {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        synthCtxRef.current = new AudioCtx();
      }
      if (synthCtxRef.current.state === 'suspended') {
        void synthCtxRef.current.resume();
      }
      return synthCtxRef.current;
    } catch {
      return null;
    }
  };

  const triggerMetroClick = useCallback((accent: boolean) => {
    const ctx = ensureSynthCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 1320 : 880, t);
    gain.gain.setValueAtTime(accent ? 0.22 : 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
  }, []);

  const triggerDrumPad = (pad: 'kick' | 'snare' | 'hat' | 'clap') => {
    const ctx = ensureSynthCtx();
    if (!ctx) return;
    const t = ctx.currentTime;

    if (pad === 'kick') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.16);
      gain.gain.setValueAtTime(0.55, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.23);
      return;
    }

    const dur = pad === 'hat' ? 0.06 : pad === 'clap' ? 0.14 : 0.16;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = pad === 'hat' ? 'highpass' : 'bandpass';
    filter.frequency.value = pad === 'hat' ? 6800 : pad === 'clap' ? 1850 : 1200;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(pad === 'hat' ? 0.18 : 0.34, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(t);
  };

  useEffect(() => {
    if (!metroRunning || !enabledSet.has('studio_pad')) return;
    const intervalMs = Math.max(250, Math.round((60 / metroBpm) * 1000));
    let beatIdx = 0;
    setMetroBeat(1);
    triggerMetroClick(true);

    const timer = window.setInterval(() => {
      beatIdx = (beatIdx + 1) % 4;
      setMetroBeat(beatIdx + 1);
      triggerMetroClick(beatIdx === 0);
    }, intervalMs);

    return () => {
      window.clearInterval(timer);
      setMetroBeat(0);
    };
  }, [metroRunning, metroBpm, enabledSet, triggerMetroClick]);

  useEffect(() => {
    return () => {
      synthCtxRef.current?.close().catch(() => {});
    };
  }, []);

  const handleTapTempo = () => {
    const nowMs = Date.now();
    const recent = tapTimesRef.current.filter((t) => nowMs - t < 2200);
    recent.push(nowMs);
    tapTimesRef.current = recent.slice(-5);
    if (recent.length >= 2) {
      let sumDiff = 0;
      for (let i = 1; i < recent.length; i++) {
        sumDiff += recent[i] - recent[i - 1];
      }
      const avgMs = sumDiff / (recent.length - 1);
      const nextBpm = Math.min(180, Math.max(60, Math.round(60000 / avgMs)));
      setMetroBpm(nextBpm);
    }
  };

  // 5. Listening Stats snapshot (live-subscribed to sonata-stats-updated)
  const [statsVersion, setStatsVersion] = useState(0);
  const [statsModalOpen, setStatsModalOpen] = useState(false);

  useEffect(() => {
    const handleStatsUpdate = () => setStatsVersion((v) => v + 1);
    window.addEventListener('sonata-stats-updated', handleStatsUpdate);
    return () =>
      window.removeEventListener('sonata-stats-updated', handleStatsUpdate);
  }, []);

  const statsSnapshot = useMemo(
    () => getListeningStats(),
    [statsVersion, currentTrack?.id, isPlaying]
  );

  const handlePlayStatTrack = (t: TrackStatEntry) => {
    if (t.source === 'youtube' && t.videoId) {
      onPlayTrack({
        id: `stat_${t.videoId}`,
        videoId: t.videoId,
        title: t.title,
        artist: t.artist,
        thumbnailUrl:
          t.thumbnailUrl ||
          `https://i.ytimg.com/vi/${t.videoId}/mqdefault.jpg`,
        durationSeconds: 0,
        durationFormatted: '',
        source: 'youtube',
      });
    } else if (t.source === 'local') {
      const match = localTracks.find(
        (lt) => lt.title.toLowerCase() === t.title.toLowerCase()
      );
      if (match) {
        onPlayTrack({
          id: match.id,
          videoId: match.id,
          title: match.title,
          artist: match.artist,
          thumbnailUrl: '',
          durationSeconds: match.durationSeconds,
          durationFormatted: match.durationFormatted,
          source: 'local',
          localUrl: match.objectUrl,
        });
      } else {
        onOpenLocalLibrary();
      }
    }
  };

  // 7. Voice Recorder widget state
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceElapsedSec, setVoiceElapsedSec] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [voiceTitle, setVoiceTitle] = useState('Idea musical');
  const [isSavingVoice, setIsSavingVoice] = useState(false);

  useEffect(() => {
    if (!isRecordingVoice) return;
    const t = window.setInterval(() => setVoiceElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [isRecordingVoice]);

  useEffect(() => {
    return () => {
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
      recordStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, [recordedUrl]);

  const startVoiceRecording = async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      onNotify(
        'error',
        'Tu navegador no permite grabar audio desde el micrófono.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStreamRef.current = stream;
      recordChunksRef.current = [];
      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(null);
      }
      setRecordedBlob(null);
      setVoiceElapsedSec(0);

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          recordChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(recordChunksRef.current, { type: mimeType });
        if (blob.size > 0) {
          setRecordedBlob(blob);
          setRecordedUrl(URL.createObjectURL(blob));
        }
        stream.getTracks().forEach((tr) => tr.stop());
        recordStreamRef.current = null;
      };

      recorder.start(250);
      setIsRecordingVoice(true);
    } catch {
      onNotify(
        'error',
        'No se obtuvo permiso de micrófono para grabar la nota de voz.'
      );
    }
  };

  const stopVoiceRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop();
    }
    setIsRecordingVoice(false);
  };

  const handleSaveRecordedIdea = async (openInStudio = false) => {
    if (!recordedBlob) return;
    setIsSavingVoice(true);
    try {
      await onSaveVoiceNoteToLocal(
        recordedBlob,
        Math.max(1, voiceElapsedSec),
        voiceTitle.trim() || 'Idea musical',
        openInStudio
      );
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
      setRecordedBlob(null);
      setVoiceElapsedSec(0);
    } finally {
      setIsSavingVoice(false);
    }
  };

  // 9. Pomodoro Focus Timer state
  const [pomoFocusMin, setPomoFocusMin] = useState(25);
  const [pomoBreakMin, setPomoBreakMin] = useState(5);
  const [pomoPhase, setPomoPhase] = useState<'focus' | 'break'>('focus');
  const [pomoRunning, setPomoRunning] = useState(false);
  const [pomoRemainingSec, setPomoRemainingSec] = useState(25 * 60);
  const [pauseMusicOnPomoEnd, setPauseMusicOnPomoEnd] = useState(true);
  const pomoMusicRef = useRef({ pauseMusicOnPomoEnd, onPausePlayback });
  pomoMusicRef.current = { pauseMusicOnPomoEnd, onPausePlayback };

  useEffect(() => {
    if (!pomoRunning) return;
    const t = window.setInterval(() => {
      setPomoRemainingSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [pomoRunning]);

  useEffect(() => {
    if (!pomoRunning || pomoRemainingSec > 0) return;
    const nextPhase = pomoPhase === 'focus' ? 'break' : 'focus';
    if (pomoPhase === 'focus' && pomoMusicRef.current.pauseMusicOnPomoEnd) {
      pomoMusicRef.current.onPausePlayback();
    }
    setPomoPhase(nextPhase);
    setPomoRunning(false);
    setPomoRemainingSec(
      (nextPhase === 'focus' ? pomoFocusMin : pomoBreakMin) * 60
    );
    onNotify(
      'info',
      nextPhase === 'break'
        ? 'Bloque Pomodoro completado. Hora de descansar.'
        : 'Descanso terminado. Listo para otro bloque.'
    );
  }, [pomoRunning, pomoRemainingSec, pomoPhase, pomoFocusMin, pomoBreakMin, onNotify]);

  // 10. Chord & Musical Goals Notepad (per user)
  const [chordNotes, setChordNotes] = useState(() =>
    loadUserChordNotes(userId)
  );
  useEffect(() => {
    setChordNotes(loadUserChordNotes(userId));
  }, [userId]);

  const handleUpdateNotes = (next: string) => {
    setChordNotes(next);
    saveUserChordNotes(userId, next);
  };

  // 11. Offline storage monitor
  const [browserQuotaInfo, setBrowserQuotaInfo] = useState<{
    usedMb: number;
    quotaMb: number;
  } | null>(null);
  const [savedLyricsCount, setSavedLyricsCount] = useState(0);

  useEffect(() => {
    if (!enabledSet.has('offline_storage')) return;
    void listAllSavedLyrics().then((list) => setSavedLyricsCount(list.length));
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.estimate === 'function'
    ) {
      navigator.storage
        .estimate()
        .then((est) => {
          if (est.usage !== undefined && est.quota !== undefined) {
            setBrowserQuotaInfo({
              usedMb: est.usage / (1024 * 1024),
              quotaMb: est.quota / (1024 * 1024),
            });
          }
        })
        .catch(() => {});
    }
  }, [enabledSet, localTracks.length, localPlaylists.length]);

  // 12. Local YouTube Playlist widget state (device-stored, no login required)
  const [localYtPlaylists, setLocalYtPlaylists] = useState<
    LocalYouTubePlaylist[]
  >(() => loadLocalYoutubePlaylists());
  const [activeLocalYtId, setActiveLocalYtId] = useState<string>(
    () => loadLocalYoutubePlaylists()[0]?.id || 'default_local_yt'
  );
  const [ytLinkInput, setYtLinkInput] = useState('');
  const [isAddingYtLink, setIsAddingYtLink] = useState(false);
  const [newYtListName, setNewYtListName] = useState('');
  const [showNewYtListForm, setShowNewYtListForm] = useState(false);
  const importYtInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = subscribeLocalYoutubePlaylists((lists) => {
      setLocalYtPlaylists(lists);
      setActiveLocalYtId((prev) =>
        lists.some((p) => p.id === prev) ? prev : lists[0]?.id || ''
      );
    });
    return unsub;
  }, []);

  const activeLocalYtPlaylist = useMemo(() => {
    return (
      localYtPlaylists.find((p) => p.id === activeLocalYtId) ||
      localYtPlaylists[0]
    );
  }, [localYtPlaylists, activeLocalYtId]);

  const handleAddYouTubeLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ytLinkInput.trim() || !activeLocalYtPlaylist) return;
    setIsAddingYtLink(true);
    try {
      const resolved = await resolveYouTubeTrackFromInput(ytLinkInput);
      const result = addTrackToLocalYoutubePlaylist(
        activeLocalYtPlaylist.id,
        resolved
      );
      setLocalYtPlaylists(result.lists);
      if (result.added) {
        setYtLinkInput('');
        onNotify(
          'info',
          `«${resolved.title}» guardada en «${result.targetPlaylistName}».`
        );
      } else {
        onNotify('info', 'Esta canción ya está en tu playlist local de YouTube.');
      }
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : 'No se pudo agregar ese enlace de YouTube.'
      );
    } finally {
      setIsAddingYtLink(false);
    }
  };

  const handleSaveCurrentYouTubeTrack = () => {
    if (!currentTrack || !activeLocalYtPlaylist) return;
    const converted = playableToLocalYouTubeTrack(currentTrack);
    if (!converted) {
      onNotify(
        'error',
        'Esta función guarda enlaces de YouTube; las pistas locales ya están en tu dispositivo.'
      );
      return;
    }
    const result = addTrackToLocalYoutubePlaylist(
      activeLocalYtPlaylist.id,
      converted
    );
    setLocalYtPlaylists(result.lists);
    if (result.added) {
      onNotify(
        'info',
        `«${converted.title}» guardada en «${result.targetPlaylistName}».`
      );
    } else {
      onNotify('info', 'La canción actual ya estaba en esta lista.');
    }
  };

  const handlePlayLocalYtList = (shuffleMode = false) => {
    if (!activeLocalYtPlaylist || activeLocalYtPlaylist.tracks.length === 0) {
      onNotify('error', 'Agrega primero al menos un enlace de YouTube.');
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      onNotify(
        'error',
        'Necesitas conexión a internet para reproducir tu playlist local de YouTube.'
      );
      return;
    }
    const playable = activeLocalYtPlaylist.tracks.map(
      localYouTubeTrackToPlayable
    );
    const ordered = shuffleMode
      ? [...playable].sort(() => Math.random() - 0.5)
      : playable;
    onPlayTrack(ordered[0], ordered);
  };

  const orderedActiveWidgets = UPCOMING_WIDGET_CATALOG.filter((w) =>
    enabledSet.has(w.id)
  );

  const totalLocalMb = useMemo(() => {
    const bytes = localTracks.reduce((acc, t) => acc + (t.fileSizeBytes || 0), 0);
    return (bytes / (1024 * 1024)).toFixed(1);
  }, [localTracks]);

  const pinnedPlaylists = useMemo(() => {
    const byId = new Map(playlists.map((p) => [p.id, p]));
    const picked = pinnedIds
      .map((id) => byId.get(id))
      .filter((p): p is YouTubePlaylist => Boolean(p));
    return picked.length > 0 ? picked : playlists.slice(0, 3);
  }, [playlists, pinnedIds]);

  const renderWidgetCard = (widgetId: string) => {
    switch (widgetId) {
      case 'quick_clock':
        return (
          <div
            key={widgetId}
            className="rounded-2xl border border-white/[0.08] bg-[#14141A] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#FF5263]" />
                <h3 className="text-xs font-semibold text-white">
                  Reloj y apagado
                </h3>
              </div>
              {sleepMode !== 'off' && (
                <button
                  type="button"
                  onClick={() => onSleepTimerChange('off', 0)}
                  className="text-[11px] text-[#FF8A96] hover:text-white"
                >
                  Desactivar
                </button>
              )}
            </div>

            <div>
              <p className="text-2xl font-bold text-white font-[var(--font-mono)] tabular-nums tracking-tight">
                {now.toLocaleTimeString('es-MX', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </p>
              <p className="text-[11px] text-[#8E8E9B] capitalize">
                {now.toLocaleDateString('es-MX', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
              </p>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
              <p className="text-[11px] text-[#9898A6] tabular-nums">
                {sleepMode === 'timer'
                  ? `Apagado en ${formatMmSs(sleepRemainingSec)}`
                  : sleepMode === 'end_of_track'
                  ? 'Se pausará al terminar esta canción'
                  : 'Temporizador de sueño'}
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {[15, 30, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onSleepTimerChange('timer', m * 60)}
                    className="px-2 py-1.5 rounded-lg border border-white/10 bg-[#09090B] hover:bg-[#FF3B4E] hover:border-[#FF3B4E] text-[11px] font-medium text-white transition-colors tabular-nums"
                  >
                    {m}m
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onSleepTimerChange('end_of_track', 0)}
                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium transition-colors ${
                    sleepMode === 'end_of_track'
                      ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                      : 'bg-[#09090B] border-white/10 text-[#D4D4DC] hover:text-white'
                  }`}
                >
                  Fin
                </button>
              </div>
            </div>
          </div>
        );

      case 'favorite_shortcuts':
        return (
          <div
            key={widgetId}
            className="rounded-2xl border border-white/[0.08] bg-[#14141A] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ListMusic className="h-4 w-4 text-[#FF5263]" />
                <h3 className="text-xs font-semibold text-white">
                  Listas fijadas
                </h3>
              </div>
              {playlists.length > 0 && (
                <select
                  aria-label="Fijar o quitar lista"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) togglePinPlaylist(e.target.value);
                  }}
                  className="max-w-[130px] rounded-lg bg-[#09090B] border border-white/10 px-2 py-1 text-[11px] text-[#D4D4DC]"
                >
                  <option value="">+ Fijar lista</option>
                  {playlists.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pinnedIds.includes(pl.id) ? '✓ ' : ''}
                      {pl.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {pinnedPlaylists.length === 0 && localPlaylists.length === 0 ? (
              <p className="text-xs text-[#8E8E9B]">
                Tus listas cargadas aparecerán aquí para abrirlas o mezclarlas en
                un toque.
              </p>
            ) : (
              <div className="space-y-1.5">
                {pinnedPlaylists.slice(0, 4).map((pl) => (
                  <div
                    key={pl.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#09090B] border border-white/[0.06] px-2.5 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectPlaylist(pl.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="text-xs font-medium text-white truncate">
                        {pl.title}
                      </p>
                      <p className="text-[11px] text-[#7E7E8B] tabular-nums">
                        {pl.itemCount} pistas
                      </p>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => togglePinPlaylist(pl.id)}
                        title={
                          pinnedIds.includes(pl.id)
                            ? 'Quitar de fijadas'
                            : 'Fijar lista'
                        }
                        className={`p-1.5 rounded-lg transition-colors ${
                          pinnedIds.includes(pl.id)
                            ? 'text-[#FF5263]'
                            : 'text-[#6E6E7A] hover:text-white'
                        }`}
                      >
                        <Pin className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onShufflePlaylist(pl)}
                        title={`Aleatorio en ${pl.title}`}
                        className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-[#FF3B4E] text-[#D4D4DC] hover:text-white transition-colors"
                      >
                        <Shuffle className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
                {localPlaylists.slice(0, 2).map((lpl) => (
                  <button
                    key={lpl.id}
                    type="button"
                    onClick={onOpenLocalLibrary}
                    className="w-full flex items-center justify-between gap-2 rounded-xl bg-[#09090B] border border-white/[0.06] px-2.5 py-2 text-left hover:border-white/20"
                  >
                    <span className="text-xs font-medium text-white truncate">
                      {lpl.name}
                    </span>
                    <span className="text-[11px] text-[#8E8E9B] shrink-0">
                      Local · {lpl.trackIds.length}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );

      case 'lyrics_pin':
        return (
          <div
            key={widgetId}
            className="rounded-2xl border border-white/[0.08] bg-[#14141A] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#FF5263]" />
                <h3 className="text-xs font-semibold text-white">
                  Letras guardadas ({savedLyrics.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void loadLyricsSnapshot()}
                aria-label="Actualizar letras guardadas"
                className="p-1 rounded-md text-[#8E8E9B] hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>

            {savedLyrics.length === 0 ? (
              <p className="text-xs text-[#8E8E9B]">
                Guarda la letra de cualquier canción desde el reproductor y la
                tendrás aquí incluso sin internet.
              </p>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {savedLyrics.slice(0, 5).map((entry) => {
                    const active =
                      selectedLyric?.storageKey === entry.storageKey;
                    return (
                      <button
                        key={entry.storageKey}
                        type="button"
                        onClick={() => setSelectedLyric(entry)}
                        className={`max-w-[160px] truncate px-2.5 py-1 rounded-lg border text-[11px] transition-colors ${
                          active
                            ? 'bg-[#FF3B4E]/20 border-[#FF3B4E]/45 text-white font-medium'
                            : 'bg-[#09090B] border-white/[0.08] text-[#B3B3BE] hover:text-white'
                        }`}
                      >
                        {entry.pinned ? '★ ' : ''}
                        {entry.trackTitle}
                      </button>
                    );
                  })}
                </div>

                {selectedLyric && (
                  <div className="rounded-xl bg-[#09090B] border border-white/[0.07] p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold text-white truncate">
                        {selectedLyric.trackTitle} · {selectedLyric.trackArtist}
                      </p>
                      <div className="flex items-center gap-2 shrink-0">
                        {selectedLyric.record.translations &&
                          Object.keys(selectedLyric.record.translations).length >
                            0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setShowWidgetTranslation((v) => !v)
                              }
                              className="text-[11px] text-[#A6B2CA] hover:text-white"
                            >
                              {showWidgetTranslation
                                ? 'Original'
                                : 'Traducción'}
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={async () => {
                            const updated = await saveLyricsOffline({
                              storageKey: selectedLyric.storageKey,
                              trackTitle: selectedLyric.trackTitle,
                              trackArtist: selectedLyric.trackArtist,
                              record: selectedLyric.record,
                              pinned: !selectedLyric.pinned,
                            });
                            setSelectedLyric(updated);
                            await loadLyricsSnapshot();
                          }}
                          className="text-[11px] text-[#FF8A96] hover:underline"
                        >
                          {selectedLyric.pinned ? 'Desfijar' : 'Fijar'}
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#B3B3BE] whitespace-pre-line max-h-24 overflow-y-auto leading-relaxed">
                      {(() => {
                        const firstTrans = selectedLyric.record.translations
                          ? Object.values(selectedLyric.record.translations)[0]
                          : undefined;
                        if (showWidgetTranslation && firstTrans) {
                          const lines =
                            firstTrans.plainLines.length > 0
                              ? firstTrans.plainLines
                              : firstTrans.syncedLines;
                          if (lines.length > 0) return lines.join('\n');
                        }
                        return (
                          selectedLyric.record.plainLyrics ||
                          selectedLyric.record.syncedLyrics
                            .map((l) => l.text)
                            .join('\n') ||
                          'Instrumental'
                        );
                      })()}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        );

      case 'studio_pad':
        return (
          <div
            key={widgetId}
            className="rounded-2xl border border-white/[0.08] bg-[#14141A] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Drum className="h-4 w-4 text-[#FF5263]" />
                <h3 className="text-xs font-semibold text-white">
                  Mini Pad y Metrónomo
                </h3>
              </div>
              <span className="text-xs font-[var(--font-mono)] tabular-nums text-white font-semibold">
                {metroBpm} BPM
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMetroRunning((r) => !r)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  metroRunning
                    ? 'bg-[#FF3B4E] text-white'
                    : 'bg-[#09090B] border border-white/10 text-white hover:bg-white/10'
                }`}
              >
                {metroRunning ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                <span>{metroRunning ? 'Parar' : 'Pulso'}</span>
              </button>
              <button
                type="button"
                onClick={handleTapTempo}
                className="px-2.5 py-1.5 rounded-lg border border-white/10 bg-[#09090B] hover:bg-white/10 text-xs font-medium text-[#D4D4DC] hover:text-white"
              >
                Tap
              </button>
              <input
                type="range"
                min={60}
                max={180}
                value={metroBpm}
                onChange={(e) => setMetroBpm(Number(e.target.value))}
                aria-label="BPM del metrónomo"
                className="flex-1 accent-[#FF3B4E]"
              />
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {[1, 2, 3, 4].map((b) => (
                <div
                  key={b}
                  className={`h-1.5 rounded-full transition-colors ${
                    metroBeat === b
                      ? b === 1
                        ? 'bg-[#FF3B4E]'
                        : 'bg-white'
                      : 'bg-white/10'
                  }`}
                />
              ))}
            </div>

            <div className="grid grid-cols-4 gap-1.5 pt-1">
              {(
                [
                  { id: 'kick', label: 'Bombo' },
                  { id: 'snare', label: 'Caja' },
                  { id: 'hat', label: 'Hat' },
                  { id: 'clap', label: 'Palma' },
                ] as const
              ).map((pad) => (
                <button
                  key={pad.id}
                  type="button"
                  onClick={() => triggerDrumPad(pad.id)}
                  className="py-2 px-1 rounded-xl border border-white/10 bg-[#09090B] hover:bg-white/10 active:scale-95 text-[11px] font-medium text-white transition-all"
                >
                  {pad.label}
                </button>
              ))}
            </div>
          </div>
        );

      case 'listening_pulse': {
        const minsTotal = Math.round(statsSnapshot.totalListenSeconds / 60);
        const hrs = Math.floor(minsTotal / 60);
        const remMins = minsTotal % 60;
        return (
          <div
            key={widgetId}
            className="rounded-2xl border border-white/[0.08] bg-[#14141A] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#FF5263]" />
                <h3 className="text-xs font-semibold text-white">
                  Resumen de escucha
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setStatsVersion((v) => v + 1)}
                aria-label="Actualizar resumen"
                className="p-1 rounded-md text-[#8E8E9B] hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[#09090B] border border-white/[0.06] p-2">
                <p className="text-sm font-bold text-white tabular-nums">
                  {hrs > 0 ? `${hrs}h ${remMins}m` : `${remMins}m`}
                </p>
                <p className="text-[10px] text-[#8E8E9B]">Escuchado</p>
              </div>
              <div className="rounded-xl bg-[#09090B] border border-white/[0.06] p-2">
                <p className="text-sm font-bold text-white tabular-nums">
                  {statsSnapshot.totalPlays}
                </p>
                <p className="text-[10px] text-[#8E8E9B]">Pistas</p>
              </div>
              <div className="rounded-xl bg-[#09090B] border border-white/[0.06] p-2">
                <p className="text-sm font-bold text-white tabular-nums">
                  {statsSnapshot.studioCreations}
                </p>
                <p className="text-[10px] text-[#8E8E9B]">Estudio</p>
              </div>
            </div>

            {statsSnapshot.topTracks.length > 0 ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] text-[#8E8E9B]">
                    Más escuchadas ({statsSnapshot.topTracks.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => setStatsModalOpen(true)}
                    className="text-[11px] font-medium text-[#FF8A96] hover:text-white transition-colors"
                  >
                    Ver resumen
                  </button>
                </div>
                <div className="space-y-1 max-h-40 overflow-y-auto pr-0.5">
                  {statsSnapshot.topTracks.slice(0, 6).map((t, idx) => (
                    <button
                      key={t.key}
                      type="button"
                      disabled={!t.videoId && t.source !== 'local'}
                      onClick={() => handlePlayStatTrack(t)}
                      className="w-full flex items-center justify-between gap-2 text-xs px-2 py-1 rounded-lg hover:bg-white/[0.06] disabled:hover:bg-transparent disabled:cursor-default text-left transition-colors"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="w-4 text-[10.5px] font-[var(--font-mono)] tabular-nums text-[#737380] shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-white truncate">{t.title}</span>
                      </span>
                      <span className="text-[11px] font-[var(--font-mono)] text-[#8E8E9B] tabular-nums shrink-0">
                        {t.plays}×
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#8E8E9B]">
                Reproduce canciones para construir tu resumen local privado.
              </p>
            )}
          </div>
        );
      }

      case 'quick_eq':
        return (
          <div
            key={widgetId}
            className="rounded-2xl border border-white/[0.08] bg-[#14141A] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#FF5263]" />
                <h3 className="text-xs font-semibold text-white">
                  Ecualizador rápido
                </h3>
              </div>
              <span className="text-[11px] text-[#8E8E9B]">Música local</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {EQ_PRESETS.map((preset) => {
                const isActive = preset.bands.every((v, i) => v === eqBands[i]);
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      onEqBandsChange(preset.bands);
                      onNotify('info', `Ecualizador: ${preset.label}`);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                        : 'bg-[#09090B] border-white/10 text-[#D4D4DC] hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onToggleKaraoke}
              className={`w-full px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${
                karaokeMode
                  ? 'bg-[#FF3B4E]/20 border-[#FF3B4E]/50 text-[#FF8A96]'
                  : 'bg-[#09090B] border-white/10 text-[#D4D4DC] hover:text-white'
              }`}
            >
              {karaokeMode
                ? 'Modo Karaoke (reducción vocal) ACTIVO'
                : 'Activar modo Karaoke (local)'}
            </button>
          </div>
        );

      case 'voice_recorder':
        return (
          <div
            key={widgetId}
            className="rounded-2xl border border-white/[0.08] bg-[#14141A] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mic className="h-4 w-4 text-[#FF5263]" />
                <h3 className="text-xs font-semibold text-white">
                  Grabadora de ideas
                </h3>
              </div>
              {isRecordingVoice && (
                <span className="text-xs font-[var(--font-mono)] tabular-nums text-[#FF5263] font-semibold">
                  {formatMmSs(voiceElapsedSec)}
                </span>
              )}
            </div>

            {!recordedBlob ? (
              <div className="space-y-2">
                <p className="text-xs text-[#8E8E9B]">
                  Captura tarareos o acordes con tu micrófono y guárdalos
                  offline.
                </p>
                {!isRecordingVoice ? (
                  <button
                    type="button"
                    onClick={() => void startVoiceRecording()}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    <span>Grabar nota de voz</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopVoiceRecording}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white text-[#09090B] text-xs font-semibold transition-colors"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>Detener grabación ({formatMmSs(voiceElapsedSec)})</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {recordedUrl && (
                  <audio
                    controls
                    src={recordedUrl}
                    className="w-full h-8"
                  />
                )}
                <input
                  type="text"
                  value={voiceTitle}
                  onChange={(e) => setVoiceTitle(e.target.value)}
                  placeholder="Nombre de la idea…"
                  className="w-full rounded-lg bg-[#09090B] border border-white/10 px-2.5 py-1.5 text-xs text-white"
                />
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={isSavingVoice}
                    onClick={() => void handleSaveRecordedIdea(false)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FF3B4E] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Guardar</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSavingVoice}
                    onClick={() => void handleSaveRecordedIdea(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/10 bg-[#09090B] text-xs text-white hover:bg-white/10"
                  >
                    <Sliders className="h-3.5 w-3.5" />
                    <span>Estudio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
                      setRecordedUrl(null);
                      setRecordedBlob(null);
                    }}
                    aria-label="Descartar grabación"
                    className="p-1.5 rounded-lg border border-white/10 text-[#9898A6] hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        );

      case 'recent_history':
        return (
          <div
            key={widgetId}
            className="rounded-2xl border border-white/[0.08] bg-[#14141A] p-4 space-y-3"
          >
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#FF5263]" />
              <h3 className="text-xs font-semibold text-white">
                Seguir escuchando
              </h3>
            </div>

            {recentHistory.length === 0 ? (
              <p className="text-xs text-[#8E8E9B]">
                Aquí aparecerán tus últimas pistas reproducidas para retomarlas
                en 1 clic.
              </p>
            ) : (
              <div className="space-y-1.5">
                {recentHistory.slice(0, 5).map((tr) => {
                  const active = currentTrack?.id === tr.id;
                  return (
                    <button
                      key={`${tr.id}-${tr.videoId}`}
                      type="button"
                      onClick={() => onPlayTrack(tr, recentHistory)}
                      className={`w-full flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                        active
                          ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/45'
                          : 'bg-[#09090B] border-white/[0.06] hover:border-white/20'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white truncate">
                          {tr.title}
                        </p>
                        <p className="text-[11px] text-[#8E8E9B] truncate">
                          {tr.artist}
                        </p>
                      </div>
                      <Play className="h-3.5 w-3.5 text-[#FF5263] shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );

      case 'pomodoro_focus':
        return (
          <div
            key={widgetId}
            className="rounded-2xl border border-white/[0.08] bg-[#14141A] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Timer className="h-4 w-4 text-[#FF5263]" />
                <h3 className="text-xs font-semibold text-white">
                  Pomodoro · {pomoPhase === 'focus' ? 'Enfoque' : 'Descanso'}
                </h3>
              </div>
              <div className="flex items-center gap-1">
                {[
                  { f: 15, b: 3 },
                  { f: 25, b: 5 },
                  { f: 50, b: 10 },
                ].map((preset) => (
                  <button
                    key={preset.f}
                    type="button"
                    onClick={() => {
                      setPomoRunning(false);
                      setPomoPhase('focus');
                      setPomoFocusMin(preset.f);
                      setPomoBreakMin(preset.b);
                      setPomoRemainingSec(preset.f * 60);
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] border tabular-nums ${
                      pomoFocusMin === preset.f
                        ? 'bg-white/15 border-white/30 text-white'
                        : 'bg-[#09090B] border-white/10 text-[#8E8E9B]'
                    }`}
                  >
                    {preset.f}/{preset.b}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <p className="text-2xl font-bold text-white font-[var(--font-mono)] tabular-nums">
                {formatMmSs(pomoRemainingSec)}
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPomoRunning((r) => !r)}
                  className="px-3 py-1.5 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white"
                >
                  {pomoRunning ? 'Pausar' : 'Iniciar'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPomoRunning(false);
                    setPomoRemainingSec(
                      (pomoPhase === 'focus' ? pomoFocusMin : pomoBreakMin) * 60
                    );
                  }}
                  aria-label="Reiniciar Pomodoro"
                  className="p-1.5 rounded-lg border border-white/10 bg-[#09090B] text-[#B3B3BE] hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-[11px] text-[#9898A6] cursor-pointer">
              <input
                type="checkbox"
                checked={pauseMusicOnPomoEnd}
                onChange={(e) => setPauseMusicOnPomoEnd(e.target.checked)}
                className="accent-[#FF3B4E]"
              />
              <span>Pausar música al terminar enfoque</span>
            </label>
          </div>
        );

      case 'chord_notes':
        return (
          <div
            key={widgetId}
            className="rounded-2xl border border-white/[0.08] bg-[#14141A] p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <NotebookPen className="h-4 w-4 text-[#FF5263]" />
                <h3 className="text-xs font-semibold text-white">
                  Bloc de acordes y metas
                </h3>
              </div>
              {chordNotes.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleUpdateNotes('')}
                  className="text-[11px] text-[#8E8E9B] hover:text-white"
                >
                  Limpiar
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1">
              {QUICK_CHORDS.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() =>
                    handleUpdateNotes(
                      chordNotes ? `${chordNotes} ${ch}`.trimStart() : ch
                    )
                  }
                  className="px-2 py-0.5 rounded-md border border-white/10 bg-[#09090B] hover:border-white/25 text-[11px] font-medium text-[#D4D4DC] hover:text-white"
                >
                  {ch}
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={chordNotes}
              onChange={(e) => handleUpdateNotes(e.target.value)}
              placeholder="Anota progresiones, BPM o metas del día (se guarda solo para ti)…"
              className="w-full rounded-xl bg-[#09090B] border border-white/[0.08] px-3 py-2 text-xs text-white placeholder:text-[#636370] focus:outline-none focus:border-white/25"
            />
          </div>
        );

      case 'offline_storage':
        return (
          <div
            key={widgetId}
            className="rounded-2xl border border-white/[0.08] bg-[#14141A] p-4 space-y-3"
          >
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-[#FF5263]" />
              <h3 className="text-xs font-semibold text-white">
                Espacio offline
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-[#09090B] border border-white/[0.06] p-2.5">
                <p className="text-sm font-bold text-white tabular-nums">
                  {localTracks.length} pistas
                </p>
                <p className="text-[11px] text-[#8E8E9B] tabular-nums">
                  {totalLocalMb} MB guardados
                </p>
              </div>
              <div className="rounded-xl bg-[#09090B] border border-white/[0.06] p-2.5">
                <p className="text-sm font-bold text-white tabular-nums">
                  {localPlaylists.length} listas · {savedLyricsCount} letras
                </p>
                <p className="text-[11px] text-[#8E8E9B] tabular-nums">
                  {browserQuotaInfo
                    ? `${browserQuotaInfo.usedMb.toFixed(0)} / ${Math.round(
                        browserQuotaInfo.quotaMb
                      )} MB navegador`
                    : 'Disponible sin red'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenLocalLibrary}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/10 bg-[#09090B] hover:bg-white/8 text-xs font-medium text-white"
              >
                <Music className="h-3.5 w-3.5" />
                <span>Música local</span>
              </button>
              <button
                type="button"
                onClick={onOpenStudio}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/10 bg-[#09090B] hover:bg-white/8 text-xs font-medium text-white"
              >
                <Sliders className="h-3.5 w-3.5" />
                <span>Estudio</span>
              </button>
            </div>
          </div>
        );

      case 'local_yt_playlist': {
        const tracks = activeLocalYtPlaylist?.tracks || [];
        const queueList = tracks.map(localYouTubeTrackToPlayable);
        const canSaveCurrent =
          Boolean(currentTrack) && currentTrack?.source !== 'local';

        return (
          <div
            key={widgetId}
            className="rounded-2xl border border-white/[0.08] bg-[#14141A] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Link2 className="h-4 w-4 text-[#FF5263] shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-xs font-semibold text-white truncate">
                    Playlist local de YouTube ({tracks.length})
                  </h3>
                  <p className="text-[11px] text-[#8E8E9B] truncate">
                    Guardada en este equipo · Sin iniciar sesión · 0 pts
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowNewYtListForm((v) => !v)}
                  title="Crear otra lista YouTube local"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-white/10 bg-[#09090B] hover:border-white/25 text-[11px] text-[#D4D4DC] hover:text-white"
                >
                  <Plus className="h-3 w-3" />
                  <span>Lista</span>
                </button>
                {activeLocalYtPlaylist && tracks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const json = exportLocalYoutubePlaylistsJson(
                        activeLocalYtPlaylist
                      );
                      const blob = new Blob([json], {
                        type: 'application/json;charset=utf-8',
                      });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${activeLocalYtPlaylist.name
                        .replace(/[^\w\s-]/g, '')
                        .trim() || 'playlist-yt-local'}.json`;
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
                      onNotify('info', 'Respaldo JSON descargado.');
                    }}
                    title="Exportar respaldo JSON"
                    aria-label="Exportar respaldo JSON"
                    className="p-1.5 rounded-lg border border-white/10 bg-[#09090B] hover:border-white/25 text-[#B3B3BE] hover:text-white"
                  >
                    <Download className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => importYtInputRef.current?.click()}
                  title="Importar lista desde JSON"
                  aria-label="Importar lista desde JSON"
                  className="p-1.5 rounded-lg border border-white/10 bg-[#09090B] hover:border-white/25 text-[#B3B3BE] hover:text-white"
                >
                  <Upload className="h-3 w-3" />
                </button>
                <input
                  ref={importYtInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    file
                      .text()
                      .then((text) => {
                        const res = importLocalYoutubePlaylistJson(text);
                        setLocalYtPlaylists(res.lists);
                        const last = res.lists[res.lists.length - 1];
                        if (last) setActiveLocalYtId(last.id);
                        onNotify(
                          'info',
                          `Importada «${res.name}» (${res.importedCount} canciones).`
                        );
                      })
                      .catch((err) => {
                        onNotify(
                          'error',
                          err instanceof Error
                            ? err.message
                            : 'No se pudo importar el archivo JSON.'
                        );
                      });
                  }}
                />
              </div>
            </div>

            {/* List switcher if multiple local YT playlists exist */}
            {localYtPlaylists.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {localYtPlaylists.map((pl) => {
                  const selected = pl.id === activeLocalYtPlaylist?.id;
                  return (
                    <div
                      key={pl.id}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] shrink-0 ${
                        selected
                          ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/45 text-white font-medium'
                          : 'bg-[#09090B] border-white/[0.08] text-[#9898A6] hover:text-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveLocalYtId(pl.id)}
                        className="truncate max-w-[130px]"
                      >
                        {pl.name} ({pl.tracks.length})
                      </button>
                      {localYtPlaylists.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const updated = deleteLocalYoutubePlaylist(pl.id);
                            setLocalYtPlaylists(updated);
                            setActiveLocalYtId(updated[0]?.id || '');
                          }}
                          aria-label={`Eliminar lista ${pl.name}`}
                          className="text-[#8E8E9B] hover:text-red-300 ml-0.5"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Create new local YT playlist inline form */}
            {showNewYtListForm && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newYtListName.trim()) return;
                  const res = createLocalYoutubePlaylist(newYtListName);
                  setLocalYtPlaylists(res.lists);
                  setActiveLocalYtId(res.created.id);
                  setNewYtListName('');
                  setShowNewYtListForm(false);
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={newYtListName}
                  onChange={(e) => setNewYtListName(e.target.value)}
                  placeholder="Nombre de la nueva lista…"
                  maxLength={60}
                  className="flex-1 min-w-0 rounded-lg bg-[#09090B] border border-white/12 px-2.5 py-1.5 text-xs text-white placeholder:text-[#636370] focus:outline-none focus:border-[#FF3B4E]"
                />
                <button
                  type="submit"
                  disabled={!newYtListName.trim()}
                  className="px-3 py-1.5 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] disabled:opacity-50 text-xs font-semibold text-white whitespace-nowrap"
                >
                  Crear
                </button>
              </form>
            )}

            {/* Add by YouTube / YouTube Music URL or ID + Save Current Track */}
            <form onSubmit={handleAddYouTubeLink} className="flex gap-1.5">
              <input
                type="text"
                value={ytLinkInput}
                onChange={(e) => setYtLinkInput(e.target.value)}
                placeholder="Pega enlace de YouTube o ID…"
                className="flex-1 min-w-0 rounded-lg bg-[#09090B] border border-white/[0.09] px-2.5 py-1.5 text-xs text-white placeholder:text-[#636370] focus:outline-none focus:border-white/25"
              />
              <button
                type="submit"
                disabled={isAddingYtLink || !ytLinkInput.trim()}
                className="px-3 py-1.5 rounded-lg bg-white text-[#09090B] hover:bg-[#E4E4EA] disabled:opacity-50 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                {isAddingYtLink ? 'Agregando…' : 'Añadir'}
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handlePlayLocalYtList(false)}
                disabled={tracks.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] disabled:opacity-45 text-xs font-semibold text-white transition-colors"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Reproducir</span>
              </button>
              <button
                type="button"
                onClick={() => handlePlayLocalYtList(true)}
                disabled={tracks.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-[#09090B] hover:bg-white/10 disabled:opacity-45 text-xs font-medium text-white transition-colors"
              >
                <Shuffle className="h-3.5 w-3.5" />
                <span>Aleatorio</span>
              </button>
              {canSaveCurrent && (
                <button
                  type="button"
                  onClick={handleSaveCurrentYouTubeTrack}
                  title="Guardar la canción que suena ahora en esta lista"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/10 bg-[#09090B] hover:border-white/25 text-[11px] font-medium text-[#D4D4DC] hover:text-white transition-colors"
                >
                  <Plus className="h-3 w-3 text-[#FF5263]" />
                  <span>Guardar actual</span>
                </button>
              )}
            </div>

            {tracks.length === 0 ? (
              <p className="text-xs text-[#8E8E9B] leading-relaxed">
                Pega cualquier enlace de YouTube o YouTube Music arriba para armar
                tu playlist guardada en este navegador. Podrás escucharla cuando
                tengas internet sin necesidad de iniciar sesión.
              </p>
            ) : (
              <div className="max-h-48 overflow-y-auto space-y-1 pr-0.5">
                {tracks.map((item) => {
                  const playableItem = localYouTubeTrackToPlayable(item);
                  const active =
                    currentTrack?.videoId === item.videoId &&
                    currentTrack?.source !== 'local';
                  return (
                    <div
                      key={item.videoId}
                      className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 border transition-colors ${
                        active
                          ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/45'
                          : 'bg-[#09090B] border-white/[0.06] hover:border-white/20'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            typeof navigator !== 'undefined' &&
                            !navigator.onLine
                          ) {
                            onNotify(
                              'error',
                              'Necesitas internet para reproducir enlaces de YouTube.'
                            );
                            return;
                          }
                          onPlayTrack(playableItem, queueList);
                        }}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                      >
                        <img
                          src={item.thumbnailUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.visibility =
                              'hidden';
                          }}
                          className="h-8 w-8 rounded object-cover bg-[#181820] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-xs font-medium truncate ${
                              active ? 'text-[#FF5263]' : 'text-white'
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="text-[11px] text-[#8E8E9B] truncate">
                            {item.artist}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!activeLocalYtPlaylist) return;
                          setLocalYtPlaylists(
                            removeTrackFromLocalYoutubePlaylist(
                              activeLocalYtPlaylist.id,
                              item.videoId
                            )
                          );
                        }}
                        aria-label={`Quitar ${item.title}`}
                        className="p-1 rounded text-[#8E8E9B] hover:text-red-300 shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      }

      case 'gemini_assistant':
        return (
          <GeminiAssistantWidget
            key={widgetId}
            playlists={playlists}
            currentTrack={currentTrack}
            isPlaying={isPlaying}
            activeTab={activeTab}
            onExecuteAction={(action) => onExecuteAssistantAction?.(action)}
            onNotify={onNotify}
          />
        );

      default:
        return null;
    }
  };

  return (
    <section className="mb-7 rounded-2xl border border-white/[0.09] bg-[#111115] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <LayoutGrid className="h-4 w-4 text-[#FF5263] shrink-0" />
          <h2 className="text-sm font-semibold text-white">Tus widgets</h2>
          <span className="text-xs text-[#8E8E9B] tabular-nums">
            · {orderedActiveWidgets.length} activos
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenSettingsWidgets}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D4D4DC] hover:text-white px-2.5 py-1.5 rounded-lg border border-white/10 hover:bg-white/[0.06] transition-colors"
        >
          <Settings className="h-3.5 w-3.5" />
          <span>Elegir widgets</span>
        </button>
      </div>

      {orderedActiveWidgets.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/[0.12] bg-[#0D0D12] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[#9898A6]">
            No tienes widgets marcados todavía. Elige los que quieras usar desde
            Ajustes.
          </p>
          <button
            type="button"
            onClick={onOpenSettingsWidgets}
            className="px-3.5 py-1.5 rounded-lg bg-[#FF3B4E] text-white text-xs font-semibold whitespace-nowrap self-start sm:self-auto"
          >
            Seleccionar widgets
          </button>
        </div>
      ) : widgetLayout === 'top' ? (
        <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
          {orderedActiveWidgets.map((w) => (
            <div key={w.id} className="w-[300px] sm:w-[320px] shrink-0 snap-start">
              {renderWidgetCard(w.id)}
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {orderedActiveWidgets.map((w) => renderWidgetCard(w.id))}
        </div>
      )}

      {/* Subtle hidden silver & gold Sonata disc button tucked in the widgets footer */}
      <div className="flex items-center justify-end pt-1">
        <button
          type="button"
          onClick={onOpenSecretDisc}
          title="Disco Sonata"
          aria-label="Abrir edición plateada de Sonata"
          className="p-1 rounded-full opacity-45 hover:opacity-100 focus-visible:opacity-100 hover:scale-110 transition-all"
        >
          <SilverGoldDiscIcon className="h-6 w-6" />
        </button>
      </div>

      {/* Full Listening Summary Modal ("Resumen de escucha") */}
      {statsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 sonata-backdrop-enter"
          onClick={() => setStatsModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Resumen de escucha"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-white/10 bg-[#111115] shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <BarChart3 className="h-4.5 w-4.5 text-[#FF5263]" />
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Tu resumen de escucha
                  </h2>
                  <p className="text-[11.5px] text-[#8E8E9B]">
                    Privado en este dispositivo · Actualizado en tiempo real
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStatsModalOpen(false)}
                aria-label="Cerrar resumen de escucha"
                className="p-1.5 rounded-lg text-[#9898A6] hover:text-white hover:bg-white/8"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* KPI Strip */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-[#09090B] border border-white/[0.06] p-3.5">
                  <p className="text-[11px] text-[#8E8E9B]">Tiempo total</p>
                  <p className="mt-1 text-xl font-bold text-white font-[var(--font-mono)] tabular-nums">
                    {(() => {
                      const m = Math.round(statsSnapshot.totalListenSeconds / 60);
                      const h = Math.floor(m / 60);
                      return h > 0 ? `${h}h ${m % 60}m` : `${m}m`;
                    })()}
                  </p>
                </div>
                <div className="rounded-xl bg-[#09090B] border border-white/[0.06] p-3.5">
                  <p className="text-[11px] text-[#8E8E9B]">Reproducciones</p>
                  <p className="mt-1 text-xl font-bold text-white font-[var(--font-mono)] tabular-nums">
                    {statsSnapshot.totalPlays}
                  </p>
                </div>
                <div className="rounded-xl bg-[#09090B] border border-white/[0.06] p-3.5">
                  <p className="text-[11px] text-[#8E8E9B]">Creaciones Estudio</p>
                  <p className="mt-1 text-xl font-bold text-white font-[var(--font-mono)] tabular-nums">
                    {statsSnapshot.studioCreations}
                  </p>
                </div>
              </div>

              {/* 7-day activity chart */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-white">
                  Actividad de los últimos 7 días
                </h3>
                <div className="rounded-xl bg-[#09090B] border border-white/[0.06] p-4">
                  {(() => {
                    const maxSec = Math.max(
                      60,
                      ...statsSnapshot.dailyActivity.map((d) => d.listenSeconds)
                    );
                    return (
                      <div className="grid grid-cols-7 gap-2 items-end h-28">
                        {statsSnapshot.dailyActivity.map((day) => {
                          const pct = Math.max(
                            day.listenSeconds > 0 ? 8 : 2,
                            Math.round((day.listenSeconds / maxSec) * 100)
                          );
                          const mins = Math.round(day.listenSeconds / 60);
                          return (
                            <div
                              key={day.date}
                              className="flex flex-col items-center gap-1.5 h-full justify-end"
                              title={`${day.label}: ${mins} min · ${day.plays} pistas`}
                            >
                              <span className="text-[10px] font-[var(--font-mono)] tabular-nums text-[#8E8E9B]">
                                {mins > 0 ? `${mins}m` : ''}
                              </span>
                              <div className="w-full max-w-[30px] flex-1 flex items-end">
                                <div
                                  className="w-full rounded-t-md transition-all duration-300"
                                  style={{
                                    height: `${pct}%`,
                                    backgroundColor:
                                      day.listenSeconds > 0
                                        ? 'var(--sonata-accent)'
                                        : 'rgba(255,255,255,0.08)',
                                  }}
                                />
                              </div>
                              <span className="text-[10.5px] text-[#9898A6]">
                                {day.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Top Artists */}
              {statsSnapshot.topArtists.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold text-white">
                    Artistas favoritos
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {statsSnapshot.topArtists.slice(0, 6).map((a, idx) => (
                      <div
                        key={a.artist}
                        className="flex items-center justify-between gap-3 rounded-xl bg-[#09090B] border border-white/[0.06] px-3 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-5 text-xs font-[var(--font-mono)] tabular-nums text-[#737380]">
                            {idx + 1}
                          </span>
                          <span className="text-xs font-medium text-white truncate">
                            {a.artist}
                          </span>
                        </div>
                        <span className="text-[11px] font-[var(--font-mono)] tabular-nums text-[#8E8E9B] shrink-0">
                          {a.plays}× · {Math.round(a.listenSeconds / 60)}m
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Full Top Tracks Ranking */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-white">
                  Canciones más escuchadas ({statsSnapshot.topTracks.length})
                </h3>
                <div className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.07] bg-[#09090B] overflow-hidden">
                  {statsSnapshot.topTracks.slice(0, 12).map((t, idx) => (
                    <button
                      key={t.key}
                      type="button"
                      disabled={!t.videoId && t.source !== 'local'}
                      onClick={() => {
                        handlePlayStatTrack(t);
                        setStatsModalOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-white/[0.04] disabled:cursor-default transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-5 text-xs font-[var(--font-mono)] tabular-nums text-[#737380] shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white truncate">
                            {t.title}
                          </p>
                          <p className="text-[11px] text-[#8E8E9B] truncate">
                            {t.artist}
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-[var(--font-mono)] tabular-nums text-[#9898A6] shrink-0">
                        {t.plays}× · {Math.max(1, Math.round(t.listenSeconds / 60))}m
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
