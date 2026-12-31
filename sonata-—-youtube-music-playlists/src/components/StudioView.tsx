import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioWaveform,
  Disc3,
  Download,
  FolderPlus,
  Layers,
  Mic,
  MicOff,
  Music,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ExpertStudioView } from './ExpertStudioView';
import { LiveInstrumentsView } from './LiveInstrumentsView';
import {
  detectKeyAndBpmFromBuffer,
  downloadBlobFile,
  encodeMidiFile,
} from '../lib/instrumentsEngine';
import {
  applyEditorPreset,
  BEAT_PRESETS,
  BeatPresetId,
  buildEditorDspChain,
  createDefaultEditorSettings,
  createReverbImpulse,
  decodeAudioFromFile,
  decodeAudioFromUrl,
  DRUM_TRACKS,
  DrumId,
  EditorFxSettings,
  EditorPresetId,
  extractWaveformPeaks,
  LiveDspChain,
  MELODY_INSTRUMENTS,
  MelodyInstrumentId,
  renderBeatToWav,
  renderEditedAudioToWav,
  ScaleId,
  SCALES,
  triggerDrumSound,
  triggerSynthNote,
} from '../lib/audioStudio';
import { formatFileSize, LocalTrack } from '../lib/localAudio';
import { recordStudioCreationEvent } from '../lib/localStore';
import { formatSeconds } from '../lib/youtube';

interface StudioViewProps {
  localTracks: LocalTrack[];
  loadedPlaylistTracks?: { id: string; title: string; artist: string }[];
  initialTrack?: LocalTrack | null;
  onConsumeInitialTrack?: () => void;
  onAddToLocalLibrary: (track: LocalTrack, playImmediately?: boolean) => void;
  onPauseMainPlayer?: () => void;
  onNotify: (type: 'info' | 'error', text: string) => void;
}

type StudioMode = 'editor' | 'beatmaker' | 'instruments';

const KEYBOARD_KEY_LABELS = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ñ'];
const KEYBOARD_KEY_CODES = [
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyF',
  'KeyG',
  'KeyH',
  'KeyJ',
  'KeyK',
  'KeyL',
  'Semicolon',
];

