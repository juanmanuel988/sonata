import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Check,
  Clock,
  EyeOff,
  FileText,
  HardDrive,
  Link2,
  ListMusic,
  Maximize2,
  MicOff,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Sun,
  Tv,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { triggerHaptic } from '../lib/mobileFeatures';
import {
  recordListeningPlay,
  recordListeningSeconds,
} from '../lib/localStore';
import {
  addTrackToLocalYoutubePlaylist,
  loadLocalYoutubePlaylists,
  playableToLocalYouTubeTrack,
} from '../lib/localYoutubePlaylist';
import { updateResumeSessionTime } from '../lib/sessionPersistence';
import { formatSeconds } from '../lib/youtube';
import { LyricsDrawer } from './LyricsDrawer';
import { QueueDrawer } from './QueueDrawer';
import { TvLyricsModal } from './TvLyricsModal';
import { VisualizerModal } from './VisualizerModal';

export interface PlayableTrack {
  id: string;
  videoId: string;
  title: string;
  artist: string;
  thumbnailUrl: string;
  durationSeconds: number;
  durationFormatted: string;
  source?: 'youtube' | 'local';
  localUrl?: string;
}

export type RepeatMode = 'off' | 'all' | 'one';

interface YouTubePlayerBarProps {
  currentTrack: PlayableTrack | null;
  isPlaying: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  hasPrevious: boolean;
  hasNext: boolean;
  queue?: PlayableTrack[];
  currentQueueIndex?: number;
  onSelectQueueTrack?: (track: PlayableTrack, index: number) => void;
  onMoveQueueTrack?: (fromIndex: number, toIndex: number) => void;
  onRemoveQueueTrack?: (index: number) => void;
  onClearUpcomingQueue?: () => void;
  onShuffleUpcomingQueue?: () => void;
  onRestoreOriginalQueue?: () => void;
  onPlayStateChange: (playing: boolean) => void;
  onPrevious: () => void;
  onNext: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onTrackEnded: () => void;
  onPlaybackError?: (message: string, videoId?: string) => void;
  sleepMode?: 'off' | 'timer' | 'end_of_track';
  sleepRemainingSec?: number;
  onSleepTimerChange?: (
    mode: 'off' | 'timer' | 'end_of_track',
    remainingSec: number
  ) => void;
  onSleepRemainingTick?: (updater: (prev: number) => number) => void;
  eqBands?: [number, number, number, number, number];
  onEqBandsChange?: (
    updater:
      | [number, number, number, number, number]
      | ((
          prev: [number, number, number, number, number]
        ) => [number, number, number, number, number])
  ) => void;
  karaokeMode?: boolean;
  onKaraokeModeChange?: (updater: boolean | ((prev: boolean) => boolean)) => void;
  crossfadeSec?: number;
  onCrossfadeSecChange?: (sec: number) => void;
  beatReactiveAura?: boolean;
  hasMobileBottomNav?: boolean;
  wakeLockEnabled?: boolean;
  onToggleWakeLock?: () => void;
  onNotify?: (type: 'info' | 'error', text: string) => void;
}

interface YTPlayerInstance {
  loadVideoById: (
    videoId: string | { videoId: string; startSeconds?: number }
  ) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState?: () => number;
  getVideoData?: () => { video_id?: string };
  setVolume: (volume: number) => void;
  setPlaybackRate?: (rate: number) => void;
  mute: () => void;
  unMute: () => void;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          height?: string | number;
          width?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number }) => void;
            onError?: (event: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const existing = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevCallback) prevCallback();
      resolve();
    };
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