function formatPreciseTime(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

function getPresetLabel(preset: EditorPresetId): string {
  switch (preset) {
    case 'normal':
      return 'Normal';
    case 'slowed_reverb':
      return 'Slowed + Reverb';
    case 'nightcore':
      return 'Nightcore';
    case 'bass_boost':
      return 'Bass Boost';
    case '8d':
      return 'Audio 8D';
    default:
      return 'Editado';
  }
}

export const StudioView: React.FC<StudioViewProps> = ({
  localTracks,
  loadedPlaylistTracks,
  initialTrack,
  onConsumeInitialTrack,
  onAddToLocalLibrary,
  onPauseMainPlayer,
  onNotify,
}) => {
  const [experienceMode, setExperienceMode] = useState<'standard' | 'expert'>(
    'standard'
  );
  const [mode, setMode] = useState<StudioMode>('editor');

  // ==========================================
  // MODE 1: AUDIO EDITOR STATE
  // ==========================================
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [selectedLocalId, setSelectedLocalId] = useState<string>('');
  const [sourceTitle, setSourceTitle] = useState<string>('');
  const [outputTitle, setOutputTitle] = useState<string>('');
  const [sourceBuffer, setSourceBuffer] = useState<AudioBuffer | null>(null);
  const detectedAudioInfo = useMemo(
    () => (sourceBuffer ? detectKeyAndBpmFromBuffer(sourceBuffer) : null),
    [sourceBuffer]
  );
  const [waveformPeaks, setWaveformPeaks] = useState<number[]>([]);
  const [isDecoding, setIsDecoding] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  const [fx, setFx] = useState<EditorFxSettings>(() =>
    createDefaultEditorSettings(10)
  );
  const fxRef = useRef(fx);
  fxRef.current = fx;

  // Live editor playback state
  const [isEditorPlaying, setIsEditorPlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0); // in source audio seconds
  const editorCtxRef = useRef<AudioContext | null>(null);
  const editorImpulseRef = useRef<AudioBuffer | null>(null);
  const editorSourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const editorMicNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const editorDspRef = useRef<LiveDspChain | null>(null);
  const editorRafRef = useRef<number | null>(null);
  const editorPlayMetaRef = useRef<{
    ctxStartTime: number;
    sourceStartSec: number;
    sourceEndSec: number;
    lastTickTime: number;
    accumSourceSec: number;
  } | null>(null);

  // Mic overdub state
  const [micBuffer, setMicBuffer] = useState<AudioBuffer | null>(null);
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [micRecSeconds, setMicRecSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micChunksRef = useRef<BlobPart[]>([]);
  const micTimerRef = useRef<number | null>(null);

  const [isExportingEditor, setIsExportingEditor] = useState(false);

  // ==========================================
  // MODE 2: BEATMAKER STATE
  // ==========================================
  const initialPreset = BEAT_PRESETS.lofi;
  const [bpm, setBpm] = useState(initialPreset.bpm);
  const [swing, setSwing] = useState(initialPreset.swing);
  const [exportBars, setExportBars] = useState<2 | 4 | 8>(4);
  const [activeBeatPreset, setActiveBeatPreset] = useState<BeatPresetId>('lofi');
  const [drumGrid, setDrumGrid] = useState<Record<DrumId, boolean[]>>(() => ({
    kick: [...initialPreset.drums.kick],
    snare: [...initialPreset.drums.snare],
    clap: [...initialPreset.drums.clap],
    hihat_closed: [...initialPreset.drums.hihat_closed],
    hihat_open: [...initialPreset.drums.hihat_open],
    bass808: [...initialPreset.drums.bass808],
  }));
  const [drumVolumes, setDrumVolumes] = useState<Record<DrumId, number>>({
    kick: 0.95,
    snare: 0.85,
    clap: 0.78,
    hihat_closed: 0.7,
    hihat_open: 0.72,
    bass808: 0.9,
  });
  const [drumMuted, setDrumMuted] = useState<Record<DrumId, boolean>>({
    kick: false,
    snare: false,
    clap: false,
    hihat_closed: false,
    hihat_open: false,
    bass808: false,
  });

  const [melodyInstrument, setMelodyInstrument] = useState<MelodyInstrumentId>(
    initialPreset.instrument
  );
  const [melodyScale, setMelodyScale] = useState<ScaleId>(initialPreset.scale);
  const [melodySteps, setMelodySteps] = useState<(number | null)[]>(() => [
    ...initialPreset.melodySteps,
  ]);
  const [melodyMuted, setMelodyMuted] = useState(false);
  const [melodyVolume, setMelodyVolume] = useState(0.8);
  const [beatReverbMix, setBeatReverbMix] = useState(initialPreset.reverbMix);
  const [beatMasterVol, setBeatMasterVol] = useState(0.9);
  const [beatName, setBeatName] = useState('Sonata Beat · Lo-Fi Chill');

  const [isBeatPlaying, setIsBeatPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState<number>(-1);
  const [selectedMelodyStep, setSelectedMelodyStep] = useState<number>(0);
  const [recordKeysToStep, setRecordKeysToStep] = useState<boolean>(true);
  const [activeKeyIdx, setActiveKeyIdx] = useState<number | null>(null);
  const [isExportingBeat, setIsExportingBeat] = useState(false);

  // Refs for real-time scheduler
  const beatCtxRef = useRef<AudioContext | null>(null);
  const beatMasterRef = useRef<GainNode | null>(null);
  const beatReverbWetRef = useRef<GainNode | null>(null);
  const beatMelodyBusRef = useRef<GainNode | null>(null);
  const beatSchedulerTimerRef = useRef<number | null>(null);
  const nextStepTimeRef = useRef<number>(0);
  const nextStepIndexRef = useRef<number>(0);

  const beatStateRef = useRef({
    bpm,
    swing,
    drumGrid,
    drumVolumes,
    drumMuted,
    melodyInstrument,
    melodyScale,
    melodySteps,
    melodyMuted,
    melodyVolume,
    beatReverbMix,
    beatMasterVol,
  });
  beatStateRef.current = {
    bpm,
    swing,
    drumGrid,
    drumVolumes,
    drumMuted,
    melodyInstrument,
    melodyScale,
    melodySteps,
    melodyMuted,
    melodyVolume,
    beatReverbMix,
    beatMasterVol,
  };

  // ==========================================
  // CLEANUP HELPERS
  // ==========================================
  const stopEditorPlayback = useCallback((resetHead = false) => {
    if (editorRafRef.current !== null) {
      cancelAnimationFrame(editorRafRef.current);
      editorRafRef.current = null;
    }
    try {
      editorSourceNodeRef.current?.stop();
      editorSourceNodeRef.current?.disconnect();
    } catch {
      // ignore already stopped
    }
    editorSourceNodeRef.current = null;

    try {
      editorMicNodeRef.current?.stop();
      editorMicNodeRef.current?.disconnect();
    } catch {
      // ignore
    }
    editorMicNodeRef.current = null;

    try {
      editorDspRef.current?.lfo?.stop();
    } catch {
      // ignore
    }
    editorDspRef.current = null;
    editorPlayMetaRef.current = null;
    setIsEditorPlaying(false);

    if (resetHead) {
      setPlayheadSec(fxRef.current.trimStartSec);
    }
  }, []);

  const stopBeatPlayback = useCallback(() => {
    if (beatSchedulerTimerRef.current !== null) {
      window.clearInterval(beatSchedulerTimerRef.current);
      beatSchedulerTimerRef.current = null;
    }
    setIsBeatPlaying(false);
    setCurrentStep(-1);
  }, []);

  const stopMicRecording = useCallback(() => {
    if (micTimerRef.current !== null) {
      window.clearInterval(micTimerRef.current);
      micTimerRef.current = null;
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop();
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    setIsRecordingMic(false);
  }, []);

  useEffect(() => {
    return () => {
      stopEditorPlayback();
      stopBeatPlayback();
      stopMicRecording();
      editorCtxRef.current?.close().catch(() => {});
      beatCtxRef.current?.close().catch(() => {});
    };
  }, [stopEditorPlayback, stopBeatPlayback, stopMicRecording]);

  // Switch studio sub-modes cleanly without audio overlap
  const handleSwitchMode = (nextMode: StudioMode) => {
    if (nextMode === mode) return;
    stopEditorPlayback();
    stopBeatPlayback();
    setMode(nextMode);
  };

  // Switch between Beginner (Estándar) and Advanced (Experto DAW) cleanly
  const handleSwitchExperienceMode = (nextExperience: 'standard' | 'expert') => {
    if (nextExperience === experienceMode) return;
    stopEditorPlayback();
    stopBeatPlayback();
    stopMicRecording();
    setExperienceMode(nextExperience);
  };

  // ==========================================
  // EDITOR: LOAD TRACK OR FILE
  // ==========================================
  const loadAudioBufferIntoEditor = useCallback(
    async (buffer: AudioBuffer, title: string, localId = '') => {
      stopEditorPlayback();
      setSelectedLocalId(localId);
      setSourceBuffer(buffer);
      setSourceTitle(title);
      setOutputTitle(`${title} (Editada)`);
      const nextFx = createDefaultEditorSettings(buffer.duration);
      setFx(nextFx);
      setPlayheadSec(0);
      setMicBuffer(null);
      setWaveformPeaks(extractWaveformPeaks(buffer, 240));
      setEditorError(null);
    },
    [stopEditorPlayback]
  );

  const handleLoadFromLocalTrack = useCallback(
    async (track: LocalTrack) => {
      setIsDecoding(true);
      setEditorError(null);
      try {
        const buffer = await decodeAudioFromUrl(track.objectUrl);
        await loadAudioBufferIntoEditor(buffer, track.title, track.id);
      } catch {
        setEditorError(
          `No se pudo decodificar «${track.title}». Asegúrate de que siga disponible en memoria.`
        );
      } finally {
        setIsDecoding(false);
      }
    },
    [loadAudioBufferIntoEditor]
  );

  // If user clicked "Editar en Estudio" from LocalLibraryView while in Standard mode
  useEffect(() => {
    if (!initialTrack || experienceMode !== 'standard') return;
    setMode('editor');
    stopBeatPlayback();
    handleLoadFromLocalTrack(initialTrack).finally(() => {
      onConsumeInitialTrack?.();
    });
  }, [
    initialTrack,
    experienceMode,
    handleLoadFromLocalTrack,
    onConsumeInitialTrack,
    stopBeatPlayback,
  ]);

  const handleUploadFile = async (file: File | undefined) => {
    if (!file) return;
    setIsDecoding(true);
    setEditorError(null);
    try {
      const buffer = await decodeAudioFromFile(file);
      const baseName = file.name.replace(/\.[^/.]+$/, '').trim() || 'Pista';
      await loadAudioBufferIntoEditor(buffer, baseName, '');
    } catch {
      setEditorError(
        'No se pudo decodificar este archivo. Usa MP3, WAV, M4A, OGG o FLAC válidos.'
      );
    } finally {
      setIsDecoding(false);
    }
  };

  // ==========================================
  // EDITOR: LIVE DSP SYNC WHILE PLAYING
  // ==========================================
  useEffect(() => {
    const chain = editorDspRef.current;
    const ctx = editorCtxRef.current;
    if (!chain || !ctx) return;
    const now = ctx.currentTime;
    chain.bassFilter.gain.setTargetAtTime(fx.bassDb, now, 0.03);
    chain.midFilter.gain.setTargetAtTime(fx.midDb, now, 0.03);
    chain.trebleFilter.gain.setTargetAtTime(fx.trebleDb, now, 0.03);
    chain.dryGain.gain.setTargetAtTime(
      Math.max(0.45, 1 - fx.reverbMix * 0.42),
      now,
      0.03
    );
    chain.wetGain.gain.setTargetAtTime(fx.reverbMix * 0.85, now, 0.03);
    chain.masterGainNode.gain.setTargetAtTime(fx.masterGain, now, 0.03);
    if (chain.lfoGain) {
      chain.lfoGain.gain.setTargetAtTime(fx.effect8d ? 0.88 : 0, now, 0.05);
      if (!fx.effect8d) {
        chain.panner.pan.setTargetAtTime(0, now, 0.05);
      }
    }
    if (editorSourceNodeRef.current) {
      editorSourceNodeRef.current.playbackRate.setTargetAtTime(
        fx.playbackRate,
        now,
        0.02
      );
    }
  }, [fx]);

  const startEditorPlaybackFrom = useCallback(
    async (startSecOverride?: number) => {
      if (!sourceBuffer) return;
      onPauseMainPlayer?.();
      stopBeatPlayback();
      stopEditorPlayback(false);

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!editorCtxRef.current || editorCtxRef.current.state === 'closed') {
        editorCtxRef.current = new AudioCtx();
        editorImpulseRef.current = null;
      }
      const ctx = editorCtxRef.current;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (!editorImpulseRef.current) {
        editorImpulseRef.current = createReverbImpulse(ctx, 2.4, 2.6);
      }

      const currentFx = fxRef.current;
      const trimStart = Math.max(0, currentFx.trimStartSec);
      const trimEnd = Math.min(
        sourceBuffer.duration,
        Math.max(trimStart + 0.15, currentFx.trimEndSec)
      );
      let startAt = startSecOverride ?? playheadSec;
      if (startAt < trimStart || startAt >= trimEnd - 0.08) {
        startAt = trimStart;
      }

      const chain = buildEditorDspChain(ctx, currentFx, editorImpulseRef.current);
      chain.output.connect(ctx.destination);
      editorDspRef.current = chain;

      const src = ctx.createBufferSource();
      src.buffer = sourceBuffer;
      src.playbackRate.value = currentFx.playbackRate;

      const fadeGain = ctx.createGain();
      const sourceRemaining = Math.max(0.05, trimEnd - startAt);
      const realDuration = sourceRemaining / currentFx.playbackRate;

      // Apply fade-in if starting near trimStart
      if (
        currentFx.fadeInSec > 0.02 &&
        startAt - trimStart < currentFx.fadeInSec * 0.5
      ) {
        fadeGain.gain.setValueAtTime(0.001, ctx.currentTime);
        fadeGain.gain.linearRampToValueAtTime(
          1,
          ctx.currentTime + Math.min(currentFx.fadeInSec, realDuration * 0.45)
        );
      } else {
        fadeGain.gain.setValueAtTime(1, ctx.currentTime);
      }

      if (currentFx.fadeOutSec > 0.02 && realDuration > 0.2) {
        const fadeDur = Math.min(currentFx.fadeOutSec, realDuration * 0.45);
        const fadeStart = ctx.currentTime + Math.max(0, realDuration - fadeDur);
        fadeGain.gain.setValueAtTime(1, fadeStart);
        fadeGain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + realDuration);
      }

      src.connect(fadeGain);
      fadeGain.connect(chain.input);

      src.onended = () => {
        if (editorSourceNodeRef.current === src) {
          stopEditorPlayback(true);
        }
      };

      src.start(ctx.currentTime, startAt, sourceRemaining);
      editorSourceNodeRef.current = src;

      // Also layer mic overdub if recorded
      if (micBuffer && currentFx.micMix > 0.01) {
        const offsetFromTrim = Math.max(
          0,
          (startAt - trimStart) / currentFx.playbackRate
        );
        if (offsetFromTrim < micBuffer.duration) {
          const micSrc = ctx.createBufferSource();
          micSrc.buffer = micBuffer;
          const micGain = ctx.createGain();
          micGain.gain.value = currentFx.micMix;
          micSrc.connect(micGain);
          micGain.connect(ctx.destination);
          micSrc.start(ctx.currentTime, offsetFromTrim);
          editorMicNodeRef.current = micSrc;
        }
      }

      const now = ctx.currentTime;
      editorPlayMetaRef.current = {
        ctxStartTime: now,
        sourceStartSec: startAt,
        sourceEndSec: trimEnd,
        lastTickTime: now,
        accumSourceSec: startAt,
      };
      setPlayheadSec(startAt);
      setIsEditorPlaying(true);

      const tick = () => {
        const meta = editorPlayMetaRef.current;
        const activeCtx = editorCtxRef.current;
        if (!meta || !activeCtx || !editorSourceNodeRef.current) return;
        const t = activeCtx.currentTime;
        const dt = Math.max(0, t - meta.lastTickTime);
        meta.lastTickTime = t;
        meta.accumSourceSec += dt * fxRef.current.playbackRate;

        if (meta.accumSourceSec >= meta.sourceEndSec) {
          stopEditorPlayback(true);
          return;
        }
        setPlayheadSec(meta.accumSourceSec);
        editorRafRef.current = requestAnimationFrame(tick);
      };

      editorRafRef.current = requestAnimationFrame(tick);
    },
    [
      sourceBuffer,
      playheadSec,
      micBuffer,
      onPauseMainPlayer,
      stopBeatPlayback,
      stopEditorPlayback,
    ]
  );

  // ==========================================
  // EDITOR: WAVEFORM CANVAS RENDERING
  // ==========================================
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas || !sourceBuffer) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 720;
    const height = canvas.clientHeight || 136;
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const dur = Math.max(0.1, sourceBuffer.duration);
    const startRatio = fx.trimStartSec / dur;
    const endRatio = fx.trimEndSec / dur;
    const playRatio = Math.max(0, Math.min(1, playheadSec / dur));

    const startX = startRatio * width;
    const endX = endRatio * width;
    const playX = playRatio * width;

    // Highlight active trim region
    ctx.fillStyle = 'rgba(255, 59, 78, 0.08)';
    ctx.fillRect(startX, 0, Math.max(2, endX - startX), height);

    // Draw center hairline
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, height / 2, width, 1);

    // Draw waveform bars
    const count = waveformPeaks.length;
    if (count > 0) {
      const barWidth = width / count;
      const gap = Math.max(1, barWidth * 0.3);
      const drawW = Math.max(1.5, barWidth - gap);

      for (let i = 0; i < count; i++) {
        const x = i * barWidth;
        const barCenterRatio = (i + 0.5) / count;
        const amp = waveformPeaks[i];
        const barH = Math.max(4, amp * (height - 20));
        const y = (height - barH) / 2;

        const inTrim = barCenterRatio >= startRatio && barCenterRatio <= endRatio;
        const isPlayed = inTrim && barCenterRatio <= playRatio;

        if (!inTrim) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        } else if (isPlayed) {
          ctx.fillStyle = '#FF3B4E';
        } else {
          ctx.fillStyle = 'rgba(244, 244, 246, 0.72)';
        }

        ctx.fillRect(x, y, drawW, barH);
      }
    }

    // Trim markers
    ctx.fillStyle = '#FF3B4E';
    ctx.fillRect(Math.max(0, startX - 1), 0, 2, height);
    ctx.fillRect(Math.min(width - 2, endX - 1), 0, 2, height);

    // Playhead
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(Math.max(0, Math.min(width - 2, playX - 1)), 0, 2, height);

    ctx.restore();
  }, [sourceBuffer, waveformPeaks, fx.trimStartSec, fx.trimEndSec, playheadSec]);

  const handleWaveformClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!sourceBuffer || !waveformCanvasRef.current) return;
    const rect = waveformCanvasRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = Math.max(
      fx.trimStartSec,
      Math.min(fx.trimEndSec - 0.05, ratio * sourceBuffer.duration)
    );
    setPlayheadSec(targetSec);
    if (isEditorPlaying) {
      startEditorPlaybackFrom(targetSec);
    }
  };

  // ==========================================
  // EDITOR: MICROPHONE OVERDUB RECORDING
  // ==========================================
  const handleToggleMicRecord = async () => {
    if (isRecordingMic) {
      stopMicRecording();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onNotify(
        'error',
        'Tu navegador no permite grabar micrófono en este entorno.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      micChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) micChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const blob = new Blob(micChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        micChunksRef.current = [];
        try {
          const arrBuf = await blob.arrayBuffer();
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext })
              .webkitAudioContext;
          const tmp = new AudioCtx();
          const decoded = await tmp.decodeAudioData(arrBuf);
          await tmp.close().catch(() => {});
          setMicBuffer(decoded);
          onNotify(
            'info',
            `Voz grabada (${decoded.duration.toFixed(1)}s). Ajusta el volumen de mezcla o exporta.`
          );
        } catch {
          onNotify('error', 'No se pudo procesar el audio grabado del micrófono.');
        }
      };

      recorder.start();
      setIsRecordingMic(true);
      setMicRecSeconds(0);
      micTimerRef.current = window.setInterval(() => {
        setMicRecSeconds((s) => s + 1);
      }, 1000);

      // Start playing backing track quietly if user wants to sing over it
      if (sourceBuffer && !isEditorPlaying) {
        startEditorPlaybackFrom(fx.trimStartSec);
      }
    } catch {
      onNotify(
        'error',
        'Permiso de micrófono denegado o micrófono no disponible.'
      );
    }
  };

  // ==========================================
  // EDITOR: EXPORT WAV OR ADD TO LOCAL LIBRARY
  // ==========================================
  const triggerWavDownload = (blob: Blob, filenameBase: string) => {
    const safeName =
      filenameBase.replace(/[\\/:*?"<>|]/g, '').trim() || 'sonata-audio';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.wav`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleExportEditor = async (destination: 'download' | 'local') => {
    if (!sourceBuffer || isExportingEditor) return;
    setIsExportingEditor(true);
    try {
      const { blob, durationSec } = await renderEditedAudioToWav(
        sourceBuffer,
        fx,
        micBuffer
      );
      const finalTitle =
        outputTitle.trim() || `${sourceTitle || 'Pista'} (${getPresetLabel(fx.preset)})`;

      if (destination === 'download') {
        triggerWavDownload(blob, finalTitle);
        recordStudioCreationEvent();
        onNotify(
          'info',
          `Archivo «${finalTitle}.wav» (${formatFileSize(blob.size)}) descargado.`
        );
      } else {
        const objectUrl = URL.createObjectURL(blob);
        const newTrack: LocalTrack = {
          id: `studio_edit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          title: finalTitle,
          artist: 'Sonata Estudio',
          folderName: 'Creadas en Estudio',
          fileName: `${finalTitle}.wav`,
          fileSizeBytes: blob.size,
          durationSeconds: durationSec,
          durationFormatted: formatSeconds(durationSec),
          objectUrl,
        };
        stopEditorPlayback();
        recordStudioCreationEvent();
        onAddToLocalLibrary(newTrack, true);
        onNotify(
          'info',
          `«${finalTitle}» añadida a Música local y reproduciéndose.`
        );
      }
    } catch {
      onNotify('error', 'No se pudo renderizar el audio editado.');
    } finally {
      setIsExportingEditor(false);
    }
  };

  // ==========================================
  // BEATMAKER AUDIO CONTEXT & SCHEDULER
  // ==========================================
  const ensureBeatAudioContext = useCallback(async () => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;

    if (!beatCtxRef.current || beatCtxRef.current.state === 'closed') {
      const ctx = new AudioCtx();
      beatCtxRef.current = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -4;
      compressor.ratio.value = 3;

      const master = ctx.createGain();
      master.gain.value = beatStateRef.current.beatMasterVol;
      master.connect(compressor);
      compressor.connect(ctx.destination);
      beatMasterRef.current = master;

      const reverb = ctx.createConvolver();
      reverb.buffer = createReverbImpulse(ctx, 2.0, 2.8);
      const wet = ctx.createGain();
      wet.gain.value = beatStateRef.current.beatReverbMix * 0.7;
      reverb.connect(wet);
      wet.connect(master);
      beatReverbWetRef.current = wet;

      const melodyBus = ctx.createGain();
      melodyBus.gain.value = beatStateRef.current.melodyVolume;
      melodyBus.connect(master);
      melodyBus.connect(reverb);
      beatMelodyBusRef.current = melodyBus;
    }

    if (beatCtxRef.current.state === 'suspended') {
      await beatCtxRef.current.resume();
    }
    return beatCtxRef.current;
  }, []);

  // Sync live beat mix gains
  useEffect(() => {
    const ctx = beatCtxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;
    beatMasterRef.current?.gain.setTargetAtTime(beatMasterVol, now, 0.02);
    beatReverbWetRef.current?.gain.setTargetAtTime(
      beatReverbMix * 0.7,
      now,
      0.02
    );
    beatMelodyBusRef.current?.gain.setTargetAtTime(melodyVolume, now, 0.02);
  }, [beatMasterVol, beatReverbMix, melodyVolume]);

  const scheduleSingleStep = useCallback(
    (ctx: AudioContext, stepIdx: number, scheduledTime: number) => {
      const st = beatStateRef.current;
      const stepDur = 60 / st.bpm / 4;
      const swingOffset = stepIdx % 2 === 1 ? stepDur * st.swing : 0;
      const exactTime = scheduledTime + swingOffset;

      const master = beatMasterRef.current;
      const melodyBus = beatMelodyBusRef.current;
      if (!master || !melodyBus) return;

      for (const meta of DRUM_TRACKS) {
        if (st.drumMuted[meta.id]) continue;
        if (st.drumGrid[meta.id][stepIdx]) {
          triggerDrumSound(
            ctx,
            master,
            meta.id,
            exactTime,
            st.drumVolumes[meta.id] ?? 0.85
          );
        }
      }

      if (!st.melodyMuted) {
        const noteIdx = st.melodySteps[stepIdx];
        const scaleNotes = SCALES[st.melodyScale].midiNotes;
        if (noteIdx !== null && noteIdx >= 0 && noteIdx < scaleNotes.length) {
          triggerSynthNote(
            ctx,
            melodyBus,
            st.melodyInstrument,
            scaleNotes[noteIdx],
            exactTime,
            stepDur * 1.9,
            0.7
          );
        }
      }

      const delayMs = Math.max(0, (exactTime - ctx.currentTime) * 1000);
      window.setTimeout(() => {
        if (beatSchedulerTimerRef.current !== null) {
          setCurrentStep(stepIdx);
        }
      }, delayMs);
    },
    []
  );

  const handleToggleBeatPlayback = async () => {
    if (isBeatPlaying) {
      stopBeatPlayback();
      return;
    }

    onPauseMainPlayer?.();
    stopEditorPlayback(false);

    const ctx = await ensureBeatAudioContext();
    nextStepIndexRef.current = 0;
    nextStepTimeRef.current = ctx.currentTime + 0.05;
    setIsBeatPlaying(true);

    const lookaheadMs = 25;
    const scheduleAheadSec = 0.12;

    beatSchedulerTimerRef.current = window.setInterval(() => {
      const activeCtx = beatCtxRef.current;
      if (!activeCtx) return;
      const stepDur = 60 / beatStateRef.current.bpm / 4;

      while (nextStepTimeRef.current < activeCtx.currentTime + scheduleAheadSec) {
        scheduleSingleStep(
          activeCtx,
          nextStepIndexRef.current,
          nextStepTimeRef.current
        );
        nextStepTimeRef.current += stepDur;
        nextStepIndexRef.current = (nextStepIndexRef.current + 1) % 16;
      }
    }, lookaheadMs);
  };

  const handleLoadBeatPreset = (presetId: BeatPresetId) => {
    const preset = BEAT_PRESETS[presetId];
    setActiveBeatPreset(presetId);
    setBpm(preset.bpm);
    setSwing(preset.swing);
    setMelodyInstrument(preset.instrument);
    setMelodyScale(preset.scale);
    setBeatReverbMix(preset.reverbMix);
    setDrumGrid({
      kick: [...preset.drums.kick],
      snare: [...preset.drums.snare],
      clap: [...preset.drums.clap],
      hihat_closed: [...preset.drums.hihat_closed],
      hihat_open: [...preset.drums.hihat_open],
      bass808: [...preset.drums.bass808],
    });
    setMelodySteps([...preset.melodySteps]);
    setBeatName(
      presetId === 'empty'
        ? 'Mi Beat Personalizado'
        : `Sonata Beat · ${preset.label}`
    );
  };

  const handleAuditionDrum = async (drum: DrumId) => {
    const ctx = await ensureBeatAudioContext();
    if (!beatMasterRef.current) return;
    triggerDrumSound(
      ctx,
      beatMasterRef.current,
      drum,
      ctx.currentTime + 0.01,
      drumVolumes[drum] ?? 0.85
    );
  };

  const handlePlayScaleKey = useCallback(
    async (noteIdx: number) => {
      const ctx = await ensureBeatAudioContext();
      if (!beatMelodyBusRef.current) return;
      const scaleNotes = SCALES[melodyScale].midiNotes;
      const midi = scaleNotes[noteIdx];
      if (midi === undefined) return;

      triggerSynthNote(
        ctx,
        beatMelodyBusRef.current,
        melodyInstrument,
        midi,
        ctx.currentTime + 0.005,
        0.38,
        0.75
      );

      setActiveKeyIdx(noteIdx);
      window.setTimeout(() => {
        setActiveKeyIdx((prev) => (prev === noteIdx ? null : prev));
      }, 170);

      if (recordKeysToStep) {
        const targetStep =
          isBeatPlaying && currentStep >= 0 ? currentStep : selectedMelodyStep;
        setMelodySteps((prev) => {
          const copy = [...prev];
          copy[targetStep] = noteIdx;
          return copy;
        });
        if (!isBeatPlaying) {
          setSelectedMelodyStep((s) => (s + 1) % 16);
        }
      }
    },
    [
      ensureBeatAudioContext,
      melodyScale,
      melodyInstrument,
      recordKeysToStep,
      isBeatPlaying,
      currentStep,
      selectedMelodyStep,
    ]
  );

  // PC keyboard shortcuts (A..Ñ) for synth keys when in Beatmaker mode
  useEffect(() => {
    if (mode !== 'beatmaker') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const idx = KEYBOARD_KEY_CODES.indexOf(e.code);
      if (idx !== -1) {
        e.preventDefault();
        handlePlayScaleKey(idx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, handlePlayScaleKey]);

  const handleExportBeat = async (destination: 'download' | 'local') => {
    if (isExportingBeat) return;
    setIsExportingBeat(true);
    try {
      const { blob, durationSec } = await renderBeatToWav({
        bpm,
        swing,
        bars: exportBars,
        drums: drumGrid,
        drumVolumes,
        drumMuted,
        melodyInstrument,
        melodyScale,
        melodySteps,
        melodyMuted,
        melodyVolume,
        reverbMix: beatReverbMix,
        masterVolume: beatMasterVol,
      });

      const finalName = beatName.trim() || 'Sonata Beat';
      if (destination === 'download') {
        triggerWavDownload(blob, finalName);
        recordStudioCreationEvent();
        onNotify(
          'info',
          `Beat «${finalName}.wav» (${formatFileSize(blob.size)}) descargado.`
        );
      } else {
        const objectUrl = URL.createObjectURL(blob);
        const newTrack: LocalTrack = {
          id: `studio_beat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          title: finalName,
          artist: `Sonata Estudio · ${bpm} BPM`,
          folderName: 'Creadas en Estudio',
          fileName: `${finalName}.wav`,
          fileSizeBytes: blob.size,
          durationSeconds: durationSec,
          durationFormatted: formatSeconds(durationSec),
          objectUrl,
        };
        stopBeatPlayback();
        recordStudioCreationEvent();
        onAddToLocalLibrary(newTrack, true);
        onNotify(
          'info',
          `Beat «${finalName}» añadido a Música local y reproduciéndose.`
        );
      }
    } catch {
      onNotify('error', 'No se pudo exportar el beat a WAV.');
    } finally {
      setIsExportingBeat(false);
    }
  };

  // Derived timings
  const editorOutputDuration = useMemo(() => {
    if (!sourceBuffer) return 0;
    return Math.max(0.2, (fx.trimEndSec - fx.trimStartSec) / fx.playbackRate);
  }, [sourceBuffer, fx.trimStartSec, fx.trimEndSec, fx.playbackRate]);

  const beatExportDurationSec = useMemo(() => {
    const stepDur = 60 / bpm / 4;
    return Math.round(exportBars * 16 * stepDur);
  }, [bpm, exportBars]);

  const activeScaleDef = SCALES[melodyScale];

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.flac,.wav,.ogg,.opus,.aac"
        className="hidden"
        onChange={(e) => {
          handleUploadFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Top Workspace Header */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-6 sm:p-7 flex flex-col xl:flex-row xl:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#9898A6]">
            <span>Procesamiento local Web Audio</span>
            <span aria-hidden="true">·</span>
            <span>Sin internet ni consumo de tokens</span>
            <span aria-hidden="true">·</span>
            <span>Exporta a WAV o directo a tu biblioteca</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Estudio de Audio y Beats
          </h1>
          <p className="text-sm text-[#9898A6] max-w-2xl">
            {experienceMode === 'standard'
              ? 'Modo Estándar pensado para empezar rápido: edita canciones con efectos al instante o arma un beat sencillo.'
              : 'Modo Experto (DAW): línea de tiempo multipista, Piano Roll cromático, sintetizador ADSR, Rack FX de mastering, Stems y proyectos offline.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 self-start xl:self-center shrink-0">
          {/* Experience Level Switcher: Estándar vs Experto */}
          <div
            role="group"
            aria-label="Nivel de Estudio"
            className="inline-flex items-center p-1 rounded-xl bg-[#09090B] border border-white/[0.08]"
          >
            <button
              type="button"
              onClick={() => handleSwitchExperienceMode('standard')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                experienceMode === 'standard'
                  ? 'bg-white text-[#09090B]'
                  : 'text-[#9898A6] hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Estándar</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchExperienceMode('expert')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                experienceMode === 'expert'
                  ? 'bg-[#FF3B4E] text-white'
                  : 'text-[#9898A6] hover:text-white'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Experto (DAW)</span>
            </button>
          </div>

          {/* Standard Sub-mode Switcher (only shown in Estándar mode) */}
          {experienceMode === 'standard' && (
            <div className="inline-flex items-center p-1 rounded-xl bg-[#09090B] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => handleSwitchMode('editor')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'editor'
                    ? 'bg-[#FF3B4E] text-white'
                    : 'text-[#9898A6] hover:text-white'
                }`}
              >
                <Sliders className="h-3.5 w-3.5" />
                <span>Editor de audio</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMode('beatmaker')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'beatmaker'
                    ? 'bg-[#FF3B4E] text-white'
                    : 'text-[#9898A6] hover:text-white'
                }`}
              >
                <Disc3 className="h-3.5 w-3.5" />
                <span>Creador de beats</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMode('instruments')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'instruments'
                    ? 'bg-[#FF3B4E] text-white'
                    : 'text-[#9898A6] hover:text-white'
                }`}
              >
                <Music className="h-3.5 w-3.5" />
                <span>Instrumentos</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {experienceMode === 'expert' ? (
        <ExpertStudioView
          localTracks={localTracks}
          loadedPlaylistTracks={loadedPlaylistTracks}
          initialTrack={initialTrack}
          onConsumeInitialTrack={onConsumeInitialTrack}
          onAddToLocalLibrary={onAddToLocalLibrary}
          onPauseMainPlayer={onPauseMainPlayer}
          onNotify={onNotify}
        />
      ) : mode === 'instruments' ? (
        <LiveInstrumentsView
          onAddToLocalLibrary={onAddToLocalLibrary}
          onPauseMainPlayer={onPauseMainPlayer}
          onNotify={onNotify}
        />
      ) : mode === 'editor' ? (
        <div className="space-y-6">
          {/* Source Selector & Actions */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isDecoding}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>
                    {isDecoding ? 'Decodificando…' : 'Cargar archivo de audio'}
                  </span>
                </button>

                {localTracks.length > 0 && (
                  <select
                    value={selectedLocalId}
                    onChange={(e) => {
                      const tr = localTracks.find((t) => t.id === e.target.value);
                      if (tr) handleLoadFromLocalTrack(tr);
                    }}
                    aria-label="Elegir canción de Música local"
                    className="rounded-xl bg-[#09090B] border border-white/10 px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-[#FF3B4E] max-w-full sm:max-w-[300px]"
                  >
                    <option value="">
                      Elegir pista de Música local ({localTracks.length})…
                    </option>
                    {localTracks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} — {t.artist}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {sourceBuffer && (
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#9898A6] font-[var(--font-mono)] tabular-nums shrink-0">
                  <span>
                    Original: {formatPreciseTime(sourceBuffer.duration)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-white">
                    Salida: {formatPreciseTime(editorOutputDuration)}
                  </span>
                  {detectedAudioInfo && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#FF8A96]">
                        ~{detectedAudioInfo.bpm} BPM · Tono {detectedAudioInfo.keyLabel}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {editorError && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/25 px-4 py-3 text-xs text-red-200">
                {editorError}
              </div>
            )}

            {!sourceBuffer ? (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleUploadFile(e.dataTransfer.files?.[0]);
                }}
                className="rounded-2xl border border-dashed border-white/15 bg-[#09090B]/70 p-10 text-center space-y-4"
              >
                <div className="h-12 w-12 rounded-xl bg-[#18181F] border border-white/10 flex items-center justify-center mx-auto text-[#FF5263]">
                  <AudioWaveform className="h-6 w-6" />
                </div>
                <div className="space-y-1.5 max-w-md mx-auto">
                  <p className="text-base font-semibold text-white">
                    Arrastra una canción aquí o selecciona un archivo
                  </p>
                  <p className="text-xs text-[#8E8E9B] leading-relaxed">
                    Recorta fragmentos, aplica efecto Slowed + Reverb, Nightcore,
                    Bass Boost o Audio 8D, graba tu voz encima y exporta en WAV.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition-colors"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Buscar MP3 / WAV / M4A</span>
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Waveform Canvas */}
                <div className="rounded-xl border border-white/[0.08] bg-[#09090B] p-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-white truncate">
                      {sourceTitle}
                    </span>
                    <span className="font-[var(--font-mono)] text-[#9898A6] tabular-nums">
                      Cursor: {formatPreciseTime(playheadSec)}
                    </span>
                  </div>

                  <canvas
                    ref={waveformCanvasRef}
                    onClick={handleWaveformClick}
                    title="Haz clic en la onda para mover el cursor"
                    className="w-full h-[136px] block cursor-pointer rounded-lg"
                  />

                  {/* Trim Sliders */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <label className="space-y-1 block">
                      <div className="flex items-center justify-between text-[11px] text-[#9898A6]">
                        <span className="flex items-center gap-1.5">
                          <Scissors className="h-3 w-3 text-[#FF5263]" />
                          <span>Inicio del recorte</span>
                        </span>
                        <span className="font-[var(--font-mono)] tabular-nums text-white">
                          {formatPreciseTime(fx.trimStartSec)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, fx.trimEndSec - 0.25)}
                        step={0.05}
                        value={fx.trimStartSec}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          setFx((p) => ({ ...p, trimStartSec: v }));
                          if (playheadSec < v) setPlayheadSec(v);
                        }}
                        className="w-full accent-[#FF3B4E]"
                      />
                    </label>

                    <label className="space-y-1 block">
                      <div className="flex items-center justify-between text-[11px] text-[#9898A6]">
                        <span className="flex items-center gap-1.5">
                          <Scissors className="h-3 w-3 text-[#FF5263]" />
                          <span>Fin del recorte</span>
                        </span>
                        <span className="font-[var(--font-mono)] tabular-nums text-white">
                          {formatPreciseTime(fx.trimEndSec)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={Math.min(
                          sourceBuffer.duration,
                          fx.trimStartSec + 0.25
                        )}
                        max={sourceBuffer.duration}
                        step={0.05}
                        value={fx.trimEndSec}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          setFx((p) => ({ ...p, trimEndSec: v }));
                        }}
                        className="w-full accent-[#FF3B4E]"
                      />
                    </label>
                  </div>
                </div>

                {/* Preset Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'normal', label: 'Normal' },
                        { id: 'slowed_reverb', label: 'Slowed + Reverb' },
                        { id: 'nightcore', label: 'Nightcore' },
                        { id: 'bass_boost', label: 'Bass Boost' },
                        { id: '8d', label: 'Audio 8D' },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setFx((prev) => applyEditorPreset(p.id, prev));
                          setOutputTitle(`${sourceTitle} (${p.label})`);
                        }}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                          fx.preset === p.id
                            ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                            : 'bg-[#09090B] border-white/10 text-[#B3B3BE] hover:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setFx(createDefaultEditorSettings(sourceBuffer.duration));
                      setPlayheadSec(0);
                      setOutputTitle(`${sourceTitle} (Editada)`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 hover:bg-white/8 text-xs text-[#9898A6] hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restablecer todo</span>
                  </button>
                </div>

                {/* DSP Parameters Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 rounded-xl border border-white/[0.07] bg-[#09090B]/70 p-4">
                  <label className="space-y-1.5 block">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#B3B3BE]">Velocidad y tono</span>
                      <span className="font-[var(--font-mono)] tabular-nums text-white">
                        {fx.playbackRate.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.65}
                      max={1.35}
                      step={0.01}
                      value={fx.playbackRate}
                      onChange={(e) =>
                        setFx((p) => ({
                          ...p,
                          preset: 'custom',
                          playbackRate: parseFloat(e.target.value),
                        }))
                      }
                      className="w-full accent-[#FF3B4E]"
                    />
                  </label>

                  <label className="space-y-1.5 block">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#B3B3BE]">Reverb espacial</span>
                      <span className="font-[var(--font-mono)] tabular-nums text-white">
                        {Math.round(fx.reverbMix * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={fx.reverbMix}
                      onChange={(e) =>
                        setFx((p) => ({
                          ...p,
                          preset: 'custom',
                          reverbMix: parseFloat(e.target.value),
                        }))
                      }
                      className="w-full accent-[#FF3B4E]"
                    />
                  </label>

                  <label className="space-y-1.5 block">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#B3B3BE]">Graves (120 Hz)</span>
                      <span className="font-[var(--font-mono)] tabular-nums text-white">
                        {fx.bassDb > 0 ? `+${fx.bassDb.toFixed(1)}` : fx.bassDb.toFixed(1)} dB
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-12}
                      max={14}
                      step={0.5}
                      value={fx.bassDb}
                      onChange={(e) =>
                        setFx((p) => ({
                          ...p,
                          preset: 'custom',
                          bassDb: parseFloat(e.target.value),
                        }))
                      }
                      className="w-full accent-[#FF3B4E]"
                    />
                  </label>

                  <label className="space-y-1.5 block">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#B3B3BE]">Medios (1 kHz)</span>
                      <span className="font-[var(--font-mono)] tabular-nums text-white">
                        {fx.midDb > 0 ? `+${fx.midDb.toFixed(1)}` : fx.midDb.toFixed(1)} dB
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={fx.midDb}
                      onChange={(e) =>
                        setFx((p) => ({
                          ...p,
                          preset: 'custom',
                          midDb: parseFloat(e.target.value),
                        }))
                      }
                      className="w-full accent-[#FF3B4E]"
                    />
                  </label>

                  <label className="space-y-1.5 block">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#B3B3BE]">Agudos (6.5 kHz)</span>
                      <span className="font-[var(--font-mono)] tabular-nums text-white">
                        {fx.trebleDb > 0 ? `+${fx.trebleDb.toFixed(1)}` : fx.trebleDb.toFixed(1)} dB
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={fx.trebleDb}
                      onChange={(e) =>
                        setFx((p) => ({
                          ...p,
                          preset: 'custom',
                          trebleDb: parseFloat(e.target.value),
                        }))
                      }
                      className="w-full accent-[#FF3B4E]"
                    />
                  </label>

                  <label className="space-y-1.5 block">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#B3B3BE]">Volumen maestro</span>
                      <span className="font-[var(--font-mono)] tabular-nums text-white">
                        {Math.round(fx.masterGain * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.25}
                      max={1.5}
                      step={0.05}
                      value={fx.masterGain}
                      onChange={(e) =>
                        setFx((p) => ({
                          ...p,
                          masterGain: parseFloat(e.target.value),
                        }))
                      }
                      className="w-full accent-[#FF3B4E]"
                    />
                  </label>

                  <label className="space-y-1.5 block">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#B3B3BE]">Fade In</span>
                      <span className="font-[var(--font-mono)] tabular-nums text-white">
                        {fx.fadeInSec.toFixed(1)} s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={5}
                      step={0.1}
                      value={fx.fadeInSec}
                      onChange={(e) =>
                        setFx((p) => ({
                          ...p,
                          fadeInSec: parseFloat(e.target.value),
                        }))
                      }
                      className="w-full accent-[#FF3B4E]"
                    />
                  </label>

                  <label className="space-y-1.5 block">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#B3B3BE]">Fade Out</span>
                      <span className="font-[var(--font-mono)] tabular-nums text-white">
                        {fx.fadeOutSec.toFixed(1)} s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={5}
                      step={0.1}
                      value={fx.fadeOutSec}
                      onChange={(e) =>
                        setFx((p) => ({
                          ...p,
                          fadeOutSec: parseFloat(e.target.value),
                        }))
                      }
                      className="w-full accent-[#FF3B4E]"
                    />
                  </label>

                  <div className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#14141A] px-3 py-2">
                    <div className="space-y-0.5">
                      <p className="text-xs font-medium text-white">
                        Paneo circular 8D
                      </p>
                      <p className="text-[11px] text-[#7E7E8B]">
                        Rotación estéreo suave (usa audífonos)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setFx((p) => ({
                          ...p,
                          preset: 'custom',
                          effect8d: !p.effect8d,
                        }))
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        fx.effect8d
                          ? 'bg-[#FF3B4E] text-white'
                          : 'bg-white/10 text-[#9898A6] hover:text-white'
                      }`}
                    >
                      {fx.effect8d ? 'Activo' : 'Off'}
                    </button>
                  </div>
                </div>

                {/* Mic Overdub Layer */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-[#09090B]/70 px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleToggleMicRecord}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        isRecordingMic
                          ? 'bg-red-600 hover:bg-red-500 text-white'
                          : 'bg-white/10 hover:bg-white/15 text-white'
                      }`}
                    >
                      {isRecordingMic ? (
                        <>
                          <MicOff className="h-3.5 w-3.5" />
                          <span className="font-[var(--font-mono)] tabular-nums">
                            Detener voz ({micRecSeconds}s)
                          </span>
                        </>
                      ) : (
                        <>
                          <Mic className="h-3.5 w-3.5 text-[#FF5263]" />
                          <span>
                            {micBuffer
                              ? 'Regrabar voz encima'
                              : 'Grabar voz / micrófono encima'}
                          </span>
                        </>
                      )}
                    </button>

                    {micBuffer && (
                      <button
                        type="button"
                        onClick={() => setMicBuffer(null)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs text-[#9898A6] hover:text-red-300 hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Quitar voz ({micBuffer.duration.toFixed(1)}s)</span>
                      </button>
                    )}
                  </div>

                  {micBuffer && (
                    <label className="flex items-center gap-3 min-w-[200px]">
                      <span className="text-xs text-[#9898A6] whitespace-nowrap">
                        Mezcla voz:
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={1.5}
                        step={0.05}
                        value={fx.micMix}
                        onChange={(e) =>
                          setFx((p) => ({
                            ...p,
                            micMix: parseFloat(e.target.value),
                          }))
                        }
                        className="flex-1 accent-[#FF3B4E]"
                      />
                      <span className="text-xs font-[var(--font-mono)] tabular-nums text-white w-10 text-right">
                        {Math.round(fx.micMix * 100)}%
                      </span>
                    </label>
                  )}
                </div>

                {/* Transport & Export Footer */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-2 border-t border-white/[0.07]">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        isEditorPlaying
                          ? stopEditorPlayback(false)
                          : startEditorPlaybackFrom()
                      }
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      {isEditorPlaying ? (
                        <>
                          <Pause className="h-4 w-4 fill-current" />
                          <span>Pausar vista previa</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4 fill-current" />
                          <span>Escuchar cambios</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => stopEditorPlayback(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                      <span>Reiniciar cursor</span>
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <input
                      type="text"
                      value={outputTitle}
                      onChange={(e) => setOutputTitle(e.target.value)}
                      placeholder="Nombre del archivo final…"
                      aria-label="Nombre de la pista exportada"
                      className="rounded-xl bg-[#09090B] border border-white/12 px-3.5 py-2 text-xs text-white placeholder:text-[#636370] focus:outline-none focus:border-[#FF3B4E] sm:w-56"
                    />
                    <button
                      type="button"
                      disabled={isExportingEditor}
                      onClick={() => handleExportEditor('download')}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-white/12 bg-white/[0.05] hover:bg-white/10 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>
                        {isExportingEditor ? 'Exportando…' : 'Descargar .WAV'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={isExportingEditor}
                      onClick={() => handleExportEditor('local')}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#09090B] hover:bg-[#E4E4EA] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <FolderPlus className="h-3.5 w-3.5 text-[#FF3B4E]" />
                      <span>Enviar a Música local</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      ) : (
        /* ==========================================
           MODE 2: BEATMAKER & SYNTHESIZER
           ========================================== */
        <div className="space-y-6">
          {/* Transport & Presets */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleToggleBeatPlayback}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                >
                  {isBeatPlaying ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" />
                      <span>Detener loop</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      <span>Reproducir beat</span>
                    </>
                  )}
                </button>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'lofi', label: 'Lo-Fi Chill' },
                      { id: 'trap', label: 'Trap 808' },
                      { id: 'house', label: 'House Club' },
                      { id: 'pop', label: 'Pop / Indie' },
                      { id: 'empty', label: 'Limpiar todo' },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleLoadBeatPreset(preset.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                        activeBeatPreset === preset.id && preset.id !== 'empty'
                          ? 'bg-white/14 border-white/25 text-white'
                          : 'bg-[#09090B] border-white/10 text-[#9898A6] hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5">
                <label className="flex items-center gap-2.5 text-xs">
                  <span className="text-[#9898A6] whitespace-nowrap">BPM:</span>
                  <input
                    type="range"
                    min={60}
                    max={170}
                    step={1}
                    value={bpm}
                    onChange={(e) => setBpm(parseInt(e.target.value, 10))}
                    className="w-24 accent-[#FF3B4E]"
                  />
                  <span className="font-[var(--font-mono)] tabular-nums text-white w-8">
                    {bpm}
                  </span>
                </label>

                <label className="flex items-center gap-2.5 text-xs">
                  <span className="text-[#9898A6] whitespace-nowrap">Swing:</span>
                  <input
                    type="range"
                    min={0}
                    max={0.4}
                    step={0.02}
                    value={swing}
                    onChange={(e) => setSwing(parseFloat(e.target.value))}
                    className="w-20 accent-[#FF3B4E]"
                  />
                  <span className="font-[var(--font-mono)] tabular-nums text-white w-8">
                    {Math.round(swing * 100)}%
                  </span>
                </label>
              </div>
            </div>

            {/* 16-Step Drum Sequencer */}
            <div className="space-y-2 overflow-x-auto pb-1">
              <div className="min-w-[680px] space-y-2">
                {/* Step Number Header */}
                <div className="grid grid-cols-[185px_repeat(16,minmax(0,1fr))] items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[#7E7E8B] pl-1">
                    Percusión y 808 (16 pasos)
                  </span>
                  {Array.from({ length: 16 }).map((_, stepIdx) => {
                    const isBeatStart = stepIdx % 4 === 0;
                    const isNow = currentStep === stepIdx;
                    return (
                      <div
                        key={stepIdx}
                        className={`text-center text-[10px] font-[var(--font-mono)] tabular-nums py-1 rounded ${
                          isNow
                            ? 'bg-[#FF3B4E] text-white font-bold'
                            : isBeatStart
                            ? 'text-white font-semibold'
                            : 'text-[#636370]'
                        }`}
                      >
                        {stepIdx + 1}
                      </div>
                    );
                  })}
                </div>

                {/* Drum Rows */}
                {DRUM_TRACKS.map((meta) => {
                  const isMuted = drumMuted[meta.id];
                  const vol = drumVolumes[meta.id] ?? 0.85;
                  return (
                    <div
                      key={meta.id}
                      className="grid grid-cols-[185px_repeat(16,minmax(0,1fr))] items-center gap-1.5"
                    >
                      <div className="flex items-center gap-1.5 pr-2">
                        <button
                          type="button"
                          onClick={() =>
                            setDrumMuted((p) => ({
                              ...p,
                              [meta.id]: !p[meta.id],
                            }))
                          }
                          title={isMuted ? 'Activar pista' : 'Silenciar pista'}
                          className={`p-1.5 rounded-lg border transition-colors shrink-0 ${
                            isMuted
                              ? 'border-red-500/35 bg-red-500/15 text-red-300'
                              : 'border-white/8 bg-[#09090B] text-[#8E8E9B] hover:text-white'
                          }`}
                        >
                          {isMuted ? (
                            <VolumeX className="h-3 w-3" />
                          ) : (
                            <Volume2 className="h-3 w-3" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleAuditionDrum(meta.id)}
                          title={`Probar sonido: ${meta.label}`}
                          className="flex-1 min-w-0 text-left px-2 py-1.5 rounded-lg bg-[#09090B] hover:bg-white/[0.06] border border-white/[0.07] text-xs font-medium text-[#EAEAF0] truncate"
                        >
                          {meta.shortLabel}
                        </button>

                        <input
                          type="range"
                          min={0.1}
                          max={1.1}
                          step={0.05}
                          value={vol}
                          aria-label={`Volumen ${meta.label}`}
                          onChange={(e) =>
                            setDrumVolumes((p) => ({
                              ...p,
                              [meta.id]: parseFloat(e.target.value),
                            }))
                          }
                          className="w-11 accent-[#FF3B4E] shrink-0"
                        />
                      </div>

                      {drumGrid[meta.id].map((active, stepIdx) => {
                        const isBeatAlt = Math.floor(stepIdx / 4) % 2 === 1;
                        const isNow = currentStep === stepIdx;
                        return (
                          <button
                            key={stepIdx}
                            type="button"
                            aria-label={`${meta.label} paso ${stepIdx + 1}`}
                            onClick={() => {
                              setDrumGrid((prev) => {
                                const nextRow = [...prev[meta.id]];
                                nextRow[stepIdx] = !nextRow[stepIdx];
                                return { ...prev, [meta.id]: nextRow };
                              });
                            }}
                            className={`h-9 rounded-lg border transition-all ${
                              active
                                ? isNow
                                  ? 'bg-[#ff6675] border-white shadow-[0_0_12px_rgba(255,59,78,0.65)]'
                                  : 'bg-[#FF3B4E] border-[#ff6b79]'
                                : isNow
                                ? 'bg-white/15 border-white/40'
                                : isBeatAlt
                                ? 'bg-[#17171F] border-white/[0.08] hover:border-white/25'
                                : 'bg-[#09090B] border-white/[0.08] hover:border-white/25'
                            }`}
                          />
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Melodic Synth & Guided Keyboard Section */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-white flex items-center gap-2">
                  <Music className="h-4 w-4 text-[#FF5263]" />
                  <span>Sintetizador Melódico y Teclado Guiado</span>
                </h2>
                <p className="text-xs text-[#8E8E9B]">
                  Todas las teclas están afinadas en la escala seleccionada. Usa
                  clic o las teclas A–L de tu teclado.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={melodyInstrument}
                  onChange={(e) =>
                    setMelodyInstrument(e.target.value as MelodyInstrumentId)
                  }
                  aria-label="Instrumento melódico"
                  className="rounded-xl bg-[#09090B] border border-white/12 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3B4E]"
                >
                  {MELODY_INSTRUMENTS.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.label}
                    </option>
                  ))}
                </select>

                <select
                  value={melodyScale}
                  onChange={(e) => setMelodyScale(e.target.value as ScaleId)}
                  aria-label="Escala musical"
                  className="rounded-xl bg-[#09090B] border border-white/12 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3B4E]"
                >
                  {Object.values(SCALES).map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setRecordKeysToStep((v) => !v)}
                  className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    recordKeysToStep
                      ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/45 text-[#ff828e]'
                      : 'bg-[#09090B] border-white/10 text-[#9898A6] hover:text-white'
                  }`}
                >
                  {recordKeysToStep
                    ? 'Escribir notas en secuencia: Sí'
                    : 'Solo tocar en vivo'}
                </button>

                <button
                  type="button"
                  onClick={() => setMelodyMuted((m) => !m)}
                  className={`p-2 rounded-xl border transition-colors ${
                    melodyMuted
                      ? 'border-red-500/35 bg-red-500/15 text-red-300'
                      : 'border-white/10 bg-[#09090B] text-[#B3B3BE] hover:text-white'
                  }`}
                  title={melodyMuted ? 'Activar melodía' : 'Silenciar melodía'}
                >
                  {melodyMuted ? (
                    <VolumeX className="h-3.5 w-3.5" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* 16-Step Melody Lane */}
            <div className="space-y-2 overflow-x-auto pb-1">
              <div className="min-w-[680px]">
                <div className="flex items-center justify-between mb-2 text-[11px] text-[#8E8E9B]">
                  <span>
                    Secuencia melódica (haz clic en un paso para seleccionarlo y
                    toca una tecla abajo, o clic derecho/botón borrar):
                  </span>
                  <button
                    type="button"
                    onClick={() => setMelodySteps(Array(16).fill(null))}
                    className="text-[#FF5263] hover:underline whitespace-nowrap shrink-0"
                  >
                    Limpiar melodía
                  </button>
                </div>

                <div className="grid grid-cols-16 gap-1.5">
                  {melodySteps.map((noteIdx, stepIdx) => {
                    const isSelected = selectedMelodyStep === stepIdx;
                    const isNow = currentStep === stepIdx;
                    const noteLabel =
                      noteIdx !== null
                        ? activeScaleDef.noteNames[noteIdx] || 'Nota'
                        : '—';
                    return (
                      <button
                        key={stepIdx}
                        type="button"
                        onClick={() => {
                          if (isSelected && noteIdx !== null) {
                            setMelodySteps((prev) => {
                              const copy = [...prev];
                              copy[stepIdx] = null;
                              return copy;
                            });
                          } else {
                            setSelectedMelodyStep(stepIdx);
                          }
                        }}
                        title={
                          noteIdx !== null
                            ? `Paso ${stepIdx + 1}: ${noteLabel} (clic de nuevo para borrar)`
                            : `Seleccionar paso ${stepIdx + 1}`
                        }
                        className={`h-11 rounded-lg border text-[11px] font-[var(--font-mono)] tabular-nums flex flex-col items-center justify-center transition-all ${
                          noteIdx !== null
                            ? isNow
                              ? 'bg-[#FF3B4E] border-white text-white font-semibold'
                              : isSelected
                              ? 'bg-[#FF3B4E]/35 border-[#FF3B4E] text-white'
                              : 'bg-[#FF3B4E]/20 border-[#FF3B4E]/45 text-[#ffb3ba]'
                            : isSelected
                            ? 'bg-white/10 border-white/45 text-white'
                            : isNow
                            ? 'bg-white/12 border-white/25 text-white'
                            : 'bg-[#09090B] border-white/[0.08] text-[#636370] hover:border-white/25'
                        }`}
                      >
                        <span>{noteLabel}</span>
                        <span className="text-[9px] opacity-60">{stepIdx + 1}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Interactive Guided Keyboard */}
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
              {activeScaleDef.noteNames.map((name, idx) => {
                const active = activeKeyIdx === idx;
                return (
                  <button
                    key={name}
                    type="button"
                    onMouseDown={() => handlePlayScaleKey(idx)}
                    className={`h-20 rounded-xl border flex flex-col items-center justify-between py-2.5 px-2 transition-all select-none ${
                      active
                        ? 'bg-[#FF3B4E] border-white text-white translate-y-0.5 shadow-[0_0_16px_rgba(255,59,78,0.5)]'
                        : 'bg-[#17171D] hover:bg-[#1E1E26] border-white/12 text-white'
                    }`}
                  >
                    <span className="text-[10px] font-[var(--font-mono)] text-[#8E8E9B]">
                      {KEYBOARD_KEY_LABELS[idx]}
                    </span>
                    <span className="text-xs font-semibold">{name}</span>
                  </button>
                );
              })}
            </div>

            {/* Master Mix & Export Beat */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pt-3 border-t border-white/[0.07]">
              <div className="flex flex-wrap items-center gap-5">
                <label className="flex items-center gap-2 text-xs">
                  <span className="text-[#9898A6]">Melodía:</span>
                  <input
                    type="range"
                    min={0.1}
                    max={1.2}
                    step={0.05}
                    value={melodyVolume}
                    onChange={(e) => setMelodyVolume(parseFloat(e.target.value))}
                    className="w-20 accent-[#FF3B4E]"
                  />
                </label>

                <label className="flex items-center gap-2 text-xs">
                  <span className="text-[#9898A6]">Reverb:</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={beatReverbMix}
                    onChange={(e) => setBeatReverbMix(parseFloat(e.target.value))}
                    className="w-20 accent-[#FF3B4E]"
                  />
                </label>

                <label className="flex items-center gap-2 text-xs">
                  <span className="text-[#9898A6]">Maestro:</span>
                  <input
                    type="range"
                    min={0.2}
                    max={1.3}
                    step={0.05}
                    value={beatMasterVol}
                    onChange={(e) => setBeatMasterVol(parseFloat(e.target.value))}
                    className="w-20 accent-[#FF3B4E]"
                  />
                </label>

                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-[#9898A6]">Duración:</span>
                  {([2, 4, 8] as const).map((bars) => (
                    <button
                      key={bars}
                      type="button"
                      onClick={() => setExportBars(bars)}
                      className={`px-2.5 py-1 rounded-lg border font-[var(--font-mono)] tabular-nums transition-colors ${
                        exportBars === bars
                          ? 'bg-white/14 border-white/30 text-white'
                          : 'bg-[#09090B] border-white/10 text-[#8E8E9B] hover:text-white'
                      }`}
                    >
                      {bars}x
                    </button>
                  ))}
                  <span className="font-[var(--font-mono)] tabular-nums text-[#7E7E8B] ml-1">
                    (~{beatExportDurationSec}s)
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <input
                  type="text"
                  value={beatName}
                  onChange={(e) => setBeatName(e.target.value)}
                  placeholder="Nombre del beat…"
                  aria-label="Nombre del beat"
                  className="rounded-xl bg-[#09090B] border border-white/12 px-3.5 py-2 text-xs text-white placeholder:text-[#636370] focus:outline-none focus:border-[#FF3B4E] sm:w-52"
                />
                <button
                  type="button"
                  disabled={isExportingBeat}
                  onClick={() => handleExportBeat('download')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-white/12 bg-white/[0.05] hover:bg-white/10 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>
                    {isExportingBeat ? 'Generando…' : 'Descargar .WAV'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const scaleNotes = SCALES[melodyScale].midiNotes;
                    const notes: { midi: number; startBeat: number; durationBeats: number; velocity: number }[] = [];
                    melodySteps.forEach((noteIdx, step) => {
                      if (noteIdx === null || noteIdx === undefined) return;
                      const midi = scaleNotes[noteIdx];
                      if (midi !== undefined) {
                        notes.push({
                          midi,
                          startBeat: step * 0.25,
                          durationBeats: 0.25,
                          velocity: 0.85,
                        });
                      }
                    });
                    if (notes.length === 0) {
                      onNotify?.('error', 'No hay notas de melodía para exportar a MIDI.');
                      return;
                    }
                    const blob = encodeMidiFile(notes, bpm, beatName || 'Sonata Beat');
                    downloadBlobFile(blob, `${(beatName || 'sonata-beat').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.mid`);
                    onNotify?.('info', 'Melodía exportada en formato MIDI (.mid).');
                  }}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-white/12 bg-white/[0.05] hover:bg-white/10 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>.MID</span>
                </button>
                <button
                  type="button"
                  disabled={isExportingBeat}
                  onClick={() => handleExportBeat('local')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#09090B] hover:bg-[#E4E4EA] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <FolderPlus className="h-3.5 w-3.5 text-[#FF3B4E]" />
                  <span>Enviar a Música local</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