export const YouTubePlayerBar: React.FC<YouTubePlayerBarProps> = ({
  currentTrack,
  isPlaying,
  shuffle,
  repeatMode,
  hasPrevious,
  hasNext,
  queue = [],
  currentQueueIndex = -1,
  onSelectQueueTrack,
  onMoveQueueTrack,
  onRemoveQueueTrack,
  onClearUpcomingQueue,
  onShuffleUpcomingQueue,
  onRestoreOriginalQueue,
  onPlayStateChange,
  onPrevious,
  onNext,
  onToggleShuffle,
  onCycleRepeat,
  onTrackEnded,
  onPlaybackError,
  sleepMode: sleepModeProp,
  sleepRemainingSec: sleepRemainingSecProp,
  onSleepTimerChange,
  onSleepRemainingTick,
  eqBands: eqBandsProp,
  onEqBandsChange,
  karaokeMode: karaokeModeProp,
  onKaraokeModeChange,
  crossfadeSec: crossfadeSecProp,
  onCrossfadeSecChange,
  beatReactiveAura = false,
  hasMobileBottomNav = false,
  wakeLockEnabled = false,
  onToggleWakeLock,
  onNotify,
}) => {
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const playerReadyRef = useRef(false);
  const loadedVideoIdRef = useRef<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const isTransitioningYtRef = useRef(false);
  const shouldAutoPlayYtRef = useRef(false);
  const expectedYtVideoIdRef = useRef<string | null>(null);
  const ytTransitionStartedAtRef = useRef(0);
  const ytTransitionTimerRef = useRef<number | null>(null);
  const ytRetryTimerRef = useRef<number | null>(null);
  const ytWatchdogTimerRef = useRef<number | null>(null);
  const backgroundInterruptedRef = useRef(false);
  const lastHiddenAtRef = useRef(0);
  const isSwitchingLocalRef = useRef(false);
  const localLoadTokenRef = useRef(0);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(85);
  const [isMuted, setIsMuted] = useState(false);
  const [videoViewMode, setVideoViewMode] = useState<
    'hidden' | 'mini' | 'expanded'
  >('mini');
  const [isSeeking, setIsSeeking] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [savedLocalYtNotice, setSavedLocalYtNotice] = useState<string | null>(
    null
  );
  const [queueOpen, setQueueOpen] = useState(false);
  const [visualizerOpen, setVisualizerOpen] = useState(false);
  const [tvLyricsOpen, setTvLyricsOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [pipOpen, setPipOpen] = useState(false);
  const pipWindowRef = useRef<Window | null>(null);
  const pipRefs = useRef<{
    title?: HTMLElement;
    artist?: HTMLElement;
    toggleBtn?: HTMLButtonElement;
    prevBtn?: HTMLButtonElement;
    nextBtn?: HTMLButtonElement;
  }>({});
  const barTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const sheetTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const coverTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const loopRef = useRef<{ a: number | null; b: number | null }>({
    a: null,
    b: null,
  });
  loopRef.current = { a: loopA, b: loopB };
  const playbackRateRef = useRef<number>(1);
  playbackRateRef.current = playbackRate;
  const lastSavedTimeRef = useRef<number>(0);

  // Sleep Timer state (controlled via App when synced with widgets, with local fallback)
  const [toolsPopoverOpen, setToolsPopoverOpen] = useState(false);
  const [internalSleepMode, setInternalSleepMode] = useState<
    'off' | 'timer' | 'end_of_track'
  >('off');
  const [internalSleepRemainingSec, setInternalSleepRemainingSec] = useState(0);
  const sleepMode = sleepModeProp ?? internalSleepMode;
  const sleepRemainingSec = sleepRemainingSecProp ?? internalSleepRemainingSec;

  const setSleepMode = useCallback(
    (nextMode: 'off' | 'timer' | 'end_of_track') => {
      if (onSleepTimerChange) {
        onSleepTimerChange(
          nextMode,
          nextMode === 'off' ? 0 : sleepRemainingSec
        );
      } else {
        setInternalSleepMode(nextMode);
      }
    },
    [onSleepTimerChange, sleepRemainingSec]
  );

  const setSleepRemainingSec = useCallback(
    (arg: number | ((prev: number) => number)) => {
      if (typeof arg === 'function') {
        if (onSleepRemainingTick) {
          onSleepRemainingTick(arg);
        } else {
          setInternalSleepRemainingSec(arg);
        }
      } else if (onSleepTimerChange) {
        onSleepTimerChange(arg > 0 ? 'timer' : sleepMode, arg);
      } else {
        setInternalSleepRemainingSec(arg);
      }
    },
    [onSleepRemainingTick, onSleepTimerChange, sleepMode]
  );

  // Live Local Audio FX (5-band EQ, Karaoke vocal cut, Crossfade)
  const [internalEqBands, setInternalEqBands] = useState<
    [number, number, number, number, number]
  >([0, 0, 0, 0, 0]);
  const [internalKaraokeMode, setInternalKaraokeMode] = useState(false);
  const [internalCrossfadeSec, setInternalCrossfadeSec] = useState(0);

  const eqBands = eqBandsProp ?? internalEqBands;
  const setEqBands = onEqBandsChange ?? setInternalEqBands;
  const karaokeMode = karaokeModeProp ?? internalKaraokeMode;
  const setKaraokeMode = onKaraokeModeChange ?? setInternalKaraokeMode;
  const crossfadeSec = crossfadeSecProp ?? internalCrossfadeSec;
  const setCrossfadeSec = onCrossfadeSecChange ?? setInternalCrossfadeSec;

  // Web Audio graph refs for local HTMLAudioElement
  const localAudioCtxRef = useRef<AudioContext | null>(null);
  const mediaSourceCreatedRef = useRef(false);
  const eqFilterNodesRef = useRef<BiquadFilterNode[]>([]);
  const dryBranchGainRef = useRef<GainNode | null>(null);
  const karaokeBranchGainRef = useRef<GainNode | null>(null);
  const fxGainNodeRef = useRef<GainNode | null>(null);
  const analyserNodeRef = useRef<AnalyserNode | null>(null);
  const crossfadeOutTriggeredRef = useRef<string | null>(null);
  const lastRecordedTrackIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (videoViewMode !== 'expanded' || lyricsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setVideoViewMode('mini');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [videoViewMode, lyricsOpen]);

  const callbacksRef = useRef({
    onPlayStateChange,
    onTrackEnded,
    onPlaybackError,
    onPrevious,
    onNext,
    repeatMode,
    hasPrevious,
    hasNext,
    sleepMode,
    setSleepMode,
    currentTrack,
    isPlaying,
    volume,
    isMuted,
  });
  callbacksRef.current = {
    onPlayStateChange,
    onTrackEnded,
    onPlaybackError,
    onPrevious,
    onNext,
    repeatMode,
    hasPrevious,
    hasNext,
    sleepMode,
    setSleepMode,
    currentTrack,
    isPlaying,
    volume,
    isMuted,
  };

  const clearYtTransition = useCallback(() => {
    isTransitioningYtRef.current = false;
    shouldAutoPlayYtRef.current = false;
    expectedYtVideoIdRef.current = null;
    ytTransitionStartedAtRef.current = 0;
    if (ytTransitionTimerRef.current !== null) {
      window.clearTimeout(ytTransitionTimerRef.current);
      ytTransitionTimerRef.current = null;
    }
    if (ytRetryTimerRef.current !== null) {
      window.clearTimeout(ytRetryTimerRef.current);
      ytRetryTimerRef.current = null;
    }
    if (ytWatchdogTimerRef.current !== null) {
      window.clearInterval(ytWatchdogTimerRef.current);
      ytWatchdogTimerRef.current = null;
    }
  }, []);

  const scheduleYtPlayRetry = useCallback((delayMs = 120) => {
    if (ytRetryTimerRef.current !== null) return;
    ytRetryTimerRef.current = window.setTimeout(() => {
      ytRetryTimerRef.current = null;
      if (
        shouldAutoPlayYtRef.current &&
        playerRef.current &&
        playerReadyRef.current
      ) {
        try {
          playerRef.current.playVideo();
        } catch {
          // ignore transient iframe errors
        }
      }
    }, delayMs);
  }, []);

  const beginYtTransition = useCallback(
    (autoPlay: boolean, targetVideoId: string) => {
      clearYtTransition();
      isTransitioningYtRef.current = true;
      shouldAutoPlayYtRef.current = autoPlay;
      expectedYtVideoIdRef.current = targetVideoId;
      ytTransitionStartedAtRef.current = Date.now();

      ytTransitionTimerRef.current = window.setTimeout(() => {
        isTransitioningYtRef.current = false;
        ytTransitionTimerRef.current = null;
        if (ytWatchdogTimerRef.current !== null) {
          window.clearInterval(ytWatchdogTimerRef.current);
          ytWatchdogTimerRef.current = null;
        }
      }, 4500);

      if (autoPlay) {
        ytWatchdogTimerRef.current = window.setInterval(() => {
          if (
            !shouldAutoPlayYtRef.current ||
            !playerRef.current ||
            !playerReadyRef.current
          ) {
            if (ytWatchdogTimerRef.current !== null) {
              window.clearInterval(ytWatchdogTimerRef.current);
              ytWatchdogTimerRef.current = null;
            }
            return;
          }
          try {
            const state = playerRef.current.getPlayerState?.();
            const currentId = playerRef.current.getVideoData?.()?.video_id;
            const targetId = expectedYtVideoIdRef.current;

            if (
              state === 1 &&
              (!currentId || !targetId || currentId === targetId)
            ) {
              clearYtTransition();
              callbacksRef.current.onPlayStateChange(true);
              return;
            }

            // Force play when YouTube stays unstarted (-1), paused (2), or cued (5)
            // (common when navigating back to a previously played video).
            if (state === -1 || state === 2 || state === 5) {
              playerRef.current.playVideo();
            }
          } catch {
            // ignore transient iframe errors
          }
        }, 280);
      }
    },
    [clearYtTransition]
  );

  const isLocalTrack = currentTrack?.source === 'local';
  const hasActiveLocalFx =
    eqBands.some((v) => v !== 0) ||
    karaokeMode ||
    crossfadeSec > 0.2 ||
    beatReactiveAura ||
    visualizerOpen;

  // Ensure Web Audio DSP graph is attached once to <audio> for live EQ, Karaoke & Spectrum
  const ensureLocalFxGraph = useCallback(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;

    if (!localAudioCtxRef.current || localAudioCtxRef.current.state === 'closed') {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const ctx = new AudioCtx();
        ctx.onstatechange = () => {
          if (
            ctx.state === 'suspended' &&
            callbacksRef.current.isPlaying &&
            callbacksRef.current.currentTrack?.source === 'local'
          ) {
            ctx.resume().catch(() => {});
          }
        };
        localAudioCtxRef.current = ctx;

        if (!mediaSourceCreatedRef.current) {
          const source = ctx.createMediaElementSource(audioEl);
          mediaSourceCreatedRef.current = true;

          // 5-band EQ chain
          const freqs = [60, 230, 910, 3600, 10000];
          const nodes: BiquadFilterNode[] = freqs.map((f, i) => {
            const node = ctx.createBiquadFilter();
            node.type =
              i === 0 ? 'lowshelf' : i === freqs.length - 1 ? 'highshelf' : 'peaking';
            node.frequency.value = f;
            node.Q.value = 1.05;
            node.gain.value = eqBands[i] || 0;
            return node;
          });
          eqFilterNodesRef.current = nodes;

          source.connect(nodes[0]);
          for (let i = 0; i < nodes.length - 1; i++) {
            nodes[i].connect(nodes[i + 1]);
          }
          const eqOut = nodes[nodes.length - 1];

          // Dry branch + Karaoke (vocal center-cut + bass keep) parallel stage
          const dryGain = ctx.createGain();
          dryGain.gain.value = karaokeMode ? 0 : 1;
          dryBranchGainRef.current = dryGain;
          eqOut.connect(dryGain);

          const karaokeGain = ctx.createGain();
          karaokeGain.gain.value = karaokeMode ? 1 : 0;
          karaokeBranchGainRef.current = karaokeGain;

          // Keep sub-bass (<175 Hz) intact during vocal cut
          const bassKeep = ctx.createBiquadFilter();
          bassKeep.type = 'lowpass';
          bassKeep.frequency.value = 175;
          const bassBoost = ctx.createGain();
          bassBoost.gain.value = 0.85;
          eqOut.connect(bassKeep);
          bassKeep.connect(bassBoost);
          bassBoost.connect(karaokeGain);

          // Difference L - R cancels centered lead vocals
          const splitter = ctx.createChannelSplitter(2);
          const merger = ctx.createChannelMerger(2);
          const invR = ctx.createGain();
          invR.gain.value = -1;
          const invL = ctx.createGain();
          invL.gain.value = -1;
          const diffScale = ctx.createGain();
          diffScale.gain.value = 0.9;

          eqOut.connect(splitter);
          splitter.connect(merger, 0, 0);
          splitter.connect(invR, 1);
          invR.connect(merger, 0, 0);

          splitter.connect(merger, 1, 1);
          splitter.connect(invL, 0);
          invL.connect(merger, 0, 1);

          merger.connect(diffScale);
          diffScale.connect(karaokeGain);

          // Crossfade gain + Analyser -> Destination
          const fxGain = ctx.createGain();
          fxGain.gain.value = 1;
          fxGainNodeRef.current = fxGain;

          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.78;
          analyserNodeRef.current = analyser;

          dryGain.connect(fxGain);
          karaokeGain.connect(fxGain);
          fxGain.connect(analyser);
          analyser.connect(ctx.destination);
        }
      } catch {
        // Fallback smoothly to native <audio> playback if browser blocks MediaElementSource
      }
    }

    if (localAudioCtxRef.current?.state === 'suspended') {
      localAudioCtxRef.current.resume().catch(() => {});
    }
  }, [eqBands, karaokeMode]);

  // Sync live EQ & Karaoke switch without interrupting playback
  useEffect(() => {
    const ctx = localAudioCtxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;
    eqFilterNodesRef.current.forEach((node, idx) => {
      node.gain.setTargetAtTime(eqBands[idx] || 0, now, 0.025);
    });
    if (dryBranchGainRef.current && karaokeBranchGainRef.current) {
      dryBranchGainRef.current.gain.setTargetAtTime(karaokeMode ? 0 : 1, now, 0.03);
      karaokeBranchGainRef.current.gain.setTargetAtTime(karaokeMode ? 1 : 0, now, 0.03);
    }
  }, [eqBands, karaokeMode]);

  // Attach Web Audio DSP graph on demand if FX/Visualizer/BeatAura is enabled during local playback
  useEffect(() => {
    if (isLocalTrack && hasActiveLocalFx) {
      ensureLocalFxGraph();
    }
  }, [isLocalTrack, hasActiveLocalFx, ensureLocalFxGraph]);

  // Background & screen-lock resilience: keep local AudioContext awake and auto-resume YouTube on return
  useEffect(() => {
    const onVisibilityOrFocus = () => {
      const hidden = document.visibilityState === 'hidden';
      const activeTrack = callbacksRef.current.currentTrack;
      const isLocal = activeTrack?.source === 'local';

      if (hidden) {
        if (callbacksRef.current.isPlaying && activeTrack && !isLocal) {
          lastHiddenAtRef.current = Date.now();
          backgroundInterruptedRef.current = true;
        }
        if (isLocal && callbacksRef.current.isPlaying) {
          if (
            localAudioCtxRef.current &&
            localAudioCtxRef.current.state === 'suspended'
          ) {
            localAudioCtxRef.current.resume().catch(() => {});
          }
        }
        return;
      }

      if (isLocal && callbacksRef.current.isPlaying) {
        if (
          localAudioCtxRef.current &&
          localAudioCtxRef.current.state === 'suspended'
        ) {
          localAudioCtxRef.current.resume().catch(() => {});
        }
        if (audioRef.current?.paused && !isSwitchingLocalRef.current) {
          audioRef.current.play().catch(() => {});
        }
      } else if (
        !isLocal &&
        activeTrack &&
        backgroundInterruptedRef.current &&
        playerRef.current &&
        playerReadyRef.current
      ) {
        backgroundInterruptedRef.current = false;
        try {
          playerRef.current.playVideo();
          callbacksRef.current.onPlayStateChange(true);
        } catch {
          // ignore transient iframe errors
        }
      }
    };

    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
    };
  }, []);

  // Cleanup Web Audio on unmount
  useEffect(() => {
    return () => {
      localAudioCtxRef.current?.close().catch(() => {});
    };
  }, []);

  // Optional beat-reactive ambient aura pulse (bass energy for local tracks, gentle pulse for YT)
  useEffect(() => {
    const root = document.documentElement;
    if (!beatReactiveAura || !isPlaying || !currentTrack) {
      root.style.setProperty('--sonata-beat-energy', '0');
      return;
    }

    let rafId = 0;
    let smoothed = 0;
    const freqData = new Uint8Array(64);
    const startTs = performance.now();

    const tick = (now: number) => {
      let target = 0;
      const analyser = analyserNodeRef.current;
      if (isLocalTrack && analyser) {
        analyser.getByteFrequencyData(freqData);
        let sum = 0;
        const bins = 10;
        for (let i = 0; i < bins; i++) {
          sum += freqData[i];
        }
        target = Math.min(1, Math.max(0, (sum / (bins * 255) - 0.12) * 1.45));
      } else {
        // Soft rhythmic ambient breathing fallback for cross-origin YouTube streams
        const t = (now - startTs) / 1000;
        target =
          0.28 +
          0.24 * Math.abs(Math.sin(t * Math.PI * 1.75)) +
          0.14 * Math.sin(t * Math.PI * 0.6);
      }
      smoothed = smoothed + (target - smoothed) * 0.22;
      root.style.setProperty('--sonata-beat-energy', smoothed.toFixed(3));
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      root.style.setProperty('--sonata-beat-energy', '0');
    };
  }, [beatReactiveAura, isPlaying, currentTrack, isLocalTrack]);

  // Track private local listening stats (0 quota) & save resume position
  useEffect(() => {
    if (!currentTrack || !isPlaying) return;
    if (lastRecordedTrackIdRef.current !== currentTrack.id) {
      lastRecordedTrackIdRef.current = currentTrack.id;
      recordListeningPlay(currentTrack);
    }
    const timer = window.setInterval(() => {
      recordListeningSeconds(currentTrack, 5);
      if (currentTrack.source !== 'local') {
        const t = mediaStateRef.current.currentTime;
        if (Math.abs(t - lastSavedTimeRef.current) >= 3) {
          lastSavedTimeRef.current = t;
          updateResumeSessionTime(t);
        }
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [currentTrack, isPlaying]);

  // Reset A–B loop when switching tracks
  useEffect(() => {
    setLoopA(null);
    setLoopB(null);
  }, [currentTrack?.id, currentTrack?.videoId]);

  // Sync playback speed to both YouTube IFrame and HTML5 local audio
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
    if (playerRef.current && playerReadyRef.current) {
      try {
        playerRef.current.setPlaybackRate?.(playbackRate);
      } catch {
        // ignore
      }
    }
  }, [playbackRate, currentTrack?.id, currentTrack?.videoId]);

  // Sleep timer countdown + gentle 5-second fade-out before pausing
  useEffect(() => {
    if (sleepMode !== 'timer' || sleepRemainingSec <= 0) return;
    const timer = window.setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev <= 1) {
          // Time's up: pause playback and restore user volume
          if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.volume = isMuted ? 0 : volume / 100;
          }
          if (playerRef.current && playerReadyRef.current) {
            try {
              playerRef.current.pauseVideo();
              playerRef.current.setVolume(volume);
            } catch {
              // ignore
            }
          }
          callbacksRef.current.onPlayStateChange(false);
          setSleepMode('off');
          return 0;
        }
        const next = prev - 1;
        if (next <= 5) {
          const fadeFrac = next / 5;
          if (audioRef.current && !isMuted) {
            audioRef.current.volume = (volume / 100) * fadeFrac;
          }
          if (playerRef.current && playerReadyRef.current && !isMuted) {
            try {
              playerRef.current.setVolume(Math.round(volume * fadeFrac));
            } catch {
              // ignore
            }
          }
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [sleepMode, sleepRemainingSec, volume, isMuted]);

  useEffect(() => {
    if (!currentTrack || isLocalTrack || playerRef.current) return;
    let cancelled = false;

    loadYouTubeIframeApi().then(() => {
      if (cancelled || !playerContainerRef.current || !window.YT?.Player) return;

      const mountEl = document.createElement('div');
      playerContainerRef.current.innerHTML = '';
      playerContainerRef.current.appendChild(mountEl);

      playerRef.current = new window.YT.Player(mountEl, {
        width: '100%',
        height: '100%',
        videoId: currentTrack.videoId,
        playerVars: {
          autoplay: 1,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          enablejsapi: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (event) => {
            playerReadyRef.current = true;
            const iframeEl = playerContainerRef.current?.querySelector('iframe');
            if (iframeEl) {
              iframeEl.setAttribute(
                'allow',
                'autoplay; encrypted-media; picture-in-picture; fullscreen'
              );
            }
            const latestTrack = callbacksRef.current.currentTrack;
            const latestId =
              latestTrack && latestTrack.source !== 'local'
                ? latestTrack.videoId
                : currentTrack.videoId;
            loadedVideoIdRef.current = latestId;
            event.target.setVolume(callbacksRef.current.volume);
            if (callbacksRef.current.isMuted) event.target.mute();
            else event.target.unMute();
            if (latestTrack && latestTrack.source !== 'local') {
              beginYtTransition(true, latestId);
              if (latestId !== currentTrack.videoId) {
                event.target.loadVideoById({
                  videoId: latestId,
                  startSeconds: 0,
                });
              } else {
                event.target.playVideo();
              }
            }
          },
          onStateChange: (event) => {
            const state = event.data;
            const reportedVideoId =
              playerRef.current?.getVideoData?.()?.video_id || '';
            const expectedVideoId = expectedYtVideoIdRef.current;
            const isStaleOutgoingEvent =
              isTransitioningYtRef.current &&
              Boolean(expectedVideoId) &&
              Boolean(reportedVideoId) &&
              reportedVideoId !== expectedVideoId;

            if (state === 1) {
              // PLAYING: ignore stale PLAYING events from the outgoing track so we don't drop our guard early.
              if (isStaleOutgoingEvent) return;
              backgroundInterruptedRef.current = false;
              clearYtTransition();
              callbacksRef.current.onPlayStateChange(true);
              const d = playerRef.current?.getDuration() || 0;
              if (d > 0) setDuration(d);
            } else if (state === 5 || state === -1) {
              // CUED / UNSTARTED during track switch: force play if playback is expected
              if (
                shouldAutoPlayYtRef.current &&
                (isTransitioningYtRef.current || callbacksRef.current.isPlaying)
              ) {
                scheduleYtPlayRetry(120);
              }
            } else if (state === 2) {
              // PAUSED: YouTube IFrame fires transient PAUSED while swapping videos (especially back to previous videos).
              // Keep React in playing state and retry playVideo() while inside the transition window.
              if (isTransitioningYtRef.current && shouldAutoPlayYtRef.current) {
                scheduleYtPlayRetry(120);
                return;
              }
              const hiddenPause =
                document.hidden ||
                Date.now() - lastHiddenAtRef.current < 1600;
              if (hiddenPause && callbacksRef.current.isPlaying) {
                backgroundInterruptedRef.current = true;
                // Gentle background nudge for browsers/PWAs that allow background iframe playback
                window.setTimeout(() => {
                  if (backgroundInterruptedRef.current && playerRef.current && playerReadyRef.current) {
                    try {
                      playerRef.current.playVideo();
                    } catch {
                      // ignore
                    }
                  }
                }, 180);
              } else {
                backgroundInterruptedRef.current = false;
              }
              clearYtTransition();
              callbacksRef.current.onPlayStateChange(false);
            } else if (state === 0) {
              // ENDED: ignore stale ENDED event from outgoing video while transitioning
              if (
                isStaleOutgoingEvent ||
                (isTransitioningYtRef.current &&
                  Date.now() - ytTransitionStartedAtRef.current < 800)
              ) {
                return;
              }
              clearYtTransition();
              if (callbacksRef.current.sleepMode === 'end_of_track') {
                callbacksRef.current.setSleepMode('off');
                callbacksRef.current.onPlayStateChange(false);
                return;
              }
              if (callbacksRef.current.repeatMode === 'one') {
                setCurrentTime(0);
                const replayId =
                  callbacksRef.current.currentTrack?.videoId ||
                  loadedVideoIdRef.current ||
                  '';
                beginYtTransition(true, replayId);
                playerRef.current?.seekTo(0, true);
                playerRef.current?.playVideo();
              } else {
                callbacksRef.current.onTrackEnded();
              }
            }
          },
          onError: (event) => {
            clearYtTransition();
            const code = event.data;
            let msg = 'No se pudo reproducir este video.';
            if (code === 101 || code === 150) {
              msg =
                'El propietario de este video restringió su reproducción fuera de YouTube.';
            } else if (code === 100) {
              msg = 'Este video no está disponible o fue eliminado.';
            }
            if (callbacksRef.current.onPlaybackError) {
              const failingId =
                code === 100 || code === 101 || code === 150
                  ? callbacksRef.current.currentTrack?.videoId
                  : undefined;
              callbacksRef.current.onPlaybackError(msg, failingId);
            }
          },
        },
      });
    });

    return () => {
      cancelled = true;
    };
  }, [
    currentTrack?.videoId,
    isLocalTrack,
    beginYtTransition,
    clearYtTransition,
    scheduleYtPlayRetry,
  ]);

  useEffect(() => {
    return () => {
      clearYtTransition();
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
        playerReadyRef.current = false;
      }
    };
  }, [clearYtTransition]);

  useEffect(() => {
    if (!currentTrack) return;
    setCurrentTime(0);
    setDuration(currentTrack.durationSeconds || 0);

    if (currentTrack.source === 'local' && currentTrack.localUrl) {
      clearYtTransition();
      if (playerRef.current && playerReadyRef.current) {
        try {
          playerRef.current.pauseVideo();
        } catch {
          // ignore
        }
      }
      crossfadeOutTriggeredRef.current = null;
      if (audioRef.current) {
        if (hasActiveLocalFx || localAudioCtxRef.current) {
          ensureLocalFxGraph();
        }
        if (fxGainNodeRef.current && localAudioCtxRef.current) {
          const ctx = localAudioCtxRef.current;
          if (crossfadeSec > 0.2) {
            fxGainNodeRef.current.gain.setValueAtTime(0.05, ctx.currentTime);
            fxGainNodeRef.current.gain.linearRampToValueAtTime(
              1,
              ctx.currentTime + Math.min(2.5, crossfadeSec)
            );
          } else {
            fxGainNodeRef.current.gain.setValueAtTime(1, ctx.currentTime);
          }
        }
        const token = ++localLoadTokenRef.current;
        isSwitchingLocalRef.current = true;
        if (audioRef.current.src !== currentTrack.localUrl) {
          audioRef.current.src = currentTrack.localUrl;
        } else {
          audioRef.current.currentTime = 0;
        }
        audioRef.current.volume = isMuted ? 0 : volume / 100;
        audioRef.current
          .play()
          .then(() => {
            if (token !== localLoadTokenRef.current) return;
            isSwitchingLocalRef.current = false;
            callbacksRef.current.onPlayStateChange(true);
          })
          .catch((err: unknown) => {
            if (token !== localLoadTokenRef.current) return;
            const errName =
              err && typeof err === 'object' && 'name' in err
                ? String((err as { name?: string }).name)
                : '';
            if (errName === 'AbortError') return;
            isSwitchingLocalRef.current = false;
            callbacksRef.current.onPlayStateChange(false);
          });
      }
      return;
    }

    isSwitchingLocalRef.current = false;
    localLoadTokenRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }

    if (playerRef.current && playerReadyRef.current) {
      if (loadedVideoIdRef.current !== currentTrack.videoId) {
        loadedVideoIdRef.current = currentTrack.videoId;
        beginYtTransition(true, currentTrack.videoId);
        playerRef.current.loadVideoById({
          videoId: currentTrack.videoId,
          startSeconds: 0,
        });
        scheduleYtPlayRetry(150);
      } else {
        beginYtTransition(true, currentTrack.videoId);
        playerRef.current.seekTo(0, true);
        playerRef.current.playVideo();
      }
    }
  }, [currentTrack, beginYtTransition, clearYtTransition, scheduleYtPlayRetry]);

  useEffect(() => {
    if (!currentTrack) return;
    if (isLocalTrack) {
      if (!audioRef.current) return;
      if (isPlaying && audioRef.current.paused && !isSwitchingLocalRef.current) {
        audioRef.current.play().catch(() => {});
      } else if (!isPlaying && !audioRef.current.paused) {
        isSwitchingLocalRef.current = false;
        audioRef.current.pause();
      }
      return;
    }

    if (!playerRef.current || !playerReadyRef.current) return;
    if (isPlaying) {
      // Avoid redundant playVideo() right after loadVideoById already requested playback
      if (!isTransitioningYtRef.current) {
        playerRef.current.playVideo();
      }
    } else {
      clearYtTransition();
      playerRef.current.pauseVideo();
    }
  }, [isPlaying, isLocalTrack, currentTrack, clearYtTransition]);

  useEffect(() => {
    if (!isPlaying || isSeeking || !currentTrack || isLocalTrack) return;
    const timer = window.setInterval(() => {
      if (!playerRef.current || !playerReadyRef.current) return;
      try {
        const t = playerRef.current.getCurrentTime();
        const d = playerRef.current.getDuration();
        if (Number.isFinite(t)) {
          setCurrentTime(t);
          // Enforce A-B loop cleanly when both points are set
          const { a, b } = loopRef.current;
          if (a !== null && b !== null && b > a + 0.5 && t >= b) {
            playerRef.current.seekTo(a, true);
            setCurrentTime(a);
          }
        }
        if (Number.isFinite(d) && d > 0) setDuration(d);
      } catch {
        // ignore transient iframe errors
      }
    }, 350);
    return () => window.clearInterval(timer);
  }, [isPlaying, isSeeking, currentTrack, isLocalTrack]);

  const handleVolumeChange = (nextVol: number) => {
    setVolume(nextVol);
    if (audioRef.current) {
      audioRef.current.volume = nextVol / 100;
      audioRef.current.muted = nextVol === 0;
    }
    if (playerRef.current && playerReadyRef.current) {
      playerRef.current.setVolume(nextVol);
      if (nextVol > 0 && isMuted) {
        playerRef.current.unMute();
        setIsMuted(false);
      }
    } else if (nextVol > 0 && isMuted) {
      setIsMuted(false);
    }
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    if (audioRef.current) {
      audioRef.current.muted = next;
    }
    if (playerRef.current && playerReadyRef.current) {
      if (next) playerRef.current.mute();
      else playerRef.current.unMute();
    }
  };

  const handleSeekCommit = (seconds: number) => {
    setIsSeeking(false);
    setCurrentTime(seconds);
    if (isLocalTrack && audioRef.current) {
      audioRef.current.currentTime = seconds;
      return;
    }
    if (playerRef.current && playerReadyRef.current) {
      playerRef.current.seekTo(seconds, true);
    }
  };

  const mediaStateRef = useRef({
    currentTime: 0,
    effectiveDuration: 1,
    isLocalTrack: false,
    handleSeekCommit,
  });
  mediaStateRef.current = {
    currentTime,
    effectiveDuration: duration || currentTrack?.durationSeconds || 1,
    isLocalTrack: Boolean(isLocalTrack),
    handleSeekCommit,
  };

  // Handle global keyboard shortcut commands dispatched from App.tsx
  useEffect(() => {
    const onPlayerCmd = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          type:
            | 'toggleMute'
            | 'seekBy'
            | 'seekTo'
            | 'toggleLyrics'
            | 'toggleQueue'
            | 'togglePlay';
          delta?: number;
          seconds?: number;
        }>
      ).detail;
      if (!detail || !callbacksRef.current.currentTrack) return;

      if (detail.type === 'toggleMute') {
        setIsMuted((prev) => {
          const next = !prev;
          if (audioRef.current) audioRef.current.muted = next;
          if (playerRef.current && playerReadyRef.current) {
            if (next) playerRef.current.mute();
            else playerRef.current.unMute();
          }
          return next;
        });
      } else if (detail.type === 'seekBy') {
        const delta = detail.delta ?? 0;
        const nextTime = Math.min(
          mediaStateRef.current.effectiveDuration,
          Math.max(0, mediaStateRef.current.currentTime + delta)
        );
        mediaStateRef.current.handleSeekCommit(nextTime);
      } else if (detail.type === 'seekTo' && typeof detail.seconds === 'number') {
        const targetSec = Math.max(0, detail.seconds);
        window.setTimeout(() => {
          mediaStateRef.current.handleSeekCommit(targetSec);
        }, 550);
      } else if (detail.type === 'toggleLyrics') {
        setLyricsOpen((open) => !open);
      } else if (detail.type === 'toggleQueue') {
        setQueueOpen((open) => !open);
      } else if (detail.type === 'togglePlay') {
        clearYtTransition();
        isSwitchingLocalRef.current = false;
        callbacksRef.current.onPlayStateChange(!callbacksRef.current.isPlaying);
      }
    };

    window.addEventListener('sonata-player-cmd', onPlayerCmd);
    return () => window.removeEventListener('sonata-player-cmd', onPlayerCmd);
  }, [clearYtTransition]);

  // Register Media Session metadata & OS/hardware/lock-screen controls
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }
    const ms = navigator.mediaSession;

    if (!currentTrack) {
      ms.metadata = null;
      ms.playbackState = 'none';
      const actions: MediaSessionAction[] = [
        'play',
        'pause',
        'previoustrack',
        'nexttrack',
        'seekto',
        'seekbackward',
        'seekforward',
        'stop',
      ];
      for (const action of actions) {
        try {
          ms.setActionHandler(action, null);
        } catch {
          // ignore unsupported action
        }
      }
      return;
    }

    const origin =
      typeof window !== 'undefined' ? window.location.origin : '';
    const artwork: MediaImage[] =
      !isLocalTrack &&
      currentTrack.thumbnailUrl &&
      /^https?:\/\//i.test(currentTrack.thumbnailUrl)
        ? [{ src: currentTrack.thumbnailUrl }]
        : [
            {
              src: `${origin}/pwa-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: `${origin}/pwa-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
            },
          ];

    try {
      ms.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: isLocalTrack
          ? 'Sonata · Música local'
          : 'Sonata · YouTube Music',
        artwork,
      });
    } catch {
      // ignore if MediaMetadata constructor throws on constrained browser
    }

    const safeSetHandler = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // ignore unsupported action on this browser
      }
    };

    safeSetHandler('play', () => {
      backgroundInterruptedRef.current = false;
      if (mediaStateRef.current.isLocalTrack) {
        if (
          localAudioCtxRef.current &&
          localAudioCtxRef.current.state === 'suspended'
        ) {
          localAudioCtxRef.current.resume().catch(() => {});
        }
        audioRef.current?.play().catch(() => {});
      } else if (playerRef.current && playerReadyRef.current) {
        playerRef.current.playVideo();
      }
      callbacksRef.current.onPlayStateChange(true);
    });

    safeSetHandler('pause', () => {
      backgroundInterruptedRef.current = false;
      clearYtTransition();
      isSwitchingLocalRef.current = false;
      if (mediaStateRef.current.isLocalTrack) {
        audioRef.current?.pause();
      } else if (playerRef.current && playerReadyRef.current) {
        playerRef.current.pauseVideo();
      }
      callbacksRef.current.onPlayStateChange(false);
    });

    safeSetHandler(
      'previoustrack',
      hasPrevious ? () => callbacksRef.current.onPrevious() : null
    );

    safeSetHandler(
      'nexttrack',
      hasNext ? () => callbacksRef.current.onNext() : null
    );

    safeSetHandler('seekto', (details) => {
      if (typeof details.seekTime !== 'number') return;
      const clamped = Math.min(
        mediaStateRef.current.effectiveDuration,
        Math.max(0, details.seekTime)
      );
      mediaStateRef.current.handleSeekCommit(clamped);
    });

    safeSetHandler('seekbackward', (details) => {
      const offset = details.seekOffset ?? 10;
      const nextTime = Math.max(0, mediaStateRef.current.currentTime - offset);
      mediaStateRef.current.handleSeekCommit(nextTime);
    });

    safeSetHandler('seekforward', (details) => {
      const offset = details.seekOffset ?? 10;
      const nextTime = Math.min(
        mediaStateRef.current.effectiveDuration,
        mediaStateRef.current.currentTime + offset
      );
      mediaStateRef.current.handleSeekCommit(nextTime);
    });

    safeSetHandler('stop', () => {
      backgroundInterruptedRef.current = false;
      clearYtTransition();
      isSwitchingLocalRef.current = false;
      mediaStateRef.current.handleSeekCommit(0);
      if (mediaStateRef.current.isLocalTrack) {
        audioRef.current?.pause();
      } else if (playerRef.current && playerReadyRef.current) {
        playerRef.current.pauseVideo();
      }
      callbacksRef.current.onPlayStateChange(false);
    });
  }, [currentTrack, isLocalTrack, hasPrevious, hasNext, isPlaying]);

  // Keep Media Session playbackState & lock-screen progress scrubber synced
  useEffect(() => {
    if (
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator) ||
      !currentTrack
    ) {
      return;
    }
    const ms = navigator.mediaSession;
    ms.playbackState =
      isPlaying || isTransitioningYtRef.current ? 'playing' : 'paused';

    const d = duration || currentTrack.durationSeconds || 0;
    if (d > 0 && typeof ms.setPositionState === 'function') {
      try {
        ms.setPositionState({
          duration: d,
          playbackRate: 1,
          position: Math.min(d, Math.max(0, currentTime)),
        });
      } catch {
        // ignore transient position/duration mismatch
      }
    }
  }, [currentTrack, isPlaying, duration, Math.floor(currentTime)]);

  // Keep Document Picture-in-Picture floating mini-controller synchronized
  useEffect(() => {
    const refs = pipRefs.current;
    if (!pipOpen || !pipWindowRef.current || pipWindowRef.current.closed) return;
    if (refs.title) refs.title.textContent = currentTrack?.title || 'Sonata';
    if (refs.artist) refs.artist.textContent = currentTrack?.artist || '';
    if (refs.toggleBtn) refs.toggleBtn.textContent = isPlaying ? '❚❚' : '▶';
    if (refs.prevBtn) refs.prevBtn.disabled = !hasPrevious;
    if (refs.nextBtn) refs.nextBtn.disabled = !hasNext;
  }, [pipOpen, currentTrack?.title, currentTrack?.artist, isPlaying, hasPrevious, hasNext]);

  // Close PiP window cleanly on unmount
  useEffect(() => {
    return () => {
      try {
        if (pipWindowRef.current && !pipWindowRef.current.closed) {
          pipWindowRef.current.close();
        }
      } catch {
        // ignore
      }
      pipWindowRef.current = null;
    };
  }, []);

  const handleToggleFloatingMiniPlayer = useCallback(async () => {
    triggerHaptic(10);
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      try {
        pipWindowRef.current.close();
      } catch {
        // ignore
      }
      pipWindowRef.current = null;
      setPipOpen(false);
      return;
    }

    const docPip = (
      window as unknown as {
        documentPictureInPicture?: {
          requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
        };
      }
    ).documentPictureInPicture;

    if (!docPip) {
      onNotify?.(
        'info',
        'En teléfono usa los controles de la pantalla de bloqueo o notificaciones. La ventana flotante está disponible en Chrome/Edge de escritorio.'
      );
      return;
    }

    try {
      const pipWin = await docPip.requestWindow({ width: 320, height: 118 });
      pipWindowRef.current = pipWin;
      const doc = pipWin.document;
      doc.body.style.margin = '0';
      doc.body.style.background = '#0F0F14';
      doc.body.style.color = '#F4F4F6';
      doc.body.style.fontFamily = 'system-ui, -apple-system, sans-serif';
      doc.body.style.display = 'flex';
      doc.body.style.flexDirection = 'column';
      doc.body.style.justifyContent = 'center';
      doc.body.style.padding = '12px 14px';
      doc.body.style.gap = '10px';
      doc.body.style.height = '100vh';
      doc.body.style.boxSizing = 'border-box';
      doc.body.innerHTML = '';

      const meta = doc.createElement('div');
      meta.style.minWidth = '0';

      const titleEl = doc.createElement('div');
      titleEl.textContent = callbacksRef.current.currentTrack?.title || 'Sonata';
      titleEl.style.fontSize = '13px';
      titleEl.style.fontWeight = '700';
      titleEl.style.whiteSpace = 'nowrap';
      titleEl.style.overflow = 'hidden';
      titleEl.style.textOverflow = 'ellipsis';

      const artistEl = doc.createElement('div');
      artistEl.textContent = callbacksRef.current.currentTrack?.artist || '';
      artistEl.style.fontSize = '11px';
      artistEl.style.color = '#9E9EAB';
      artistEl.style.whiteSpace = 'nowrap';
      artistEl.style.overflow = 'hidden';
      artistEl.style.textOverflow = 'ellipsis';

      meta.appendChild(titleEl);
      meta.appendChild(artistEl);

      const controls = doc.createElement('div');
      controls.style.display = 'flex';
      controls.style.alignItems = 'center';
      controls.style.justifyContent = 'center';
      controls.style.gap = '14px';

      const mkBtn = (label: string, size: number, accent = false) => {
        const b = doc.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.style.width = `${size}px`;
        b.style.height = `${size}px`;
        b.style.borderRadius = '9999px';
        b.style.border = 'none';
        b.style.cursor = 'pointer';
        b.style.fontSize = accent ? '14px' : '13px';
        b.style.fontWeight = '700';
        b.style.background = accent ? '#FF3B4E' : 'rgba(255,255,255,0.12)';
        b.style.color = '#FFFFFF';
        b.style.display = 'flex';
        b.style.alignItems = 'center';
        b.style.justifyContent = 'center';
        return b;
      };

      const prevBtn = mkBtn('⏮', 32);
      prevBtn.disabled = !callbacksRef.current.hasPrevious;
      prevBtn.onclick = () => callbacksRef.current.onPrevious();

      const toggleBtn = mkBtn(callbacksRef.current.isPlaying ? '❚❚' : '▶', 40, true);
      toggleBtn.onclick = () => {
        clearYtTransition();
        isSwitchingLocalRef.current = false;
        callbacksRef.current.onPlayStateChange(!callbacksRef.current.isPlaying);
      };

      const nextBtn = mkBtn('⏭', 32);
      nextBtn.disabled = !callbacksRef.current.hasNext;
      nextBtn.onclick = () => callbacksRef.current.onNext();

      controls.appendChild(prevBtn);
      controls.appendChild(toggleBtn);
      controls.appendChild(nextBtn);

      doc.body.appendChild(meta);
      doc.body.appendChild(controls);

      pipRefs.current = {
        title: titleEl,
        artist: artistEl,
        toggleBtn,
        prevBtn,
        nextBtn,
      };

      pipWin.addEventListener('pagehide', () => {
        pipWindowRef.current = null;
        pipRefs.current = {};
        setPipOpen(false);
      });
      setPipOpen(true);
    } catch {
      onNotify?.('error', 'No se pudo abrir la ventana flotante.');
    }
  }, [clearYtTransition, onNotify]);

  if (!currentTrack) return null;

  const effectiveDuration = duration || currentTrack.durationSeconds || 1;
  const progressPct = Math.min(
    100,
    Math.max(0, (currentTime / effectiveDuration) * 100)
  );

  return (
    <>
      <audio
        ref={audioRef}
        preload="auto"
        onPlay={() => {
          if (isLocalTrack) {
            isSwitchingLocalRef.current = false;
            callbacksRef.current.onPlayStateChange(true);
          }
        }}
        onPause={() => {
          if (
            isLocalTrack &&
            !isSwitchingLocalRef.current &&
            audioRef.current &&
            !audioRef.current.ended
          ) {
            callbacksRef.current.onPlayStateChange(false);
          }
        }}
        onTimeUpdate={() => {
          if (!isSeeking && isLocalTrack && audioRef.current) {
            if (
              callbacksRef.current.isPlaying &&
              localAudioCtxRef.current &&
              localAudioCtxRef.current.state === 'suspended'
            ) {
              localAudioCtxRef.current.resume().catch(() => {});
            }
            const ct = audioRef.current.currentTime || 0;
            const d = audioRef.current.duration || 0;
            setCurrentTime(ct);

            // Enforce A-B loop on local audio
            const { a, b } = loopRef.current;
            if (a !== null && b !== null && b > a + 0.5 && ct >= b) {
              audioRef.current.currentTime = a;
              setCurrentTime(a);
              return;
            }

            // Smooth Crossfade transition to next local track near end
            if (
              crossfadeSec > 0.2 &&
              d > crossfadeSec + 2 &&
              d - ct <= crossfadeSec &&
              repeatMode !== 'one' &&
              sleepMode !== 'end_of_track' &&
              hasNext &&
              currentTrack &&
              crossfadeOutTriggeredRef.current !== currentTrack.id
            ) {
              crossfadeOutTriggeredRef.current = currentTrack.id;
              if (fxGainNodeRef.current && localAudioCtxRef.current) {
                const ctx = localAudioCtxRef.current;
                fxGainNodeRef.current.gain.setValueAtTime(1, ctx.currentTime);
                fxGainNodeRef.current.gain.linearRampToValueAtTime(
                  0.04,
                  ctx.currentTime + Math.min(2, crossfadeSec)
                );
              }
              window.setTimeout(() => {
                if (crossfadeOutTriggeredRef.current === currentTrack.id) {
                  callbacksRef.current.onTrackEnded();
                }
              }, Math.min(2000, Math.round(crossfadeSec * 650)));
            }
          }
        }}
        onLoadedMetadata={() => {
          if (
            isLocalTrack &&
            audioRef.current &&
            Number.isFinite(audioRef.current.duration)
          ) {
            setDuration(audioRef.current.duration);
          }
        }}
        onEnded={() => {
          if (!isLocalTrack) return;
          if (callbacksRef.current.sleepMode === 'end_of_track') {
            setSleepMode('off');
            callbacksRef.current.onPlayStateChange(false);
            return;
          }
          if (callbacksRef.current.repeatMode === 'one' && audioRef.current) {
            setCurrentTime(0);
            audioRef.current.currentTime = 0;
            audioRef.current.play().catch(() => {});
          } else {
            callbacksRef.current.onTrackEnded();
          }
        }}
        onError={() => {
          if (isLocalTrack && callbacksRef.current.onPlaybackError) {
            callbacksRef.current.onPlaybackError(
              'No se pudo reproducir este archivo de audio local.'
            );
          }
        }}
      />

      {/* Theater Mode Backdrop when Video is Expanded */}
      {!isLocalTrack && videoViewMode === 'expanded' && (
        <div
          className="fixed inset-x-0 top-0 bottom-[76px] z-[41] bg-black/80 backdrop-blur-md transition-opacity"
          onClick={() => setVideoViewMode('mini')}
          aria-hidden="true"
        />
      )}

      {/* Persistent YouTube IFrame Stage (Hidden / Mini Corner / Expanded Theater) */}
      <div
        className={`fixed overflow-hidden bg-black transition-all duration-200 ${
          isLocalTrack || videoViewMode === 'hidden'
            ? 'pointer-events-none opacity-0 w-[1px] h-[1px] bottom-2 right-2 z-0 border-0'
            : videoViewMode === 'expanded'
            ? 'left-1/2 top-[calc(50%-38px)] -translate-x-1/2 -translate-y-1/2 w-[min(92vw,960px,calc((100vh-140px)*16/9))] aspect-video z-[42] rounded-2xl border border-white/15 shadow-[0_24px_80px_rgba(0,0,0,0.9)]'
            : hasMobileBottomNav
            ? 'bottom-[calc(136px+env(safe-area-inset-bottom))] lg:bottom-20 right-4 sm:right-6 w-52 sm:w-72 aspect-video z-20 rounded-2xl border border-white/14 shadow-2xl group'
            : 'bottom-20 right-4 sm:right-6 w-64 sm:w-72 aspect-video z-20 rounded-2xl border border-white/14 shadow-2xl group'
        }`}
      >
        <div ref={playerContainerRef} className="w-full h-full" />

        {!isLocalTrack && videoViewMode !== 'hidden' && (
          <div
            className={`absolute top-2.5 right-2.5 flex items-center gap-1.5 transition-opacity ${
              videoViewMode === 'expanded'
                ? 'opacity-100'
                : 'opacity-90 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100'
            }`}
          >
            <button
              type="button"
              onClick={() =>
                setVideoViewMode((m) =>
                  m === 'expanded' ? 'mini' : 'expanded'
                )
              }
              title={
                videoViewMode === 'expanded'
                  ? 'Reducir a esquina'
                  : 'Agrandar video'
              }
              aria-label={
                videoViewMode === 'expanded'
                  ? 'Reducir video a esquina'
                  : 'Agrandar video'
              }
              className="rounded-lg bg-black/75 hover:bg-black text-white p-1.5 border border-white/15 backdrop-blur-sm transition-colors"
            >
              {videoViewMode === 'expanded' ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setVideoViewMode('hidden')}
              title="Ocultar video (seguir escuchando audio)"
              aria-label="Ocultar video"
              className="rounded-lg bg-black/75 hover:bg-black text-white p-1.5 border border-white/15 backdrop-blur-sm transition-colors"
            >
              <EyeOff className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Audiophile Bottom Console Dock */}
      <footer
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) barTouchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const start = barTouchStartRef.current;
          barTouchStartRef.current = null;
          const t = e.changedTouches[0];
          if (!start || !t) return;
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            if (dx < 0 && hasNext) {
              triggerHaptic(10);
              onNext();
            } else if (dx > 0 && hasPrevious) {
              triggerHaptic(10);
              onPrevious();
            }
          }
        }}
        className={`fixed inset-x-0 z-30 h-[70px] sm:h-[76px] bg-[#101014]/95 backdrop-blur-xl border-t border-white/[0.09] px-3 sm:px-5 lg:px-7 flex items-center justify-between gap-2.5 sm:gap-4 shadow-[0_-10px_32px_rgba(0,0,0,0.6)] ${
          hasMobileBottomNav
            ? 'bottom-[calc(58px+env(safe-area-inset-bottom))] lg:bottom-0'
            : 'bottom-0 sonata-safe-bottom'
        }`}
      >
        {/* Mobile Edge Scrubber */}
        <input
          type="range"
          min={0}
          max={effectiveDuration}
          step={1}
          value={Math.min(currentTime, effectiveDuration)}
          aria-label="Progreso de reproducción móvil"
          onMouseDown={() => setIsSeeking(true)}
          onTouchStart={() => setIsSeeking(true)}
          onChange={(e) => setCurrentTime(Number(e.target.value))}
          onMouseUp={(e) =>
            handleSeekCommit(Number((e.target as HTMLInputElement).value))
          }
          onTouchEnd={(e) =>
            handleSeekCommit(Number((e.target as HTMLInputElement).value))
          }
          className="md:hidden studio-range absolute top-0 left-0 right-0 w-full cursor-pointer"
          style={{
            background: `linear-gradient(to right, #FF3B4E ${progressPct}%, rgba(255,255,255,0.14) ${progressPct}%)`,
            height: '3px',
          }}
        />

        {/* Track Identity (tap on mobile to open expanded Now Playing sheet) */}
        <button
          type="button"
          onClick={() => {
            if (typeof window !== 'undefined' && window.innerWidth < 768) {
              setMobileSheetOpen(true);
            }
          }}
          className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 md:flex-none md:w-1/4 md:max-w-[260px] text-left md:cursor-default"
        >
          {isLocalTrack ? (
            <div className="h-11 w-11 rounded-lg bg-[#1A1A22] border border-white/10 flex items-center justify-center shrink-0">
              <HardDrive className="h-4.5 w-4.5 text-[#FF5263]" />
            </div>
          ) : (
            <div className="relative h-11 w-11 rounded-lg overflow-hidden bg-[#1A1A22] border border-white/10 shrink-0">
              <img
                src={
                  currentTrack.thumbnailUrl ||
                  '/src/assets/images/empty_playlist_vinyl_1795127664091.jpg'
                }
                alt={currentTrack.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          )}
          <div className="min-w-0">
            <p
              className="text-xs sm:text-sm font-semibold text-white truncate"
              title={currentTrack.title}
            >
              {currentTrack.title}
            </p>
            <p
              className="text-[11px] sm:text-xs text-[#9494A3] truncate mt-0.5"
              title={currentTrack.artist}
            >
              {currentTrack.artist}
              {isLocalTrack && (
                <>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span>Offline</span>
                </>
              )}
              {playbackRate !== 1 && (
                <>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#FF8A96] font-[var(--font-mono)] tabular-nums">
                    {playbackRate}×
                  </span>
                </>
              )}
              {loopA !== null && loopB !== null && (
                <>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#FF8A96]">Bucle A–B</span>
                </>
              )}
            </p>
          </div>
        </button>

        {/* Center Transport Controls & Desktop Scrubber */}
        <div className="flex items-center md:flex-1 md:max-w-xl md:flex-col md:gap-1.5 shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-4">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Modo aleatorio"
              title={shuffle ? 'Aleatorio activado' : 'Activar aleatorio'}
              className={`hidden md:inline-flex p-1.5 rounded-lg transition-colors ${
                shuffle
                  ? 'text-[#FF3B4E] bg-[#FF3B4E]/12'
                  : 'text-[#8C8C99] hover:text-white'
              }`}
            >
              <Shuffle className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onPrevious}
              disabled={!hasPrevious}
              aria-label="Canción anterior"
              className="p-1.5 rounded-lg text-[#D8D8E0] hover:text-white disabled:opacity-30 transition-colors"
            >
              <SkipBack className="h-4 w-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(12);
                clearYtTransition();
                isSwitchingLocalRef.current = false;
                onPlayStateChange(!isPlaying);
              }}
              aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
              className="sonata-play-btn h-9 w-9 sm:h-10 sm:w-10 rounded-full bg-white text-[#09090B] hover:scale-105 active:scale-95 flex items-center justify-center transition-transform shrink-0 shadow-md"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              disabled={!hasNext}
              aria-label="Siguiente canción"
              className="p-1.5 rounded-lg text-[#D8D8E0] hover:text-white disabled:opacity-30 transition-colors"
            >
              <SkipForward className="h-4 w-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label="Modo repetir"
              title={
                repeatMode === 'off'
                  ? 'Repetir desactivado'
                  : repeatMode === 'all'
                  ? 'Repetir lista'
                  : 'Repetir canción'
              }
              className={`hidden md:inline-flex p-1.5 rounded-lg transition-colors ${
                repeatMode !== 'off'
                  ? 'text-[#FF3B4E] bg-[#FF3B4E]/12'
                  : 'text-[#8C8C99] hover:text-white'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="h-4 w-4" />
              ) : (
                <Repeat className="h-4 w-4" />
              )}
            </button>
          </div>

          <div className="hidden md:flex w-full items-center gap-3">
            <span className="text-[11px] font-[var(--font-mono)] text-[#8C8C99] tabular-nums w-11 text-right shrink-0">
              {formatSeconds(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={effectiveDuration}
              step={1}
              value={Math.min(currentTime, effectiveDuration)}
              aria-label="Progreso de reproducción"
              onMouseDown={() => setIsSeeking(true)}
              onTouchStart={() => setIsSeeking(true)}
              onChange={(e) => setCurrentTime(Number(e.target.value))}
              onMouseUp={(e) =>
                handleSeekCommit(Number((e.target as HTMLInputElement).value))
              }
              onTouchEnd={(e) =>
                handleSeekCommit(Number((e.target as HTMLInputElement).value))
              }
              className="studio-range flex-1"
              style={{
                background: `linear-gradient(to right, #FF3B4E ${progressPct}%, rgba(255,255,255,0.14) ${progressPct}%)`,
                height: '4px',
                borderRadius: '9999px',
              }}
            />
            <span className="text-[11px] font-[var(--font-mono)] text-[#8C8C99] tabular-nums w-11 shrink-0">
              {formatSeconds(effectiveDuration)}
            </span>
          </div>
        </div>

        {/* Streamlined Right Tools: Letra, Cola, Visualizador, Audio+Timer, Video, Volumen */}
        <div className="relative flex items-center justify-end gap-1 sm:gap-1.5 shrink-0">
          {/* Lyrics Button */}
          <button
            type="button"
            onClick={() => {
              setToolsPopoverOpen(false);
              setLyricsOpen((prev) => !prev);
            }}
            title={lyricsOpen ? 'Cerrar letra' : 'Ver letra de la canción'}
            aria-label={
              lyricsOpen ? 'Cerrar letra' : 'Ver letra de la canción'
            }
            aria-pressed={lyricsOpen}
            className={`inline-flex items-center gap-1.5 rounded-lg p-2 sm:px-2.5 sm:py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              lyricsOpen
                ? 'text-[#FF5263] bg-[#FF3B4E]/15 border border-[#FF3B4E]/30'
                : 'text-[#C8C8D2] hover:text-white hover:bg-white/8 border border-transparent'
            }`}
          >
            <FileText className="h-4 w-4 shrink-0" />
            <span className="hidden 2xl:inline">Letra</span>
          </button>

          {/* Queue Button */}
          <button
            type="button"
            onClick={() => {
              setToolsPopoverOpen(false);
              setQueueOpen((prev) => !prev);
            }}
            title={`Cola de reproducción (${queue.length})`}
            aria-label="Abrir cola de reproducción"
            className={`inline-flex items-center gap-1 rounded-lg p-2 sm:px-2.5 sm:py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              queueOpen
                ? 'text-[#FF5263] bg-[#FF3B4E]/15 border border-[#FF3B4E]/30'
                : 'text-[#C8C8D2] hover:text-white hover:bg-white/8 border border-transparent'
            }`}
          >
            <ListMusic className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline tabular-nums text-[11px]">
              {queue.length}
            </span>
          </button>

          {/* Visualizer / Karaoke Fullscreen Button (Desktop shortcut; also inside Tools on mobile) */}
          <button
            type="button"
            onClick={() => {
              setToolsPopoverOpen(false);
              setVisualizerOpen(true);
            }}
            title="Pantalla visualizador y Karaoke"
            aria-label="Abrir visualizador y karaoke"
            className="hidden sm:inline-flex items-center gap-1 rounded-lg p-2 text-xs font-medium text-[#C8C8D2] hover:text-white hover:bg-white/8 whitespace-nowrap shrink-0 transition-colors"
          >
            <Activity className="h-4 w-4 shrink-0" />
          </button>

          {/* Floating Mini-Player (Document Picture-in-Picture) Button */}
          <button
            type="button"
            onClick={handleToggleFloatingMiniPlayer}
            title={
              pipOpen
                ? 'Cerrar mini controlador flotante'
                : 'Abrir mini controlador flotante (fuera de la pestaña)'
            }
            aria-label="Mini controlador flotante"
            className={`inline-flex items-center gap-1 rounded-lg p-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              pipOpen
                ? 'text-[#FF5263] bg-[#FF3B4E]/15 border border-[#FF3B4E]/30'
                : 'text-[#C8C8D2] hover:text-white hover:bg-white/8 border border-transparent'
            }`}
          >
            <PictureInPicture2 className="h-4 w-4 shrink-0" />
          </button>

          {/* Unified Audio FX + Sleep Timer + Mobile Extras Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setToolsPopoverOpen((p) => !p)}
              title="EQ, Karaoke, Temporizador y opciones"
              aria-label="Herramientas de audio y temporizador"
              className={`inline-flex items-center gap-1 rounded-lg p-2 sm:px-2.5 sm:py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                toolsPopoverOpen ||
                sleepMode !== 'off' ||
                karaokeMode ||
                crossfadeSec > 0 ||
                eqBands.some((b) => b !== 0)
                  ? 'text-[#FF5263] bg-[#FF3B4E]/15 border border-[#FF3B4E]/30'
                  : 'text-[#C8C8D2] hover:text-white hover:bg-white/8 border border-transparent'
              }`}
            >
              <Sliders className="h-4 w-4 shrink-0" />
              {sleepMode === 'timer' && (
                <span className="hidden sm:inline font-[var(--font-mono)] tabular-nums text-[11px]">
                  {formatSeconds(sleepRemainingSec)}
                </span>
              )}
              {sleepMode === 'end_of_track' && (
                <span className="hidden sm:inline text-[11px]">Fin</span>
              )}
            </button>

            {toolsPopoverOpen && (
              <div className="absolute bottom-12 right-0 w-76 sm:w-84 max-w-[calc(100vw-24px)] max-h-[70dvh] overflow-y-auto rounded-2xl border border-white/12 bg-[#14141A] p-4 shadow-2xl space-y-4 z-50">
                {/* Mobile quick playback / visualizer row */}
                <div className="flex sm:hidden items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                  <button
                    type="button"
                    onClick={onToggleShuffle}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs ${
                      shuffle
                        ? 'bg-[#FF3B4E]/20 border-[#FF3B4E]/50 text-[#FF8A96]'
                        : 'bg-[#09090B] border-white/10 text-[#D4D4DC]'
                    }`}
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    <span>Aleatorio</span>
                  </button>
                  <button
                    type="button"
                    onClick={onCycleRepeat}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs ${
                      repeatMode !== 'off'
                        ? 'bg-[#FF3B4E]/20 border-[#FF3B4E]/50 text-[#FF8A96]'
                        : 'bg-[#09090B] border-white/10 text-[#D4D4DC]'
                    }`}
                  >
                    {repeatMode === 'one' ? (
                      <Repeat1 className="h-3.5 w-3.5" />
                    ) : (
                      <Repeat className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {repeatMode === 'off'
                        ? 'Repetir'
                        : repeatMode === 'all'
                        ? 'Lista'
                        : '1 pista'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setToolsPopoverOpen(false);
                      setVisualizerOpen(true);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/10 bg-[#09090B] text-xs text-[#D4D4DC]"
                  >
                    <Activity className="h-3.5 w-3.5" />
                    <span>Karaoke</span>
                  </button>
                </div>

                {/* Section 1: Sleep Timer */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Clock className="h-3.5 w-3.5 text-[#FF5263]" />
                      <span>Temporizador de apagado</span>
                    </p>
                    {sleepMode !== 'off' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSleepMode('off');
                          setSleepRemainingSec(0);
                        }}
                        className="text-[11px] text-[#FF8A96] hover:underline"
                      >
                        Desactivar
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 text-xs">
                    {[15, 30, 45, 60].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => {
                          setSleepMode('timer');
                          setSleepRemainingSec(mins * 60);
                        }}
                        className="px-2 py-1.5 rounded-lg bg-[#09090B] hover:bg-[#FF3B4E] border border-white/10 text-white text-center transition-colors tabular-nums"
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSleepMode('end_of_track');
                      setSleepRemainingSec(0);
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${
                      sleepMode === 'end_of_track'
                        ? 'bg-[#FF3B4E]/20 border-[#FF3B4E]/50 text-[#FF8A96]'
                        : 'bg-[#09090B] border-white/10 text-[#D4D4DC] hover:text-white'
                    }`}
                  >
                    Al terminar esta canción
                  </button>
                </div>

                {/* Section 1b: Playback Speed & A-B Loop */}
                <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-white">
                      Velocidad de reproducción
                    </p>
                    <span className="text-[11px] font-[var(--font-mono)] tabular-nums text-[#FF8A96]">
                      {playbackRate}×
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setPlaybackRate(rate)}
                        className={`py-1.5 rounded-lg border text-[11px] font-[var(--font-mono)] tabular-nums transition-colors ${
                          playbackRate === rate
                            ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white font-semibold'
                            : 'bg-[#09090B] border-white/10 text-[#D4D4DC] hover:text-white'
                        }`}
                      >
                        {rate}×
                      </button>
                    ))}
                  </div>

                  <div className="pt-1 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-white">
                        Bucle A–B
                      </p>
                      {(loopA !== null || loopB !== null) && (
                        <button
                          type="button"
                          onClick={() => {
                            setLoopA(null);
                            setLoopB(null);
                          }}
                          className="text-[11px] text-[#FF8A96] hover:underline"
                        >
                          Limpiar
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setLoopA(currentTime);
                          if (loopB !== null && loopB <= currentTime + 0.5) {
                            setLoopB(null);
                          }
                        }}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium tabular-nums transition-colors ${
                          loopA !== null
                            ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/45 text-[#FF8A96]'
                            : 'bg-[#09090B] border-white/10 text-[#D4D4DC] hover:text-white'
                        }`}
                      >
                        {loopA !== null
                          ? `Inicio A · ${formatSeconds(loopA)}`
                          : 'Marcar inicio A'}
                      </button>
                      <button
                        type="button"
                        disabled={loopA === null || currentTime <= loopA + 0.5}
                        onClick={() => setLoopB(currentTime)}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium tabular-nums transition-colors disabled:opacity-40 ${
                          loopB !== null
                            ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/45 text-[#FF8A96]'
                            : 'bg-[#09090B] border-white/10 text-[#D4D4DC] hover:text-white'
                        }`}
                      >
                        {loopB !== null
                          ? `Fin B · ${formatSeconds(loopB)}`
                          : 'Marcar fin B'}
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setToolsPopoverOpen(false);
                      setTvLyricsOpen(true);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-white/10 bg-[#09090B] hover:bg-white/[0.06] text-xs font-medium text-white transition-colors"
                  >
                    <Tv className="h-3.5 w-3.5 text-[#FF5263]" />
                    <span>Modo TV con letra sincronizada</span>
                  </button>
                </div>

                {/* Section 2: 5-Band EQ + Karaoke + Crossfade */}
                <div className="pt-3 border-t border-white/[0.08] space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-white">
                      Audio en vivo (Música local)
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setEqBands([0, 0, 0, 0, 0]);
                        setKaraokeMode(false);
                        setCrossfadeSec(0);
                      }}
                      className="text-[11px] text-[#9898A6] hover:text-white"
                    >
                      Reiniciar
                    </button>
                  </div>

                  {!isLocalTrack && (
                    <p className="text-[11px] text-[#8E8E9B] leading-relaxed">
                      El EQ, Reducción Vocal y Crossfade aplican automáticamente al
                      reproducir pistas de <strong>Música local</strong>.
                    </p>
                  )}

                  {/* EQ Quick Presets */}
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { label: 'Plano', bands: [0, 0, 0, 0, 0] },
                        { label: 'Bass Boost', bands: [8, 4, 0, 1, 2] },
                        { label: 'Voz clara', bands: [-2, 1, 5, 4, 2] },
                        { label: 'Noche', bands: [3, 1, -2, -2, -4] },
                      ] as {
                        label: string;
                        bands: [number, number, number, number, number];
                      }[]
                    ).map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          ensureLocalFxGraph();
                          setEqBands(p.bands);
                        }}
                        className="px-2 py-1 rounded-md border border-white/10 bg-[#09090B] hover:border-[#FF3B4E]/50 text-[11px] text-[#D4D4DC] hover:text-white"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {/* 5-Band EQ Sliders */}
                  <div className="grid grid-cols-5 gap-2">
                    {(['60', '230', '910', '3.6k', '10k'] as const).map(
                      (freq, idx) => (
                        <label
                          key={freq}
                          className="flex flex-col items-center gap-1 text-[10px] text-[#9898A6]"
                        >
                          <span className="font-[var(--font-mono)] tabular-nums text-white">
                            {eqBands[idx] > 0 ? `+${eqBands[idx]}` : eqBands[idx]}
                          </span>
                          <input
                            type="range"
                            min={-12}
                            max={12}
                            step={1}
                            value={eqBands[idx]}
                            onChange={(e) => {
                              ensureLocalFxGraph();
                              const v = parseInt(e.target.value, 10);
                              setEqBands((prev) => {
                                const next = [...prev] as [
                                  number,
                                  number,
                                  number,
                                  number,
                                  number,
                                ];
                                next[idx] = v;
                                return next;
                              });
                            }}
                            className="w-full accent-[#FF3B4E]"
                          />
                          <span>{freq}</span>
                        </label>
                      )
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      ensureLocalFxGraph();
                      setKaraokeMode((v) => !v);
                    }}
                    className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${
                      karaokeMode
                        ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                        : 'bg-[#09090B] border-white/12 text-[#D4D4DC] hover:text-white'
                    }`}
                  >
                    <MicOff className="h-3.5 w-3.5" />
                    <span>
                      {karaokeMode
                        ? 'Reducción vocal (Karaoke) ACTIVA'
                        : 'Activar reducción vocal (Karaoke)'}
                    </span>
                  </button>

                  <label className="block space-y-1 text-xs">
                    <div className="flex justify-between text-[#9898A6]">
                      <span>Crossfade entre pistas locales</span>
                      <span className="font-[var(--font-mono)] tabular-nums text-white">
                        {crossfadeSec === 0 ? 'Off' : `${crossfadeSec}s`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={6}
                      step={1}
                      value={crossfadeSec}
                      onChange={(e) => setCrossfadeSec(parseInt(e.target.value, 10))}
                      className="w-full accent-[#FF3B4E]"
                    />
                  </label>
                </div>

                {!isLocalTrack && currentTrack && (
                  <div className="pt-3 border-t border-white/[0.08] space-y-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const converted = playableToLocalYouTubeTrack(currentTrack);
                        if (!converted) return;
                        const lists = loadLocalYoutubePlaylists();
                        const targetId = lists[0]?.id || 'default_local_yt';
                        const res = addTrackToLocalYoutubePlaylist(
                          targetId,
                          converted
                        );
                        setSavedLocalYtNotice(
                          res.added
                            ? `Guardada en «${res.targetPlaylistName}»`
                            : `Ya estaba en «${res.targetPlaylistName}»`
                        );
                        window.setTimeout(
                          () => setSavedLocalYtNotice(null),
                          3000
                        );
                      }}
                      className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-white/10 bg-[#09090B] hover:border-white/25 text-xs font-medium text-white transition-colors"
                    >
                      {savedLocalYtNotice ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          <span className="truncate">{savedLocalYtNotice}</span>
                        </>
                      ) : (
                        <>
                          <Link2 className="h-3.5 w-3.5 text-[#FF5263]" />
                          <span>Guardar en Playlist YouTube local</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {!isLocalTrack && (
            <div className="flex items-center gap-1 lg:border-r lg:border-white/[0.08] lg:pr-2">
              <button
                type="button"
                onClick={() =>
                  setVideoViewMode((m) => (m === 'hidden' ? 'mini' : 'hidden'))
                }
                title={
                  videoViewMode === 'hidden'
                    ? 'Mostrar video'
                    : 'Ocultar video (solo audio)'
                }
                aria-label={
                  videoViewMode === 'hidden'
                    ? 'Mostrar video'
                    : 'Ocultar video'
                }
                className={`p-2 rounded-lg transition-colors ${
                  videoViewMode === 'hidden'
                    ? 'text-[#8C8C99] hover:text-white hover:bg-white/8'
                    : 'text-[#FF5263] bg-[#FF3B4E]/12 hover:bg-[#FF3B4E]/20'
                }`}
              >
                {videoViewMode === 'hidden' ? (
                  <VideoOff className="h-4 w-4" />
                ) : (
                  <Video className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setVideoViewMode((m) =>
                    m === 'expanded' ? 'mini' : 'expanded'
                  )
                }
                title={
                  videoViewMode === 'expanded'
                    ? 'Reducir video'
                    : 'Agrandar video'
                }
                aria-label={
                  videoViewMode === 'expanded'
                    ? 'Reducir video'
                    : 'Agrandar video'
                }
                className={`hidden md:inline-flex p-2 rounded-lg transition-colors ${
                  videoViewMode === 'expanded'
                    ? 'text-[#FF5263] bg-[#FF3B4E]/12 hover:bg-[#FF3B4E]/20'
                    : 'text-[#9898A6] hover:text-white hover:bg-white/8'
                }`}
              >
                {videoViewMode === 'expanded' ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
            </div>
          )}

          <div className="hidden lg:flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Activar sonido' : 'Silenciar'}
              className="p-1.5 text-[#9898A6] hover:text-white transition-colors"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={isMuted ? 0 : volume}
              aria-label="Volumen"
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              className="studio-range w-20"
              style={{
                background: `linear-gradient(to right, #F4F4F6 ${
                  isMuted ? 0 : volume
                }%, rgba(255,255,255,0.16) ${isMuted ? 0 : volume}%)`,
                height: '4px',
                borderRadius: '9999px',
              }}
            />
          </div>
        </div>
      </footer>

      <LyricsDrawer
        open={lyricsOpen}
        track={currentTrack}
        currentTime={currentTime}
        isPlaying={isPlaying}
        onSeek={handleSeekCommit}
        onOpenTvMode={() => {
          setLyricsOpen(false);
          setTvLyricsOpen(true);
        }}
        onClose={() => setLyricsOpen(false)}
      />

      <TvLyricsModal
        open={tvLyricsOpen}
        track={currentTrack}
        currentTime={currentTime}
        duration={effectiveDuration}
        isPlaying={isPlaying}
        hasPrevious={hasPrevious}
        hasNext={hasNext}
        onTogglePlay={() => {
          clearYtTransition();
          isSwitchingLocalRef.current = false;
          onPlayStateChange(!isPlaying);
        }}
        onPrevious={onPrevious}
        onNext={onNext}
        onSeek={handleSeekCommit}
        onClose={() => setTvLyricsOpen(false)}
      />

      {/* Mobile Expandable Now Playing Sheet */}
      {mobileSheetOpen && currentTrack && (
        <div
          onTouchStart={(e) => {
            const t = e.touches[0];
            if (t) sheetTouchStartRef.current = { x: t.clientX, y: t.clientY };
          }}
          onTouchEnd={(e) => {
            const start = sheetTouchStartRef.current;
            sheetTouchStartRef.current = null;
            const t = e.changedTouches[0];
            if (!start || !t) return;
            const dy = t.clientY - start.y;
            const dx = t.clientX - start.x;
            if (dy > 95 && Math.abs(dy) > Math.abs(dx) * 1.4) {
              triggerHaptic(8);
              setMobileSheetOpen(false);
            }
          }}
          className="fixed inset-0 z-50 md:hidden bg-[#09090B] flex flex-col sonata-backdrop-enter sonata-safe-top sonata-safe-bottom"
          role="dialog"
          aria-modal="true"
          aria-label="Reproductor expandido"
        >
          <div className="px-5 pt-3 pb-3 flex flex-col items-center gap-2 border-b border-white/[0.06]">
            <span className="h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />
            <div className="w-full flex items-center justify-between">
              <span className="text-xs font-medium text-[#9898A6]">
                Sonando en Sonata
              </span>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Cerrar reproductor expandido"
                className="p-2 rounded-lg text-[#C4C4D0] hover:text-white hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-6 flex flex-col items-center justify-between gap-6">
            <div
              onTouchStart={(e) => {
                const t = e.touches[0];
                if (t) coverTouchStartRef.current = { x: t.clientX, y: t.clientY };
              }}
              onTouchEnd={(e) => {
                const start = coverTouchStartRef.current;
                coverTouchStartRef.current = null;
                const t = e.changedTouches[0];
                if (!start || !t) return;
                const dx = t.clientX - start.x;
                const dy = t.clientY - start.y;
                if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                  e.stopPropagation();
                  if (dx < 0 && hasNext) {
                    triggerHaptic(10);
                    onNext();
                  } else if (dx > 0 && hasPrevious) {
                    triggerHaptic(10);
                    onPrevious();
                  }
                }
              }}
              className="w-full max-w-[280px] aspect-square rounded-2xl overflow-hidden bg-[#181820] border border-white/10 shadow-2xl flex items-center justify-center"
            >
              {isLocalTrack ? (
                <HardDrive className="h-16 w-16 text-[#FF5263]" />
              ) : (
                <img
                  src={
                    currentTrack.thumbnailUrl ||
                    '/src/assets/images/empty_playlist_vinyl_1795127664091.jpg'
                  }
                  alt={currentTrack.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              )}
            </div>

            <div className="w-full space-y-5">
              <div className="text-center space-y-1">
                <h2 className="text-xl font-bold text-white truncate">
                  {currentTrack.title}
                </h2>
                <p className="text-sm text-[#9E9EAB] truncate">
                  {currentTrack.artist}
                </p>
              </div>

              <div className="space-y-2">
                <input
                  type="range"
                  min={0}
                  max={effectiveDuration}
                  step={1}
                  value={Math.min(currentTime, effectiveDuration)}
                  aria-label="Progreso en reproductor móvil"
                  onMouseDown={() => setIsSeeking(true)}
                  onTouchStart={() => setIsSeeking(true)}
                  onChange={(e) => setCurrentTime(Number(e.target.value))}
                  onMouseUp={(e) =>
                    handleSeekCommit(Number((e.target as HTMLInputElement).value))
                  }
                  onTouchEnd={(e) =>
                    handleSeekCommit(Number((e.target as HTMLInputElement).value))
                  }
                  className="studio-range w-full"
                  style={{
                    background: `linear-gradient(to right, var(--sonata-accent) ${progressPct}%, rgba(255,255,255,0.16) ${progressPct}%)`,
                    height: '5px',
                    borderRadius: '9999px',
                  }}
                />
                <div className="flex justify-between text-xs font-[var(--font-mono)] tabular-nums text-[#8E8E9B]">
                  <span>{formatSeconds(currentTime)}</span>
                  <span>{formatSeconds(effectiveDuration)}</span>
                </div>
              </div>

              <div className="flex items-center justify-between px-2">
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  aria-label="Aleatorio"
                  className={`p-2.5 rounded-full ${
                    shuffle ? 'text-[#FF5263] bg-[#FF3B4E]/15' : 'text-[#A0A0AE]'
                  }`}
                >
                  <Shuffle className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={onPrevious}
                  disabled={!hasPrevious}
                  aria-label="Anterior"
                  className="p-2.5 text-white disabled:opacity-30"
                >
                  <SkipBack className="h-6 w-6 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(12);
                    clearYtTransition();
                    isSwitchingLocalRef.current = false;
                    onPlayStateChange(!isPlaying);
                  }}
                  aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
                  className="sonata-play-btn h-16 w-16 rounded-full bg-white text-[#09090B] flex items-center justify-center shadow-xl active:scale-95 transition-transform"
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
                  aria-label="Siguiente"
                  className="p-2.5 text-white disabled:opacity-30"
                >
                  <SkipForward className="h-6 w-6 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={onCycleRepeat}
                  aria-label="Repetir"
                  className={`p-2.5 rounded-full ${
                    repeatMode !== 'off'
                      ? 'text-[#FF5263] bg-[#FF3B4E]/15'
                      : 'text-[#A0A0AE]'
                  }`}
                >
                  {repeatMode === 'one' ? (
                    <Repeat1 className="h-5 w-5" />
                  ) : (
                    <Repeat className="h-5 w-5" />
                  )}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileSheetOpen(false);
                    setLyricsOpen(true);
                  }}
                  className="flex flex-col items-center gap-1 py-2.5 rounded-xl bg-white/[0.05] text-xs text-white"
                >
                  <FileText className="h-4 w-4 text-[#FF5263]" />
                  <span>Letra</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileSheetOpen(false);
                    setTvLyricsOpen(true);
                  }}
                  className="flex flex-col items-center gap-1 py-2.5 rounded-xl bg-white/[0.05] text-xs text-white"
                >
                  <Tv className="h-4 w-4 text-[#FF5263]" />
                  <span>Modo TV</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileSheetOpen(false);
                    setQueueOpen(true);
                  }}
                  className="flex flex-col items-center gap-1 py-2.5 rounded-xl bg-white/[0.05] text-xs text-white"
                >
                  <ListMusic className="h-4 w-4 text-[#FF5263]" />
                  <span>Cola ({queue.length})</span>
                </button>
              </div>

              {onToggleWakeLock && (
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11.5px] font-medium text-white truncate">
                      {isLocalTrack
                        ? 'Reproducción en segundo plano activa'
                        : 'Pantalla activa (recomendado para YouTube)'}
                    </p>
                    <p className="text-[10.5px] text-[#8E8E9B] leading-snug">
                      {isLocalTrack
                        ? 'Las pistas locales siguen sonando con la pantalla apagada.'
                        : 'YouTube en navegador puede pausarse al apagar la pantalla; activa esto o usa pantalla dividida.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      onToggleWakeLock();
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
                      wakeLockEnabled
                        ? 'bg-[#FF3B4E] text-white'
                        : 'bg-white/[0.08] text-[#D4D4DC] hover:text-white'
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5" />
                    <span>{wakeLockEnabled ? 'Activa' : 'Encender'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <QueueDrawer
        open={queueOpen}
        queue={queue}
        currentIndex={currentQueueIndex}
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={effectiveDuration}
        shuffle={shuffle}
        onSelectTrack={(tr, idx) => onSelectQueueTrack?.(tr, idx)}
        onMoveTrack={(from, to) => onMoveQueueTrack?.(from, to)}
        onRemoveTrack={(idx) => onRemoveQueueTrack?.(idx)}
        onClearUpcoming={() => onClearUpcomingQueue?.()}
        onShuffleUpcoming={onShuffleUpcomingQueue}
        onRestoreOriginal={onRestoreOriginalQueue}
        onTogglePlay={() => {
          clearYtTransition();
          isSwitchingLocalRef.current = false;
          onPlayStateChange(!isPlaying);
        }}
        onSeek={handleSeekCommit}
        onClose={() => setQueueOpen(false)}
      />

      <VisualizerModal
        open={visualizerOpen}
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        analyserNode={analyserNodeRef.current}
        hasPrevious={hasPrevious}
        hasNext={hasNext}
        onPlayStateChange={(playing) => {
          clearYtTransition();
          isSwitchingLocalRef.current = false;
          onPlayStateChange(playing);
        }}
        onPrevious={onPrevious}
        onNext={onNext}
        onSeek={handleSeekCommit}
        onClose={() => setVisualizerOpen(false)}
      />
    </>
  );
};
