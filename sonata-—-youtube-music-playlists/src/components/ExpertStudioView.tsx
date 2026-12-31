import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AudioWaveform,
  Copy,
  Disc3,
  Download,
  FolderOpen,
  FolderPlus,
  Layers,
  Mic,
  MicOff,
  Music,
  Pause,
  Piano,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Scissors,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  buildProgressionNotes,
  CHORD_PROGRESSIONS,
  downloadBlobFile,
  encodeMidiFile,
  ROOT_KEYS,
} from '../lib/instrumentsEngine';
import {
  createReverbImpulse,
  decodeAudioFromFile,
  decodeAudioFromUrl,
  DRUM_TRACKS,
  extractWaveformPeaks,
  ScaleId,
  SCALES,
  triggerDrumSound,
} from '../lib/audioStudio';
import {
  analyzeSongToBeat,
  generateInspiredBeatFromTrackMeta,
} from '../lib/beatTransform';
import {
  buildMasterBus,
  computeTimelineTotalDuration,
  connectDawTrackNodes,
  createClipFromFileOrUrl,
  createDawTrack,
  createDefaultMasterFx,
  createEmptyExpertPattern,
  createStarterExpertPatterns,
  CustomSampleSlot,
  deleteExpertProjectOffline,
  ExpertAudioClip,
  ExpertBeatTrackId,
  ExpertDawTrack,
  ExpertPattern,
  ExpertProjectState,
  ExpertProjectSummary,
  getClipEffectiveDuration,
  listExpertProjectsOffline,
  loadExpertProjectOffline,
  MasterBusNodes,
  MasterEffectsSettings,
  PianoRollNote,
  renderDawTimelineToWav,
  renderExpertArrangementToWav,
  resolveClipPlaybackBuffer,
  saveExpertProjectOffline,
  SYNTH_PRESETS,
  syncMasterBusLive,
  SynthPatch,
  triggerCustomSamplerBuffer,
  triggerExpertSynthNote,
  WaveformType,
} from '../lib/expertStudio';
import { formatFileSize, LocalTrack } from '../lib/localAudio';
import { recordStudioCreationEvent } from '../lib/localStore';
import { formatSeconds } from '../lib/youtube';
import { DjDeckView } from './DjDeckView';

interface ExpertStudioViewProps {
  localTracks: LocalTrack[];
  loadedPlaylistTracks?: { id: string; title: string; artist: string }[];
  initialTrack?: LocalTrack | null;
  onConsumeInitialTrack?: () => void;
  onAddToLocalLibrary: (track: LocalTrack, playImmediately?: boolean) => void;
  onPauseMainPlayer?: () => void;
  onNotify: (type: 'info' | 'error', text: string) => void;
}

type ExpertWorkspaceTab = 'daw' | 'beatmaker' | 'mastering' | 'dj';

const NOTE_NAMES_ES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

function midiLabel(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES_ES[midi % 12]}${octave}`;
}

function isBlackKey(midi: number): boolean {
  const pc = midi % 12;
  return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
}

export const ExpertStudioView: React.FC<ExpertStudioViewProps> = ({
  localTracks,
  loadedPlaylistTracks = [],
  initialTrack,
  onConsumeInitialTrack,
  onAddToLocalLibrary,
  onPauseMainPlayer,
  onNotify,
}) => {
  const [workspaceTab, setWorkspaceTab] = useState<ExpertWorkspaceTab>('daw');
  const [projectId, setProjectId] = useState<string>(
    () => `proj_${Date.now()}`
  );
  const [projectName, setProjectName] = useState('Proyecto Experto 1');
  const [bpm, setBpm] = useState(118);
  const [swing, setSwing] = useState(0.08);
  const [masterFx, setMasterFx] = useState<MasterEffectsSettings>(() =>
    createDefaultMasterFx()
  );

  // Saved offline projects modal/list
  const [savedProjects, setSavedProjects] = useState<ExpertProjectSummary[]>(
    []
  );
  const [showProjectsDrawer, setShowProjectsDrawer] = useState(false);
  const [isSavingProject, setIsSavingProject] = useState(false);

  // ==========================================
  // WORKSPACE 1: MULTITRACK DAW STATE
  // ==========================================
  const [tracks, setTracks] = useState<ExpertDawTrack[]>(() => [
    createDawTrack(1, 'Pista Principal'),
    createDawTrack(2, 'Voz / Grabación'),
  ]);
  const [selectedTrackId, setSelectedTrackId] = useState<string>(
    () => tracks[0]?.id || ''
  );
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [timelineZoomPxPerSec, setTimelineZoomPxPerSec] = useState(28);
  const [dawPlayheadSec, setDawPlayheadSec] = useState(0);
  const [isDawPlaying, setIsDawPlaying] = useState(false);
  const [selectedLocalToImport, setSelectedLocalToImport] = useState('');

  // Mic recording onto selected track
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [micRecSeconds, setMicRecSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micChunksRef = useRef<BlobPart[]>([]);
  const micTimerRef = useRef<number | null>(null);

  const trackFileInputRef = useRef<HTMLInputElement | null>(null);
  const sampleFileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSampleSlotRef = useRef<'sampler_1' | 'sampler_2'>('sampler_1');

  // ==========================================
  // WORKSPACE 2: PRO BEATMAKER & PIANO ROLL STATE
  // ==========================================
  const [patterns, setPatterns] = useState<ExpertPattern[]>(() =>
    createStarterExpertPatterns()
  );
  const [activePatternId, setActivePatternId] = useState<string>('pat_a');
  const [arrangementIds, setArrangementIds] = useState<string[]>([
    'pat_a',
    'pat_a',
    'pat_b',
    'pat_b',
  ]);
  const [playFullArrangement, setPlayFullArrangement] = useState(false);
  const [synthPatch, setSynthPatch] = useState<SynthPatch>(SYNTH_PRESETS[0]);
  const [selectedProgId, setSelectedProgId] = useState(CHORD_PROGRESSIONS[1].id);
  const [selectedProgRoot, setSelectedProgRoot] = useState(0);
  const [autoSavedAt, setAutoSavedAt] = useState<string>('');
  const [patternUndo, setPatternUndo] = useState<ExpertPattern[][]>([]);
  const [patternRedo, setPatternRedo] = useState<ExpertPattern[][]>([]);
  const lastPatternsJsonRef = useRef<string>('');
  const isUndoRedoApplyingRef = useRef(false);
  const [drumVolumes, setDrumVolumes] = useState<
    Record<ExpertBeatTrackId, number>
  >({
    kick: 0.95,
    snare: 0.88,
    clap: 0.8,
    hihat_closed: 0.72,
    hihat_open: 0.75,
    bass808: 0.92,
    sampler_1: 0.9,
    sampler_2: 0.9,
  });
  const [drumMuted, setDrumMuted] = useState<
    Record<ExpertBeatTrackId, boolean>
  >({
    kick: false,
    snare: false,
    clap: false,
    hihat_closed: false,
    hihat_open: false,
    bass808: false,
    sampler_1: false,
    sampler_2: false,
  });
  const [melodyVolume, setMelodyVolume] = useState(0.82);
  const [melodyMuted, setMelodyMuted] = useState(false);
  const [customSamples, setCustomSamples] = useState<
    Record<'sampler_1' | 'sampler_2', CustomSampleSlot>
  >({
    sampler_1: { id: 'sampler_1', name: 'Sample 1 (vacío)', buffer: null },
    sampler_2: { id: 'sampler_2', name: 'Sample 2 (vacío)', buffer: null },
  });

  // Piano roll editing helpers
  const [pianoOctaveBase, setPianoOctaveBase] = useState<number>(48); // C3 (48..71) or C4 (60..83)
  const [scaleHighlight, setScaleHighlight] = useState<ScaleId | 'chromatic'>(
    'c_min_pent'
  );
  const [brushVelocity, setBrushVelocity] = useState(0.85);
  const [brushNoteLength, setBrushNoteLength] = useState<1 | 2 | 3 | 4>(2);

  // Beatmaker playback state
  const [isBeatPlaying, setIsBeatPlaying] = useState(false);
  const [currentBeatStep, setCurrentBeatStep] = useState(-1);
  const [currentArrIndex, setCurrentArrIndex] = useState(0);

  // Web MIDI controller state
  const [midiConnected, setMidiConnected] = useState(false);
  const [midiDeviceName, setMidiDeviceName] = useState<string>('');
  const [midiRecordEnabled, setMidiRecordEnabled] = useState(true);
  const midiAccessRef = useRef<{ inputs: Iterable<{ onmidimessage: ((e: unknown) => void) | null; name?: string }> } | null>(null);
  const currentBeatStepRef = useRef(0);
  currentBeatStepRef.current = currentBeatStep >= 0 ? currentBeatStep : 0;
  const midiRecordRef = useRef(midiRecordEnabled);
  midiRecordRef.current = midiRecordEnabled;

  // Song-to-Beat Transformer state (0 quota, works offline or optional CORS audio URL)
  const [showSongToBeat, setShowSongToBeat] = useState(false);
  const [songDirectUrl, setSongDirectUrl] = useState('');
  const [isAnalyzingSong, setIsAnalyzingSong] = useState(false);
  const songToBeatFileInputRef = useRef<HTMLInputElement | null>(null);

  // Export state
  const [isExporting, setIsExporting] = useState(false);

  // ==========================================
  // LIVE AUDIO ENGINE + ANALYSER REFS
  // ==========================================
  const audioCtxRef = useRef<AudioContext | null>(null);
  const impulseRef = useRef<AudioBuffer | null>(null);
  const masterBusRef = useRef<MasterBusNodes | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);

  // DAW live nodes
  const dawSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const dawRafRef = useRef<number | null>(null);
  const dawPlayStartMetaRef = useRef<{
    ctxStart: number;
    timelineOffset: number;
    maxEnd: number;
  } | null>(null);

  // Beatmaker live scheduler refs
  const beatTimerRef = useRef<number | null>(null);
  const beatMelodyBusRef = useRef<GainNode | null>(null);
  const beatDrumBusRef = useRef<GainNode | null>(null);
  const nextStepTimeRef = useRef(0);
  const absStepRef = useRef(0);

  // Spectrum & meter canvas refs
  const spectrumCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const spectrumRafRef = useRef<number | null>(null);
  const [peakDb, setPeakDb] = useState<number>(-60);

  const liveBeatRef = useRef({
    bpm,
    swing,
    patterns,
    activePatternId,
    arrangementIds,
    playFullArrangement,
    synthPatch,
    drumVolumes,
    drumMuted,
    melodyVolume,
    melodyMuted,
    customSamples,
  });
  liveBeatRef.current = {
    bpm,
    swing,
    patterns,
    activePatternId,
    arrangementIds,
    playFullArrangement,
    synthPatch,
    drumVolumes,
    drumMuted,
    melodyVolume,
    melodyMuted,
    customSamples,
  };

  // Refresh saved projects list
  const refreshProjectsList = useCallback(async () => {
    const items = await listExpertProjectsOffline();
    setSavedProjects(items);
  }, []);

  useEffect(() => {
    refreshProjectsList();
  }, [refreshProjectsList]);

  // ==========================================
  // AUDIO CONTEXT INITIALIZATION & CLEANUP
  // ==========================================
  const ensureAudioGraph = useCallback(async () => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;

    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const impulse = createReverbImpulse(ctx, 2.2, 2.7);
      impulseRef.current = impulse;
      const masterBus = buildMasterBus(ctx, masterFx, bpm, impulse);
      masterBusRef.current = masterBus;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;
      analyserRef.current = analyser;

      masterBus.output.connect(analyser);
      analyser.connect(ctx.destination);

      const drumBus = ctx.createGain();
      drumBus.connect(masterBus.input);
      beatDrumBusRef.current = drumBus;

      const melodyBus = ctx.createGain();
      melodyBus.gain.value = melodyVolume;
      melodyBus.connect(masterBus.input);
      melodyBus.connect(masterBus.delaySendBus);
      beatMelodyBusRef.current = melodyBus;
    }

    if (audioCtxRef.current.state === 'suspended') {
      await audioCtxRef.current.resume();
    }

    return {
      ctx: audioCtxRef.current,
      masterBus: masterBusRef.current!,
      analyser: analyserRef.current!,
    };
  }, [masterFx, bpm, melodyVolume]);

  // Sync live Master FX parameters continuously
  useEffect(() => {
    if (audioCtxRef.current && masterBusRef.current) {
      syncMasterBusLive(audioCtxRef.current, masterBusRef.current, masterFx, bpm);
    }
    if (audioCtxRef.current && beatMelodyBusRef.current) {
      beatMelodyBusRef.current.gain.setTargetAtTime(
        melodyVolume,
        audioCtxRef.current.currentTime,
        0.02
      );
    }
  }, [masterFx, bpm, melodyVolume]);

  const stopDawPlayback = useCallback(() => {
    if (dawRafRef.current !== null) {
      cancelAnimationFrame(dawRafRef.current);
      dawRafRef.current = null;
    }
    for (const s of dawSourcesRef.current) {
      try {
        s.stop();
        s.disconnect();
      } catch {
        // ignore
      }
    }
    dawSourcesRef.current = [];
    dawPlayStartMetaRef.current = null;
    setIsDawPlaying(false);
  }, []);

  const stopBeatPlayback = useCallback(() => {
    if (beatTimerRef.current !== null) {
      window.clearInterval(beatTimerRef.current);
      beatTimerRef.current = null;
    }
    setIsBeatPlaying(false);
    setCurrentBeatStep(-1);
    setCurrentArrIndex(0);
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
      stopDawPlayback();
      stopBeatPlayback();
      stopMicRecording();
      if (midiAccessRef.current) {
        for (const input of midiAccessRef.current.inputs) {
          input.onmidimessage = null;
        }
        midiAccessRef.current = null;
      }
      if (spectrumRafRef.current !== null) {
        cancelAnimationFrame(spectrumRafRef.current);
      }
      try {
        masterBusRef.current?.lfo.stop();
      } catch {
        // ignore
      }
      audioCtxRef.current?.close().catch(() => {});
    };
  }, [stopDawPlayback, stopBeatPlayback, stopMicRecording]);

  // Real-time FFT Spectrum & Peak Meter loop when active
  useEffect(() => {
    const drawLoop = () => {
      const canvas = spectrumCanvasRef.current;
      const analyser = analyserRef.current;
      if (canvas && analyser && (isDawPlaying || isBeatPlaying)) {
        const dpr = window.devicePixelRatio || 1;
        const w = canvas.clientWidth || 320;
        const h = canvas.clientHeight || 64;
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }
        const ctx2d = canvas.getContext('2d');
        if (ctx2d) {
          const bins = new Uint8Array(analyser.frequencyBinCount);
          analyser.getByteFrequencyData(bins);
          const timeDomain = new Float32Array(analyser.fftSize);
          analyser.getFloatTimeDomainData(timeDomain);

          let peak = 0;
          for (let i = 0; i < timeDomain.length; i++) {
            const abs = Math.abs(timeDomain[i]);
            if (abs > peak) peak = abs;
          }
          const db = peak > 0.0001 ? Math.max(-60, Math.round(20 * Math.log10(peak))) : -60;
          setPeakDb(db);

          ctx2d.save();
          ctx2d.scale(dpr, dpr);
          ctx2d.clearRect(0, 0, w, h);

          const barCount = Math.min(48, bins.length);
          const barW = w / barCount;
          for (let i = 0; i < barCount; i++) {
            const norm = bins[i] / 255;
            const barH = Math.max(2, norm * (h - 6));
            ctx2d.fillStyle = norm > 0.82 ? '#FF3B4E' : 'rgba(244,244,246,0.68)';
            ctx2d.fillRect(i * barW + 1, h - barH, Math.max(1.5, barW - 2), barH);
          }
          ctx2d.restore();
        }
      } else {
        setPeakDb(-60);
      }

      if (isDawPlaying || isBeatPlaying) {
        spectrumRafRef.current = requestAnimationFrame(drawLoop);
      }
    };

    if (isDawPlaying || isBeatPlaying) {
      spectrumRafRef.current = requestAnimationFrame(drawLoop);
    }
    return () => {
      if (spectrumRafRef.current !== null) {
        cancelAnimationFrame(spectrumRafRef.current);
        spectrumRafRef.current = null;
      }
    };
  }, [isDawPlaying, isBeatPlaying]);

  // ==========================================
  // IMPORT INITIAL TRACK FROM LOCAL LIBRARY
  // ==========================================
  useEffect(() => {
    if (!initialTrack) return;
    let cancelled = false;
    (async () => {
      try {
        const clip = await createClipFromFileOrUrl({
          url: initialTrack.objectUrl,
          name: initialTrack.title,
          startTimeSec: 0,
        });
        if (cancelled) return;
        setWorkspaceTab('daw');
        setTracks((prev) => {
          const target = prev[0] || createDawTrack(1, 'Pista Principal');
          const updatedTarget: ExpertDawTrack = {
            ...target,
            clips: [...target.clips, clip],
          };
          setSelectedTrackId(updatedTarget.id);
          setSelectedClipId(clip.id);
          return prev.length > 0
            ? [updatedTarget, ...prev.slice(1)]
            : [updatedTarget];
        });
      } catch {
        onNotify('error', `No se pudo cargar «${initialTrack.title}» en DAW.`);
      } finally {
        onConsumeInitialTrack?.();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialTrack, onConsumeInitialTrack, onNotify]);

  // ==========================================
  // DAW TIMELINE ACTIONS & PLAYBACK
  // ==========================================
  const selectedTrack = useMemo(
    () => tracks.find((t) => t.id === selectedTrackId) || tracks[0] || null,
    [tracks, selectedTrackId]
  );

  const selectedClip = useMemo(() => {
    if (!selectedClipId) return null;
    for (const tr of tracks) {
      const found = tr.clips.find((c) => c.id === selectedClipId);
      if (found) return { track: tr, clip: found };
    }
    return null;
  }, [tracks, selectedClipId]);

  const timelineTotalSec = useMemo(
    () => Math.max(16, computeTimelineTotalDuration(tracks) + 4),
    [tracks]
  );

  const updateTrack = (trackId: string, updater: (t: ExpertDawTrack) => ExpertDawTrack) => {
    setTracks((prev) => prev.map((t) => (t.id === trackId ? updater(t) : t)));
  };

  const updateClip = (
    trackId: string,
    clipId: string,
    updater: (c: ExpertAudioClip) => ExpertAudioClip
  ) => {
    updateTrack(trackId, (tr) => ({
      ...tr,
      clips: tr.clips.map((c) => (c.id === clipId ? updater(c) : c)),
    }));
  };

  const handleAddClipToSelectedTrack = async (file?: File, localTrack?: LocalTrack) => {
    if (!selectedTrack) return;
    try {
      const clip = localTrack
        ? await createClipFromFileOrUrl({
            url: localTrack.objectUrl,
            name: localTrack.title,
            startTimeSec: dawPlayheadSec,
          })
        : file
        ? await createClipFromFileOrUrl({
            file,
            name: file.name.replace(/\.[^/.]+$/, ''),
            startTimeSec: dawPlayheadSec,
          })
        : null;
      if (!clip) return;
      updateTrack(selectedTrack.id, (tr) => ({
        ...tr,
        clips: [...tr.clips, clip],
      }));
      setSelectedClipId(clip.id);
      onNotify('info', `Clip «${clip.name}» añadido a ${selectedTrack.name}.`);
    } catch {
      onNotify('error', 'No se pudo decodificar este archivo de audio.');
    }
  };

  const handleSplitSelectedClip = () => {
    if (!selectedClip) return;
    const { track, clip } = selectedClip;
    const clipStart = clip.startTimeSec;
    const clipEnd = clipStart + getClipEffectiveDuration(clip);
    if (dawPlayheadSec <= clipStart + 0.08 || dawPlayheadSec >= clipEnd - 0.08) {
      onNotify(
        'error',
        'Coloca el cursor dentro del clip seleccionado para dividirlo.'
      );
      return;
    }

    const leftEffectiveDur = dawPlayheadSec - clipStart;
    const leftSourceDur = leftEffectiveDur * clip.playbackRate;
    const rightSourceDur = Math.max(0.05, clip.durationSec - leftSourceDur);

    const leftClip: ExpertAudioClip = {
      ...clip,
      durationSec: leftSourceDur,
      fadeOutSec: 0,
    };
    const rightClip: ExpertAudioClip = {
      ...clip,
      id: `clip_${Date.now()}_split`,
      name: `${clip.name} (2)`,
      startTimeSec: dawPlayheadSec,
      offsetSec: clip.offsetSec + leftSourceDur,
      durationSec: rightSourceDur,
      fadeInSec: 0,
    };

    updateTrack(track.id, (tr) => ({
      ...tr,
      clips: tr.clips.flatMap((c) => (c.id === clip.id ? [leftClip, rightClip] : [c])),
    }));
    setSelectedClipId(rightClip.id);
    onNotify('info', 'Clip dividido exactamente en el cursor.');
  };

  const handleDuplicateSelectedClip = () => {
    if (!selectedClip) return;
    const { track, clip } = selectedClip;
    const copy: ExpertAudioClip = {
      ...clip,
      id: `clip_${Date.now()}_dup`,
      name: `${clip.name} (copia)`,
      startTimeSec: clip.startTimeSec + getClipEffectiveDuration(clip),
    };
    updateTrack(track.id, (tr) => ({
      ...tr,
      clips: [...tr.clips, copy],
    }));
    setSelectedClipId(copy.id);
  };

  const handleToggleMicRecordToTrack = async () => {
    if (isRecordingMic) {
      stopMicRecording();
      return;
    }
    if (!selectedTrack) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onNotify('error', 'Este navegador no soporta grabación de micrófono.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      micChunksRef.current = [];
      const rec = new MediaRecorder(stream);
      mediaRecorderRef.current = rec;
      const startAtSec = dawPlayheadSec;
      const targetTrackId = selectedTrack.id;

      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) micChunksRef.current.push(ev.data);
      };

      rec.onstop = async () => {
        const blob = new Blob(micChunksRef.current, {
          type: rec.mimeType || 'audio/webm',
        });
        micChunksRef.current = [];
        try {
          const arr = await blob.arrayBuffer();
          const { ctx } = await ensureAudioGraph();
          const decoded = await ctx.decodeAudioData(arr);
          const newClip: ExpertAudioClip = {
            id: `clip_mic_${Date.now()}`,
            name: `Voz (${decoded.duration.toFixed(1)}s)`,
            buffer: decoded,
            peaks: extractWaveformPeaks(decoded, 140),
            startTimeSec: startAtSec,
            offsetSec: 0,
            durationSec: decoded.duration,
            fadeInSec: 0.03,
            fadeOutSec: 0.05,
            playbackRate: 1,
            semitones: 0,
            gain: 1.1,
          };
          updateTrack(targetTrackId, (tr) => ({
            ...tr,
            clips: [...tr.clips, newClip],
          }));
          setSelectedClipId(newClip.id);
          onNotify('info', 'Toma de micrófono agregada a la línea de tiempo.');
        } catch {
          onNotify('error', 'No se pudo decodificar la toma de micrófono.');
        }
      };

      rec.start();
      setIsRecordingMic(true);
      setMicRecSeconds(0);
      micTimerRef.current = window.setInterval(() => {
        setMicRecSeconds((s) => s + 1);
      }, 1000);
    } catch {
      onNotify('error', 'Permiso de micrófono denegado o no disponible.');
    }
  };

  const handleToggleDawPlay = async () => {
    if (isDawPlaying) {
      stopDawPlayback();
      return;
    }
    const anySolo = tracks.some((t) => t.solo);
    const activeTracks = tracks.filter(
      (t) => !t.muted && (!anySolo || t.solo) && t.clips.length > 0
    );
    const maxEnd = computeTimelineTotalDuration(activeTracks);
    if (maxEnd <= 0.05) {
      onNotify('error', 'Agrega al menos un clip en una pista activa para reproducir.');
      return;
    }

    onPauseMainPlayer?.();
    stopBeatPlayback();
    stopDawPlayback();

    const { ctx, masterBus } = await ensureAudioGraph();
    const startFrom = dawPlayheadSec >= maxEnd - 0.1 ? 0 : dawPlayheadSec;
    const baseTime = ctx.currentTime + 0.04;
    const scheduledSources: AudioBufferSourceNode[] = [];

    for (const track of activeTracks) {
      const trackIn = connectDawTrackNodes(ctx, track, masterBus);

      for (const clip of track.clips) {
        const clipStart = clip.startTimeSec;
        const clipEffDur = getClipEffectiveDuration(clip);
        const clipEnd = clipStart + clipEffDur;
        if (clipEnd <= startFrom) continue;

        const resolved = resolveClipPlaybackBuffer(clip);
        const src = ctx.createBufferSource();
        src.buffer = resolved.buffer;
        src.playbackRate.value = resolved.effectivePlaybackRate;

        const clipGain = ctx.createGain();
        const skipOutputSec = Math.max(0, startFrom - clipStart);
        const when = baseTime + Math.max(0, clipStart - startFrom);
        const remainingOutputDur = Math.max(0.02, clipEffDur - skipOutputSec);
        const offsetInResolved =
          resolved.effectiveOffsetSec +
          skipOutputSec * resolved.effectivePlaybackRate;
        const lengthInResolved =
          remainingOutputDur * resolved.effectivePlaybackRate;

        // Envelope
        clipGain.gain.setValueAtTime(clip.gain, when);
        if (clip.fadeInSec > 0.01 && skipOutputSec < clip.fadeInSec) {
          clipGain.gain.setValueAtTime(0.001, when);
          clipGain.gain.linearRampToValueAtTime(
            clip.gain,
            when + (clip.fadeInSec - skipOutputSec)
          );
        }
        if (clip.fadeOutSec > 0.01 && remainingOutputDur > 0.05) {
          const foDur = Math.min(clip.fadeOutSec, remainingOutputDur * 0.5);
          clipGain.gain.setValueAtTime(
            clip.gain,
            when + remainingOutputDur - foDur
          );
          clipGain.gain.linearRampToValueAtTime(0.0005, when + remainingOutputDur);
        }

        src.connect(clipGain);
        clipGain.connect(trackIn);

        const safeOff = Math.max(
          0,
          Math.min(offsetInResolved, resolved.buffer.duration - 0.02)
        );
        const safeLen = Math.max(
          0.02,
          Math.min(lengthInResolved, resolved.buffer.duration - safeOff)
        );
        src.start(when, safeOff, safeLen);
        scheduledSources.push(src);
      }
    }

    dawSourcesRef.current = scheduledSources;
    dawPlayStartMetaRef.current = {
      ctxStart: baseTime,
      timelineOffset: startFrom,
      maxEnd,
    };
    setIsDawPlaying(true);

    const tick = () => {
      const meta = dawPlayStartMetaRef.current;
      const activeCtx = audioCtxRef.current;
      if (!meta || !activeCtx) return;
      const elapsed = Math.max(0, activeCtx.currentTime - meta.ctxStart);
      const pos = meta.timelineOffset + elapsed;
      if (pos >= meta.maxEnd) {
        stopDawPlayback();
        setDawPlayheadSec(0);
        return;
      }
      setDawPlayheadSec(pos);
      dawRafRef.current = requestAnimationFrame(tick);
    };
    dawRafRef.current = requestAnimationFrame(tick);
  };

  // ==========================================
  // BEATMAKER PRO SCHEDULER & ACTIONS
  // ==========================================
  const activePattern = useMemo(
    () => patterns.find((p) => p.id === activePatternId) || patterns[0],
    [patterns, activePatternId]
  );

  // Silent autosave draft & undo history tracking for patterns/Piano Roll
  useEffect(() => {
    const serialized = JSON.stringify(patterns);
    if (!lastPatternsJsonRef.current) {
      lastPatternsJsonRef.current = serialized;
      return;
    }
    if (serialized === lastPatternsJsonRef.current) return;

    if (!isUndoRedoApplyingRef.current) {
      try {
        const previousSnapshot = JSON.parse(lastPatternsJsonRef.current) as ExpertPattern[];
        setPatternUndo((prev) => [...prev.slice(-19), previousSnapshot]);
        setPatternRedo([]);
      } catch {
        // ignore snapshot error
      }
    }
    isUndoRedoApplyingRef.current = false;
    lastPatternsJsonRef.current = serialized;

    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          'sonata_expert_autosave_v1',
          JSON.stringify({ projectName, bpm, swing, patterns, updatedAt: Date.now() })
        );
        const now = new Date();
        setAutoSavedAt(
          `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
        );
      } catch {
        // ignore storage quota errors
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [patterns, projectName, bpm, swing]);

  const handleUndoPattern = useCallback(() => {
    if (patternUndo.length === 0) return;
    const prev = patternUndo[patternUndo.length - 1];
    isUndoRedoApplyingRef.current = true;
    setPatternUndo((stack) => stack.slice(0, -1));
    setPatternRedo((stack) => [...stack, patterns]);
    setPatterns(prev);
    onNotify?.('info', 'Cambio deshecho.');
  }, [patternUndo, patterns, onNotify]);

  const handleRedoPattern = useCallback(() => {
    if (patternRedo.length === 0) return;
    const next = patternRedo[patternRedo.length - 1];
    isUndoRedoApplyingRef.current = true;
    setPatternRedo((stack) => stack.slice(0, -1));
    setPatternUndo((stack) => [...stack, patterns]);
    setPatterns(next);
    onNotify?.('info', 'Cambio rehecho.');
  }, [patternRedo, patterns, onNotify]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedoPattern();
        else handleUndoPattern();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndoPattern, handleRedoPattern]);

  const updateActivePattern = useCallback(
    (updater: (p: ExpertPattern) => ExpertPattern) => {
      setPatterns((prev) =>
        prev.map((p) => (p.id === activePattern.id ? updater(p) : p))
      );
    },
    [activePattern.id]
  );

  const handleToggleBeatPlayback = async () => {
    if (isBeatPlaying) {
      stopBeatPlayback();
      return;
    }

    onPauseMainPlayer?.();
    stopDawPlayback();

    const { ctx } = await ensureAudioGraph();
    absStepRef.current = 0;
    nextStepTimeRef.current = ctx.currentTime + 0.05;
    setIsBeatPlaying(true);

    beatTimerRef.current = window.setInterval(() => {
      const activeCtx = audioCtxRef.current;
      const drumBus = beatDrumBusRef.current;
      const melodyBus = beatMelodyBusRef.current;
      if (!activeCtx || !drumBus || !melodyBus) return;

      const st = liveBeatRef.current;
      const stepDur = 60 / st.bpm / 4;

      const seqList = st.playFullArrangement
        ? st.arrangementIds
            .map((id) => st.patterns.find((p) => p.id === id))
            .filter((p): p is ExpertPattern => Boolean(p))
        : [
            st.patterns.find((p) => p.id === st.activePatternId) ||
              st.patterns[0],
          ];

      if (seqList.length === 0) return;

      // Build total step index lookup
      const totalSeqSteps = seqList.reduce((acc, p) => acc + p.lengthSteps, 0);

      while (nextStepTimeRef.current < activeCtx.currentTime + 0.12) {
        const globalPos = absStepRef.current % Math.max(1, totalSeqSteps);
        let cursor = globalPos;
        let arrIdx = 0;
        let pat = seqList[0];
        for (let i = 0; i < seqList.length; i++) {
          if (cursor < seqList[i].lengthSteps) {
            arrIdx = i;
            pat = seqList[i];
            break;
          }
          cursor -= seqList[i].lengthSteps;
        }

        const localStep = cursor;
        const swingOffset = localStep % 2 === 1 ? stepDur * st.swing : 0;
        const exactTime = nextStepTimeRef.current + swingOffset;

        for (const meta of DRUM_TRACKS) {
          if (st.drumMuted[meta.id]) continue;
          const cell = pat.drums[meta.id]?.[localStep];
          if (cell?.active) {
            triggerDrumSound(
              activeCtx,
              drumBus,
              meta.id,
              exactTime,
              (st.drumVolumes[meta.id] ?? 0.85) * cell.velocity
            );
          }
        }

        for (const smpId of ['sampler_1', 'sampler_2'] as const) {
          if (st.drumMuted[smpId]) continue;
          const cell = pat.drums[smpId]?.[localStep];
          if (cell?.active && st.customSamples[smpId]?.buffer) {
            triggerCustomSamplerBuffer(
              activeCtx,
              drumBus,
              st.customSamples[smpId].buffer,
              exactTime,
              (st.drumVolumes[smpId] ?? 0.9) * cell.velocity
            );
          }
        }

        if (!st.melodyMuted) {
          for (const note of pat.notes) {
            if (note.step === localStep) {
              triggerExpertSynthNote(
                activeCtx,
                melodyBus,
                st.synthPatch,
                note.midi,
                exactTime,
                Math.max(0.08, note.lengthSteps * stepDur * 0.94),
                note.velocity
              );
            }
          }
        }

        const delayMs = Math.max(0, (exactTime - activeCtx.currentTime) * 1000);
        window.setTimeout(() => {
          if (beatTimerRef.current !== null) {
            setCurrentBeatStep(localStep);
            setCurrentArrIndex(arrIdx);
          }
        }, delayMs);

        nextStepTimeRef.current += stepDur;
        absStepRef.current += 1;
      }
    }, 25);
  };

  const handleAuditionMidiNote = useCallback(
    async (midi: number, velocityOverride?: number) => {
      const { ctx } = await ensureAudioGraph();
      if (!beatMelodyBusRef.current) return;
      triggerExpertSynthNote(
        ctx,
        beatMelodyBusRef.current,
        liveBeatRef.current.synthPatch,
        midi,
        ctx.currentTime + 0.005,
        0.34,
        velocityOverride ?? brushVelocity
      );
    },
    [ensureAudioGraph, brushVelocity]
  );

  // Web MIDI API Live Keyboard + Pattern Recording
  const handleToggleMidi = async () => {
    if (midiConnected) {
      if (midiAccessRef.current) {
        for (const input of midiAccessRef.current.inputs) {
          input.onmidimessage = null;
        }
        midiAccessRef.current = null;
      }
      setMidiConnected(false);
      setMidiDeviceName('');
      onNotify('info', 'Controlador MIDI desconectado.');
      return;
    }

    const nav = navigator as Navigator & {
      requestMIDIAccess?: () => Promise<{
        inputs: {
          size: number;
          values: () => Iterable<{
            name?: string;
            onmidimessage: ((ev: { data: Uint8Array }) => void) | null;
          }>;
        };
      }>;
    };

    if (!nav.requestMIDIAccess) {
      onNotify(
        'error',
        'Este navegador no soporta Web MIDI API (usa Chrome o Edge en PC/Android).'
      );
      return;
    }

    try {
      const access = await nav.requestMIDIAccess();
      const inputs = Array.from(access.inputs.values());
      if (inputs.length === 0) {
        onNotify(
          'error',
          'No se detectó ningún teclado MIDI conectado por USB o Bluetooth.'
        );
        return;
      }

      for (const input of inputs) {
        input.onmidimessage = (event) => {
          const data = event.data;
          if (!data || data.length < 3) return;
          const cmd = data[0] & 0xf0;
          const midi = data[1];
          const vel = data[2];
          if (cmd === 0x90 && vel > 0) {
            const normVel = Math.max(0.25, Math.min(1, vel / 127));
            handleAuditionMidiNote(midi, normVel);
            if (midiRecordRef.current) {
              const targetStep = currentBeatStepRef.current;
              setPatterns((prev) =>
                prev.map((p) => {
                  if (p.id !== liveBeatRef.current.activePatternId) return p;
                  const clampedStep = targetStep % p.lengthSteps;
                  const exists = p.notes.some(
                    (n) => n.step === clampedStep && n.midi === midi
                  );
                  if (exists) return p;
                  const nextNote: PianoRollNote = {
                    id: `midi_${Date.now()}_${midi}_${clampedStep}`,
                    midi,
                    step: clampedStep,
                    lengthSteps: 2,
                    velocity: normVel,
                  };
                  return { ...p, notes: [...p.notes, nextNote] };
                })
              );
            }
          }
        };
      }

      midiAccessRef.current = {
        inputs: inputs as unknown as Iterable<{
          onmidimessage: ((e: unknown) => void) | null;
          name?: string;
        }>,
      };
      setMidiConnected(true);
      setMidiDeviceName(inputs[0]?.name || 'Teclado MIDI');
      onNotify(
        'info',
        `MIDI conectado: «${inputs[0]?.name || 'Controlador'}». Toca para escuchar o grabar notas.`
      );
    } catch {
      onNotify('error', 'No se pudo acceder a los dispositivos MIDI.');
    }
  };

  // Song-to-Beat Transformer handlers (0 quota)
  const applyAnalyzedSongResult = (
    buffer: AudioBuffer,
    title: string
  ) => {
    const res = analyzeSongToBeat(buffer, title);
    setBpm(res.detectedBpm);
    setSynthPatch(SYNTH_PRESETS[res.synthPresetIndex] || SYNTH_PRESETS[0]);

    if (res.chops.length >= 2) {
      setCustomSamples({
        sampler_1: {
          id: 'sampler_1',
          name: res.chops[0].name,
          buffer: res.chops[0].buffer,
        },
        sampler_2: {
          id: 'sampler_2',
          name: res.chops[1].name,
          buffer: res.chops[1].buffer,
        },
      });
    }

    setPatterns((prev) => [...prev, res.pattern]);
    setActivePatternId(res.pattern.id);
    setArrangementIds((prev) => [...prev, res.pattern.id]);

    // Add sequenced 8-chop remix track to DAW timeline too
    const chopTrack: ExpertDawTrack = {
      ...createDawTrack(tracks.length + 1, `Chops · ${title.slice(0, 14)}`),
      clips: res.dawClips,
    };
    setTracks((prev) => [...prev, chopTrack]);
    setShowSongToBeat(false);

    onNotify(
      'info',
      `Beat creado desde «${title}» (${res.detectedBpm} BPM · ${res.styleLabel}) con 8 cortes en Sampler/DAW.`
    );
  };

  const handleSongToBeatFromFile = async (file?: File) => {
    if (!file) return;
    setIsAnalyzingSong(true);
    try {
      const buf = await decodeAudioFromFile(file);
      const base = file.name.replace(/\.[^/.]+$/, '').trim() || 'Canción';
      applyAnalyzedSongResult(buf, base);
    } catch {
      onNotify('error', 'No se pudo analizar este archivo de audio.');
    } finally {
      setIsAnalyzingSong(false);
    }
  };

  const handleSongToBeatFromLocal = async (track: LocalTrack) => {
    setIsAnalyzingSong(true);
    try {
      const buf = await decodeAudioFromUrl(track.objectUrl);
      applyAnalyzedSongResult(buf, track.title);
    } catch {
      onNotify('error', `No se pudo leer «${track.title}».`);
    } finally {
      setIsAnalyzingSong(false);
    }
  };

  const handleSongToBeatFromUrl = async () => {
    const url = songDirectUrl.trim();
    if (!url) return;
    if (/youtube\.com|youtu\.be|spotify\.com/i.test(url)) {
      onNotify(
        'error',
        'Los enlaces de YouTube o Spotify no permiten descargar audio directo. Usa el selector de «Inspirado en tu playlist» abajo o un archivo/URL .mp3/.wav público.'
      );
      return;
    }
    setIsAnalyzingSong(true);
    try {
      const buf = await decodeAudioFromUrl(url);
      const rawName = url.split('/').pop()?.split('?')[0]?.replace(/\.[^/.]+$/, '') || 'Audio web';
      applyAnalyzedSongResult(buf, rawName);
      setSongDirectUrl('');
    } catch {
      onNotify(
        'error',
        'No se pudo descargar ese audio (puede bloquear CORS o no ser un enlace directo .mp3/.wav).'
      );
    } finally {
      setIsAnalyzingSong(false);
    }
  };

  const handleSongToBeatInspiredPlaylist = (plTrack: {
    id: string;
    title: string;
    artist: string;
  }) => {
    const res = generateInspiredBeatFromTrackMeta(plTrack.title, plTrack.artist);
    setBpm(res.bpm);
    setSynthPatch(SYNTH_PRESETS[res.synthPresetIndex] || SYNTH_PRESETS[0]);
    setPatterns((prev) => [...prev, res.pattern]);
    setActivePatternId(res.pattern.id);
    setArrangementIds((prev) => [...prev, res.pattern.id]);
    setShowSongToBeat(false);
    onNotify(
      'info',
      `Beat estilo «${res.styleLabel}» (${res.bpm} BPM) creado inspirándose en «${plTrack.title}» (0 pts).`
    );
  };

  const handleSendBeatToDawTimeline = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const { buffer, durationSec } = await renderExpertArrangementToWav({
        bpm,
        swing,
        patterns,
        arrangementIds: playFullArrangement
          ? arrangementIds
          : [activePattern.id],
        synthPatch,
        masterFx: { ...masterFx, normalizeOnExport: false },
        drumVolumes,
        drumMuted,
        melodyVolume,
        melodyMuted,
        customSamples,
      });

      const clipName = playFullArrangement
        ? `${projectName} (Arreglo Beat)`
        : activePattern.name;

      const newClip: ExpertAudioClip = {
        id: `clip_beat_${Date.now()}`,
        name: clipName,
        buffer,
        peaks: extractWaveformPeaks(buffer, 140),
        startTimeSec: dawPlayheadSec,
        offsetSec: 0,
        durationSec: buffer.duration,
        fadeInSec: 0,
        fadeOutSec: 0,
        playbackRate: 1,
        semitones: 0,
        gain: 1,
      };

      const target = selectedTrack || tracks[0];
      if (target) {
        updateTrack(target.id, (tr) => ({
          ...tr,
          clips: [...tr.clips, newClip],
        }));
        setSelectedClipId(newClip.id);
      }
      setWorkspaceTab('daw');
      onNotify(
        'info',
        `Beat (${durationSec}s) renderizado como clip en «${target?.name}».`
      );
    } catch {
      onNotify('error', 'No se pudo convertir el beat en clip para el DAW.');
    } finally {
      setIsExporting(false);
    }
  };

  // ==========================================
  // PROJECT SAVE / LOAD & PRO EXPORTS
  // ==========================================
  const handleSaveProjectOffline = async () => {
    setIsSavingProject(true);
    try {
      const state: ExpertProjectState = {
        id: projectId,
        name: projectName.trim() || 'Proyecto Experto',
        bpm,
        swing,
        masterFx,
        tracks,
        patterns,
        arrangementIds,
        synthPatch,
        drumVolumes,
        drumMuted,
        melodyVolume,
        melodyMuted,
        customSamples,
      };
      await saveExpertProjectOffline(state);
      await refreshProjectsList();
      onNotify('info', `Proyecto «${state.name}» guardado offline en tu navegador.`);
    } catch {
      onNotify('error', 'No se pudo guardar el proyecto en IndexedDB.');
    } finally {
      setIsSavingProject(false);
    }
  };

  const handleLoadProjectOffline = async (id: string) => {
    stopDawPlayback();
    stopBeatPlayback();
    const loaded = await loadExpertProjectOffline(id);
    if (!loaded) {
      onNotify('error', 'No se pudo abrir el proyecto guardado.');
      return;
    }
    setProjectId(loaded.id);
    setProjectName(loaded.name);
    setBpm(loaded.bpm);
    setSwing(loaded.swing);
    setMasterFx(loaded.masterFx);
    setTracks(loaded.tracks);
    setSelectedTrackId(loaded.tracks[0]?.id || '');
    setSelectedClipId(loaded.tracks[0]?.clips[0]?.id || null);
    setPatterns(loaded.patterns);
    setActivePatternId(loaded.patterns[0]?.id || '');
    setArrangementIds(loaded.arrangementIds);
    setSynthPatch(loaded.synthPatch);
    setDrumVolumes(loaded.drumVolumes);
    setDrumMuted(loaded.drumMuted);
    setMelodyVolume(loaded.melodyVolume);
    setMelodyMuted(loaded.melodyMuted);
    setCustomSamples(loaded.customSamples);
    setShowProjectsDrawer(false);
    onNotify('info', `Proyecto «${loaded.name}» cargado.`);
  };

  const triggerWavDownload = (blob: Blob, filenameBase: string) => {
    const safe =
      filenameBase.replace(/[\\/:*?"<>|]/g, '').trim() || 'sonata-master';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safe}.wav`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleExportMaster = async (
    source: 'daw' | 'beat',
    dest: 'download' | 'local'
  ) => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const res =
        source === 'daw'
          ? await renderDawTimelineToWav({ tracks, masterFx, bpm })
          : await renderExpertArrangementToWav({
              bpm,
              swing,
              patterns,
              arrangementIds: playFullArrangement
                ? arrangementIds
                : [activePattern.id],
              synthPatch,
              masterFx,
              drumVolumes,
              drumMuted,
              melodyVolume,
              melodyMuted,
              customSamples,
            });

      const title =
        source === 'daw'
          ? `${projectName || 'Sonata Master'} (Mix)`
          : `${projectName || 'Sonata Beat'} (Pro)`;

      if (dest === 'download') {
        triggerWavDownload(res.blob, title);
        recordStudioCreationEvent();
        onNotify(
          'info',
          `Master «${title}.wav» (${formatFileSize(res.blob.size)}) exportado.`
        );
      } else {
        const objectUrl = URL.createObjectURL(res.blob);
        const newTrack: LocalTrack = {
          id: `studio_expert_${Date.now()}`,
          title,
          artist: `Sonata Estudio Pro · ${bpm} BPM`,
          folderName: 'Estudio Experto',
          fileName: `${title}.wav`,
          fileSizeBytes: res.blob.size,
          durationSeconds: res.durationSec,
          durationFormatted: formatSeconds(res.durationSec),
          objectUrl,
          bpm,
        };
        stopDawPlayback();
        stopBeatPlayback();
        recordStudioCreationEvent();
        onAddToLocalLibrary(newTrack, true);
        onNotify('info', `«${title}» enviado a Música local y reproduciéndose.`);
      }
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'No se pudo exportar la mezcla.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportStems = async (source: 'daw' | 'beat') => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      if (source === 'daw') {
        const activeTracks = tracks.filter((t) => !t.muted && t.clips.length > 0);
        if (activeTracks.length === 0) {
          throw new Error('No hay pistas activas con clips para exportar Stems.');
        }
        for (const tr of activeTracks) {
          const res = await renderDawTimelineToWav({
            tracks,
            masterFx,
            bpm,
            onlyTrackId: tr.id,
          });
          triggerWavDownload(res.blob, `${projectName} - Stem - ${tr.name}`);
        }
        onNotify('info', `${activeTracks.length} pistas (Stems) descargadas.`);
      } else {
        const drumsRes = await renderExpertArrangementToWav({
          bpm,
          swing,
          patterns,
          arrangementIds: playFullArrangement ? arrangementIds : [activePattern.id],
          synthPatch,
          masterFx,
          drumVolumes,
          drumMuted,
          melodyVolume,
          melodyMuted,
          customSamples,
          stemFilter: 'drums',
        });
        const melRes = await renderExpertArrangementToWav({
          bpm,
          swing,
          patterns,
          arrangementIds: playFullArrangement ? arrangementIds : [activePattern.id],
          synthPatch,
          masterFx,
          drumVolumes,
          drumMuted,
          melodyVolume,
          melodyMuted,
          customSamples,
          stemFilter: 'melody',
        });
        triggerWavDownload(drumsRes.blob, `${projectName} - Stem Batería`);
        triggerWavDownload(melRes.blob, `${projectName} - Stem Sintetizador`);
        onNotify('info', 'Stems de Batería y Sintetizador descargados.');
      }
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'No se pudieron exportar los Stems.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  // Piano roll keys array (24 chromatic semitones descending from top)
  const pianoKeysDesc = useMemo(() => {
    const arr: number[] = [];
    for (let m = pianoOctaveBase + 23; m >= pianoOctaveBase; m--) {
      arr.push(m);
    }
    return arr;
  }, [pianoOctaveBase]);

  const highlightedPitchClasses = useMemo(() => {
    if (scaleHighlight === 'chromatic') return null;
    const notes = SCALES[scaleHighlight].midiNotes;
    return new Set(notes.map((n) => n % 12));
  }, [scaleHighlight]);

  return (
    <div className="space-y-5">
      <input
        ref={trackFileInputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.flac,.wav,.ogg,.opus,.aac"
        className="hidden"
        onChange={(e) => {
          handleAddClipToSelectedTrack(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={sampleFileInputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            const buf = await decodeAudioFromFile(f);
            const slotId = pendingSampleSlotRef.current;
            const cleanName = f.name.replace(/\.[^/.]+$/, '').slice(0, 18);
            setCustomSamples((prev) => ({
              ...prev,
              [slotId]: { id: slotId, name: cleanName, buffer: buf },
            }));
            onNotify('info', `Sample «${cleanName}» cargado en Sampler.`);
          } catch {
            onNotify('error', 'No se pudo cargar este sample de audio.');
          }
        }}
      />

      {/* DAW Project Header & Live Meter Strip */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              aria-label="Nombre del proyecto"
              className="rounded-xl bg-[#09090B] border border-white/12 px-3.5 py-2 text-sm font-semibold text-white focus:outline-none focus:border-[#FF3B4E] w-56"
            />
            <button
              type="button"
              disabled={isSavingProject}
              onClick={handleSaveProjectOffline}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Save className="h-3.5 w-3.5 text-[#FF5263]" />
              <span>{isSavingProject ? 'Guardando…' : 'Guardar proyecto'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowProjectsDrawer((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                showProjectsDrawer
                  ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/40 text-white'
                  : 'border-white/10 bg-[#09090B] text-[#B3B3BE] hover:text-white'
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>Proyectos ({savedProjects.length})</span>
            </button>

            <button
              type="button"
              onClick={handleUndoPattern}
              disabled={patternUndo.length === 0}
              title="Deshacer (Ctrl+Z)"
              aria-label="Deshacer"
              className="p-2 rounded-xl border border-white/10 bg-[#09090B] text-[#B3B3BE] hover:text-white disabled:opacity-30"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedoPattern}
              disabled={patternRedo.length === 0}
              title="Rehacer (Ctrl+Shift+Z)"
              aria-label="Rehacer"
              className="p-2 rounded-xl border border-white/10 bg-[#09090B] text-[#B3B3BE] hover:text-white disabled:opacity-30"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>

            {autoSavedAt && (
              <span className="text-[11px] text-[#7E7E8B] font-[var(--font-mono)] tabular-nums">
                Auto-guardado {autoSavedAt}
              </span>
            )}
          </div>

          {/* Live Tempo + Peak dB + Mini Spectrum */}
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-xs">
              <span className="text-[#9898A6]">BPM:</span>
              <input
                type="number"
                min={50}
                max={195}
                value={bpm}
                onChange={(e) =>
                  setBpm(Math.max(50, Math.min(195, Number(e.target.value) || 120)))
                }
                className="w-16 rounded-lg bg-[#09090B] border border-white/12 px-2 py-1 text-xs font-[var(--font-mono)] tabular-nums text-white text-center"
              />
            </label>

            <div className="flex items-center gap-2.5 rounded-xl bg-[#09090B] border border-white/[0.08] px-3 py-1.5">
              <Activity className="h-3.5 w-3.5 text-[#FF5263] shrink-0" />
              <canvas
                ref={spectrumCanvasRef}
                className="w-28 h-6 block"
                aria-label="Analizador de espectro en vivo"
              />
              <span
                className={`text-[11px] font-[var(--font-mono)] tabular-nums w-14 text-right ${
                  peakDb >= -2
                    ? 'text-red-400 font-semibold'
                    : peakDb > -24
                    ? 'text-emerald-400'
                    : 'text-[#737380]'
                }`}
              >
                {peakDb <= -59 ? '-∞ dB' : `${peakDb} dB`}
              </span>
            </div>
          </div>
        </div>

        {/* Saved Projects Offline Browser */}
        {showProjectsDrawer && (
          <div className="rounded-xl border border-white/10 bg-[#09090B] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-white">
                Proyectos guardados en este dispositivo (IndexedDB)
              </p>
              <button
                type="button"
                onClick={() => {
                  setProjectId(`proj_${Date.now()}`);
                  setProjectName('Nuevo Proyecto Experto');
                  setTracks([
                    createDawTrack(1, 'Pista Principal'),
                    createDawTrack(2, 'Voz / Grabación'),
                  ]);
                  setPatterns(createStarterExpertPatterns());
                  setArrangementIds(['pat_a', 'pat_a', 'pat_b', 'pat_b']);
                  setMasterFx(createDefaultMasterFx());
                  setShowProjectsDrawer(false);
                }}
                className="text-xs text-[#FF5263] hover:underline"
              >
                + Nuevo proyecto en blanco
              </button>
            </div>
            {savedProjects.length === 0 ? (
              <p className="text-xs text-[#7E7E8B]">
                Todavía no guardas proyectos. Pulsa «Guardar proyecto» para
                conservar pistas, cortes, piano roll y efectos sin internet.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {savedProjects.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#13131A] px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadProjectOffline(p.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="text-xs font-semibold text-white truncate">
                        {p.name}
                      </p>
                      <p className="text-[11px] text-[#8E8E9B] font-[var(--font-mono)] tabular-nums">
                        {p.bpm} BPM · {p.trackCount} pistas · {p.patternCount} pat.
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteExpertProjectOffline(p.id);
                        await refreshProjectsList();
                      }}
                      title="Eliminar proyecto"
                      className="p-1.5 rounded-lg text-[#7E7E8B] hover:text-red-300 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Sub-workspace Navigation */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/[0.06]">
          <button
            type="button"
            onClick={() => setWorkspaceTab('daw')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              workspaceTab === 'daw'
                ? 'bg-[#FF3B4E] text-white'
                : 'bg-[#09090B] border border-white/10 text-[#B3B3BE] hover:text-white'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Multipista DAW</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceTab('beatmaker')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              workspaceTab === 'beatmaker'
                ? 'bg-[#FF3B4E] text-white'
                : 'bg-[#09090B] border border-white/10 text-[#B3B3BE] hover:text-white'
            }`}
          >
            <Piano className="h-3.5 w-3.5" />
            <span>Beatmaker Pro y Piano Roll</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceTab('mastering')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              workspaceTab === 'mastering'
                ? 'bg-[#FF3B4E] text-white'
                : 'bg-[#09090B] border border-white/10 text-[#B3B3BE] hover:text-white'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>Rack FX, Mastering y Stems</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceTab('dj')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              workspaceTab === 'dj'
                ? 'bg-[#FF3B4E] text-white'
                : 'bg-[#09090B] border border-white/10 text-[#B3B3BE] hover:text-white'
            }`}
          >
            <Disc3 className="h-3.5 w-3.5" />
            <span>DJ Doble Deck</span>
          </button>
        </div>
      </section>

      {/* ==========================================
          TAB 1: MULTITRACK DAW TIMELINE
         ========================================== */}
      {workspaceTab === 'daw' && (
        <div className="space-y-5">
          {/* DAW Toolbar */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleDawPlay}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                >
                  {isDawPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5 fill-current" />
                      <span>Pausar DAW</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Reproducir mezcla</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopDawPlayback();
                    setDawPlayheadSec(0);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white whitespace-nowrap shrink-0"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>Inicio</span>
                </button>
                <span className="text-xs font-[var(--font-mono)] tabular-nums text-white px-2">
                  {dawPlayheadSec.toFixed(2)}s
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const nt = createDawTrack(tracks.length + 1);
                    setTracks((prev) => [...prev, nt]);
                    setSelectedTrackId(nt.id);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/12 bg-[#09090B] hover:bg-white/10 text-xs font-medium text-white whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5 text-[#FF5263]" />
                  <span>Nueva pista</span>
                </button>

                <button
                  type="button"
                  onClick={() => trackFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/12 bg-[#09090B] hover:bg-white/10 text-xs font-medium text-white whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Añadir audio</span>
                </button>

                {localTracks.length > 0 && (
                  <select
                    value={selectedLocalToImport}
                    onChange={(e) => {
                      const tr = localTracks.find((x) => x.id === e.target.value);
                      if (tr) {
                        handleAddClipToSelectedTrack(undefined, tr);
                      }
                      setSelectedLocalToImport('');
                    }}
                    aria-label="Insertar canción local en pista seleccionada"
                    className="rounded-xl bg-[#09090B] border border-white/12 px-3 py-2 text-xs text-white max-w-[200px]"
                  >
                    <option value="">+ De Música local…</option>
                    {localTracks.map((lt) => (
                      <option key={lt.id} value={lt.id}>
                        {lt.title}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={handleToggleMicRecordToTrack}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isRecordingMic
                      ? 'bg-red-600 text-white'
                      : 'border border-white/12 bg-[#09090B] hover:bg-white/10 text-white'
                  }`}
                >
                  {isRecordingMic ? (
                    <>
                      <MicOff className="h-3.5 w-3.5" />
                      <span className="font-[var(--font-mono)] tabular-nums">
                        Grabando ({micRecSeconds}s)
                      </span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5 text-[#FF5263]" />
                      <span>Grabar mic</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Multitrack Timeline Lanes */}
            <div className="rounded-xl border border-white/[0.08] bg-[#09090B] overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2 border-b border-white/[0.07] bg-[#0D0D12] text-[11px] text-[#8E8E9B]">
                <span>
                  Haz clic en la regla superior para mover el cursor o en un clip
                  para editarlo abajo.
                </span>
                <label className="flex items-center gap-2 shrink-0">
                  <span>Zoom:</span>
                  <input
                    type="range"
                    min={10}
                    max={70}
                    value={timelineZoomPxPerSec}
                    onChange={(e) =>
                      setTimelineZoomPxPerSec(parseInt(e.target.value, 10))
                    }
                    className="w-20 accent-[#FF3B4E]"
                  />
                </label>
              </div>

              <div className="overflow-x-auto">
                <div className="min-w-[760px]">
                  {/* Ruler row */}
                  <div className="grid grid-cols-[240px_1fr] border-b border-white/[0.07]">
                    <div className="px-3 py-2 text-[11px] font-medium text-[#7E7E8B] bg-[#101014] border-r border-white/[0.07]">
                      Pistas ({tracks.length})
                    </div>
                    <div
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const x = Math.max(0, e.clientX - rect.left);
                        const sec = x / timelineZoomPxPerSec;
                        setDawPlayheadSec(sec);
                        if (isDawPlaying) stopDawPlayback();
                      }}
                      className="relative h-8 bg-[#0C0C10] cursor-pointer select-none"
                      style={{
                        width: `${Math.max(520, timelineTotalSec * timelineZoomPxPerSec)}px`,
                      }}
                    >
                      {Array.from({
                        length: Math.ceil(timelineTotalSec / 2) + 1,
                      }).map((_, idx) => {
                        const sec = idx * 2;
                        return (
                          <div
                            key={sec}
                            className="absolute top-0 bottom-0 border-l border-white/[0.08] pl-1 text-[10px] font-[var(--font-mono)] tabular-nums text-[#6E6E7C] flex items-center pointer-events-none"
                            style={{ left: `${sec * timelineZoomPxPerSec}px` }}
                          >
                            {sec}s
                          </div>
                        );
                      })}
                      {/* Playhead marker */}
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-white pointer-events-none z-10"
                        style={{
                          left: `${dawPlayheadSec * timelineZoomPxPerSec}px`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Tracks Rows */}
                  {tracks.map((track) => {
                    const isSelected = track.id === selectedTrack?.id;
                    return (
                      <div
                        key={track.id}
                        className={`grid grid-cols-[240px_1fr] border-b border-white/[0.05] ${
                          isSelected ? 'bg-white/[0.025]' : ''
                        }`}
                      >
                        {/* Track Mixer Strip */}
                        <div
                          onClick={() => setSelectedTrackId(track.id)}
                          className={`p-3 border-r border-white/[0.07] space-y-2 cursor-pointer ${
                            isSelected ? 'bg-[#15151C]' : 'bg-[#101014]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <input
                              type="text"
                              value={track.name}
                              onChange={(e) =>
                                updateTrack(track.id, (t) => ({
                                  ...t,
                                  name: e.target.value,
                                }))
                              }
                              className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-white focus:outline-none focus:bg-white/5 rounded px-1"
                            />
                            {tracks.length > 1 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setTracks((prev) =>
                                    prev.filter((t) => t.id !== track.id)
                                  );
                                }}
                                title="Eliminar pista"
                                className="p-1 rounded text-[#737380] hover:text-red-300"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateTrack(track.id, (t) => ({
                                  ...t,
                                  muted: !t.muted,
                                }));
                              }}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                track.muted
                                  ? 'bg-red-500/25 border-red-500/50 text-red-200'
                                  : 'bg-[#09090B] border-white/10 text-[#9898A6]'
                              }`}
                            >
                              M
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateTrack(track.id, (t) => ({
                                  ...t,
                                  solo: !t.solo,
                                }));
                              }}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                track.solo
                                  ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                                  : 'bg-[#09090B] border-white/10 text-[#9898A6]'
                              }`}
                            >
                              S
                            </button>
                            <input
                              type="range"
                              min={0}
                              max={1.4}
                              step={0.05}
                              value={track.volume}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                updateTrack(track.id, (t) => ({
                                  ...t,
                                  volume: parseFloat(e.target.value),
                                }))
                              }
                              aria-label={`Volumen ${track.name}`}
                              className="flex-1 accent-[#FF3B4E]"
                            />
                            <span className="text-[10px] font-[var(--font-mono)] tabular-nums text-[#8E8E9B] w-7 text-right">
                              {Math.round(track.volume * 100)}%
                            </span>
                          </div>
                        </div>

                        {/* Clips Lane */}
                        <div
                          onClick={(e) => {
                            if (e.target === e.currentTarget) {
                              setSelectedTrackId(track.id);
                              const rect = e.currentTarget.getBoundingClientRect();
                              setDawPlayheadSec(
                                Math.max(0, (e.clientX - rect.left) / timelineZoomPxPerSec)
                              );
                            }
                          }}
                          className="relative h-20 bg-[#09090B]"
                          style={{
                            width: `${Math.max(520, timelineTotalSec * timelineZoomPxPerSec)}px`,
                          }}
                        >
                          {/* Playhead line across lane */}
                          <div
                            className="absolute top-0 bottom-0 w-px bg-white/45 pointer-events-none z-10"
                            style={{
                              left: `${dawPlayheadSec * timelineZoomPxPerSec}px`,
                            }}
                          />

                          {track.clips.map((clip) => {
                            const effDur = getClipEffectiveDuration(clip);
                            const leftPx = clip.startTimeSec * timelineZoomPxPerSec;
                            const widthPx = Math.max(24, effDur * timelineZoomPxPerSec);
                            const isClipSel = clip.id === selectedClipId;
                            return (
                              <button
                                key={clip.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedTrackId(track.id);
                                  setSelectedClipId(clip.id);
                                }}
                                style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                                className={`absolute top-2 bottom-2 rounded-lg border px-2 py-1 text-left overflow-hidden flex flex-col justify-between transition-colors ${
                                  isClipSel
                                    ? 'bg-[#FF3B4E]/22 border-[#FF3B4E] text-white'
                                    : 'bg-[#191922] border-white/15 hover:border-white/35 text-[#E4E4EC]'
                                }`}
                              >
                                <span className="text-[10px] font-semibold truncate block">
                                  {clip.name}
                                </span>
                                {/* Mini waveform bars */}
                                <div className="flex items-end gap-px h-7 w-full opacity-75">
                                  {clip.peaks.slice(0, 48).map((pk, idx) => (
                                    <span
                                      key={idx}
                                      className="flex-1 bg-current rounded-t-xs"
                                      style={{ height: `${Math.max(12, pk * 100)}%` }}
                                    />
                                  ))}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Track DSP & Selected Clip Inspector */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Selected Track Channel Strip */}
              {selectedTrack && (
                <div className="rounded-xl border border-white/[0.08] bg-[#09090B]/80 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-white">
                      Canal: {selectedTrack.name}
                    </h3>
                    <span className="text-[11px] text-[#7E7E8B]">
                      Envíos, Filtros y Paneo
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <div className="flex justify-between text-[#9898A6]">
                        <span>Paneo L/R</span>
                        <span className="font-[var(--font-mono)] tabular-nums text-white">
                          {selectedTrack.pan === 0
                            ? 'Centro'
                            : selectedTrack.pan < 0
                            ? `L ${Math.round(Math.abs(selectedTrack.pan) * 100)}`
                            : `R ${Math.round(selectedTrack.pan * 100)}`}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={selectedTrack.pan}
                        onChange={(e) =>
                          updateTrack(selectedTrack.id, (t) => ({
                            ...t,
                            pan: parseFloat(e.target.value),
                          }))
                        }
                        className="w-full accent-[#FF3B4E]"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex justify-between text-[#9898A6]">
                        <span>Envío Reverb</span>
                        <span className="font-[var(--font-mono)] tabular-nums text-white">
                          {Math.round(selectedTrack.reverbSend * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={selectedTrack.reverbSend}
                        onChange={(e) =>
                          updateTrack(selectedTrack.id, (t) => ({
                            ...t,
                            reverbSend: parseFloat(e.target.value),
                          }))
                        }
                        className="w-full accent-[#FF3B4E]"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex justify-between text-[#9898A6]">
                        <span>Envío Delay</span>
                        <span className="font-[var(--font-mono)] tabular-nums text-white">
                          {Math.round(selectedTrack.delaySend * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={selectedTrack.delaySend}
                        onChange={(e) =>
                          updateTrack(selectedTrack.id, (t) => ({
                            ...t,
                            delaySend: parseFloat(e.target.value),
                          }))
                        }
                        className="w-full accent-[#FF3B4E]"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex justify-between text-[#9898A6]">
                        <span>Filtro Paso-Alto</span>
                        <span className="font-[var(--font-mono)] tabular-nums text-white">
                          {selectedTrack.highPassHz} Hz
                        </span>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={1200}
                        step={10}
                        value={selectedTrack.highPassHz}
                        onChange={(e) =>
                          updateTrack(selectedTrack.id, (t) => ({
                            ...t,
                            highPassHz: parseInt(e.target.value, 10),
                          }))
                        }
                        className="w-full accent-[#FF3B4E]"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex justify-between text-[#9898A6]">
                        <span>Filtro Paso-Bajo</span>
                        <span className="font-[var(--font-mono)] tabular-nums text-white">
                          {(selectedTrack.lowPassHz / 1000).toFixed(1)} kHz
                        </span>
                      </div>
                      <input
                        type="range"
                        min={800}
                        max={20000}
                        step={200}
                        value={selectedTrack.lowPassHz}
                        onChange={(e) =>
                          updateTrack(selectedTrack.id, (t) => ({
                            ...t,
                            lowPassHz: parseInt(e.target.value, 10),
                          }))
                        }
                        className="w-full accent-[#FF3B4E]"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex justify-between text-[#9898A6]">
                        <span>EQ Pista Graves</span>
                        <span className="font-[var(--font-mono)] tabular-nums text-white">
                          {selectedTrack.eq.lowShelfDb > 0
                            ? `+${selectedTrack.eq.lowShelfDb}`
                            : selectedTrack.eq.lowShelfDb}{' '}
                          dB
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={selectedTrack.eq.lowShelfDb}
                        onChange={(e) =>
                          updateTrack(selectedTrack.id, (t) => ({
                            ...t,
                            eq: {
                              ...t.eq,
                              lowShelfDb: parseFloat(e.target.value),
                            },
                          }))
                        }
                        className="w-full accent-[#FF3B4E]"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Selected Clip Inspector */}
              <div className="rounded-xl border border-white/[0.08] bg-[#09090B]/80 p-4 space-y-3">
                {!selectedClip ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-6 space-y-2">
                    <AudioWaveform className="h-6 w-6 text-[#737380]" />
                    <p className="text-xs font-medium text-white">
                      Selecciona un clip en la línea de tiempo
                    </p>
                    <p className="text-[11px] text-[#8E8E9B] max-w-xs">
                      Podrás moverlo en el tiempo, dividirlo, cambiar velocidad y
                      tono (semitonos) por separado, fades o duplicarlo.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-white truncate max-w-[210px]">
                        Clip: {selectedClip.clip.name}
                      </h3>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleSplitSelectedClip}
                          title="Dividir clip donde está el cursor"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] text-white"
                        >
                          <Scissors className="h-3 w-3 text-[#FF5263]" />
                          <span>Dividir</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDuplicateSelectedClip}
                          title="Duplicar clip"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] text-white"
                        >
                          <Copy className="h-3 w-3" />
                          <span>Duplicar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const { track, clip } = selectedClip;
                            updateTrack(track.id, (t) => ({
                              ...t,
                              clips: t.clips.filter((c) => c.id !== clip.id),
                            }));
                            setSelectedClipId(null);
                          }}
                          title="Eliminar clip"
                          className="p-1.5 rounded-lg text-[#9898A6] hover:text-red-300 hover:bg-red-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Quick Presets (includes all Standard Mode presets) */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[11px] text-[#8E8E9B] mr-1">
                        Presets rápidos:
                      </span>
                      {(
                        [
                          { id: 'normal', label: 'Normal' },
                          { id: 'slowed_reverb', label: 'Slowed + Reverb' },
                          { id: 'nightcore', label: 'Nightcore' },
                          { id: 'bass_boost', label: 'Bass Boost' },
                          { id: '8d', label: 'Audio 8D' },
                        ] as const
                      ).map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            const { track, clip } = selectedClip;
                            if (preset.id === 'normal') {
                              updateClip(track.id, clip.id, (c) => ({
                                ...c,
                                playbackRate: 1,
                                semitones: 0,
                              }));
                              updateTrack(track.id, (t) => ({
                                ...t,
                                reverbSend: 0.1,
                              }));
                              setMasterFx((fx) => ({
                                ...fx,
                                reverbMix: 0.18,
                                eq: { ...fx.eq, lowShelfDb: 0 },
                                effect8d: false,
                              }));
                            } else if (preset.id === 'slowed_reverb') {
                              updateClip(track.id, clip.id, (c) => ({
                                ...c,
                                playbackRate: 0.84,
                                semitones: -2,
                              }));
                              updateTrack(track.id, (t) => ({
                                ...t,
                                reverbSend: 0.55,
                              }));
                              setMasterFx((fx) => ({
                                ...fx,
                                reverbMix: 0.52,
                                effect8d: false,
                              }));
                            } else if (preset.id === 'nightcore') {
                              updateClip(track.id, clip.id, (c) => ({
                                ...c,
                                playbackRate: 1.24,
                                semitones: 3,
                              }));
                              updateTrack(track.id, (t) => ({
                                ...t,
                                reverbSend: 0.14,
                              }));
                              setMasterFx((fx) => ({
                                ...fx,
                                effect8d: false,
                              }));
                            } else if (preset.id === 'bass_boost') {
                              updateClip(track.id, clip.id, (c) => ({
                                ...c,
                                playbackRate: 1,
                                semitones: 0,
                              }));
                              setMasterFx((fx) => ({
                                ...fx,
                                eq: { ...fx.eq, lowShelfDb: 8.5 },
                                compressorEnabled: true,
                              }));
                            } else if (preset.id === '8d') {
                              updateClip(track.id, clip.id, (c) => ({
                                ...c,
                                playbackRate: 1,
                                semitones: 0,
                              }));
                              updateTrack(track.id, (t) => ({
                                ...t,
                                reverbSend: 0.35,
                              }));
                              setMasterFx((fx) => ({
                                ...fx,
                                reverbMix: 0.34,
                                effect8d: true,
                              }));
                            }
                            onNotify(
                              'info',
                              `Preset «${preset.label}» aplicado al clip y máster.`
                            );
                          }}
                          className="px-2.5 py-1 rounded-lg border border-white/10 bg-[#111115] hover:border-[#FF3B4E]/50 hover:text-white text-[11px] text-[#C8C8D2] transition-colors whitespace-nowrap shrink-0"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                      <label className="space-y-1">
                        <div className="flex justify-between text-[#9898A6]">
                          <span>Posición (s)</span>
                          <span className="font-[var(--font-mono)] tabular-nums text-white">
                            {selectedClip.clip.startTimeSec.toFixed(1)}s
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(30, timelineTotalSec)}
                          step={0.1}
                          value={selectedClip.clip.startTimeSec}
                          onChange={(e) =>
                            updateClip(
                              selectedClip.track.id,
                              selectedClip.clip.id,
                              (c) => ({
                                ...c,
                                startTimeSec: parseFloat(e.target.value),
                              })
                            )
                          }
                          className="w-full accent-[#FF3B4E]"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between text-[#9898A6]">
                          <span>Recorte inicio</span>
                          <span className="font-[var(--font-mono)] tabular-nums text-white">
                            {selectedClip.clip.offsetSec.toFixed(1)}s
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0, selectedClip.clip.buffer.duration - 0.3)}
                          step={0.1}
                          value={selectedClip.clip.offsetSec}
                          onChange={(e) => {
                            const off = parseFloat(e.target.value);
                            updateClip(
                              selectedClip.track.id,
                              selectedClip.clip.id,
                              (c) => ({
                                ...c,
                                offsetSec: off,
                                durationSec: Math.min(
                                  c.durationSec,
                                  Math.max(0.25, c.buffer.duration - off)
                                ),
                              })
                            );
                          }}
                          className="w-full accent-[#FF3B4E]"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between text-[#9898A6]">
                          <span>Duración</span>
                          <span className="font-[var(--font-mono)] tabular-nums text-white">
                            {selectedClip.clip.durationSec.toFixed(1)}s
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.25}
                          max={Math.max(
                            0.3,
                            selectedClip.clip.buffer.duration -
                              selectedClip.clip.offsetSec
                          )}
                          step={0.1}
                          value={selectedClip.clip.durationSec}
                          onChange={(e) =>
                            updateClip(
                              selectedClip.track.id,
                              selectedClip.clip.id,
                              (c) => ({
                                ...c,
                                durationSec: parseFloat(e.target.value),
                              })
                            )
                          }
                          className="w-full accent-[#FF3B4E]"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between text-[#9898A6]">
                          <span>Velocidad</span>
                          <span className="font-[var(--font-mono)] tabular-nums text-white">
                            {selectedClip.clip.playbackRate.toFixed(2)}x
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.55}
                          max={1.5}
                          step={0.01}
                          value={selectedClip.clip.playbackRate}
                          onChange={(e) =>
                            updateClip(
                              selectedClip.track.id,
                              selectedClip.clip.id,
                              (c) => ({
                                ...c,
                                playbackRate: parseFloat(e.target.value),
                              })
                            )
                          }
                          className="w-full accent-[#FF3B4E]"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between text-[#9898A6]">
                          <span>Tono libre</span>
                          <span className="font-[var(--font-mono)] tabular-nums text-white">
                            {selectedClip.clip.semitones > 0
                              ? `+${selectedClip.clip.semitones}`
                              : selectedClip.clip.semitones}{' '}
                            st
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          step={1}
                          value={selectedClip.clip.semitones}
                          onChange={(e) =>
                            updateClip(
                              selectedClip.track.id,
                              selectedClip.clip.id,
                              (c) => ({
                                ...c,
                                semitones: parseInt(e.target.value, 10),
                              })
                            )
                          }
                          className="w-full accent-[#FF3B4E]"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between text-[#9898A6]">
                          <span>Fade In / Out</span>
                          <span className="font-[var(--font-mono)] tabular-nums text-white">
                            {selectedClip.clip.fadeInSec.toFixed(1)} /{' '}
                            {selectedClip.clip.fadeOutSec.toFixed(1)}s
                          </span>
                        </div>
                        <div className="flex gap-1.5">
                          <input
                            type="range"
                            min={0}
                            max={6}
                            step={0.1}
                            value={selectedClip.clip.fadeInSec}
                            onChange={(e) =>
                              updateClip(
                                selectedClip.track.id,
                                selectedClip.clip.id,
                                (c) => ({
                                  ...c,
                                  fadeInSec: parseFloat(e.target.value),
                                })
                              )
                            }
                            className="w-1/2 accent-[#FF3B4E]"
                          />
                          <input
                            type="range"
                            min={0}
                            max={6}
                            step={0.1}
                            value={selectedClip.clip.fadeOutSec}
                            onChange={(e) =>
                              updateClip(
                                selectedClip.track.id,
                                selectedClip.clip.id,
                                (c) => ({
                                  ...c,
                                  fadeOutSec: parseFloat(e.target.value),
                                })
                              )
                            }
                            className="w-1/2 accent-[#FF3B4E]"
                          />
                        </div>
                      </label>
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ==========================================
          TAB 2: BEATMAKER PRO & CHROMATIC PIANO ROLL
         ========================================== */}
      {workspaceTab === 'beatmaker' && (
        <div className="space-y-5">
          {/* Pattern Tabs + Song Arrangement Bar */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleBeatPlayback}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                >
                  {isBeatPlaying ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" />
                      <span>Detener</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>
                        {playFullArrangement
                          ? 'Reproducir arreglo'
                          : 'Reproducir patrón'}
                      </span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setPlayFullArrangement((v) => !v)}
                  className={`px-3 py-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    playFullArrangement
                      ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/45 text-[#FF8A96]'
                      : 'bg-[#09090B] border-white/10 text-[#9898A6] hover:text-white'
                  }`}
                >
                  {playFullArrangement
                    ? 'Modo: Canción completa'
                    : 'Modo: Solo patrón actual'}
                </button>

                <label className="flex items-center gap-2 text-xs pl-1">
                  <span className="text-[#9898A6]">Swing:</span>
                  <input
                    type="range"
                    min={0}
                    max={0.45}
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

              <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
                <button
                  type="button"
                  onClick={() => setShowSongToBeat((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    showSongToBeat
                      ? 'bg-[#FF3B4E]/18 border-[#FF3B4E]/50 text-[#FF8A96]'
                      : 'bg-[#09090B] border-white/12 text-white hover:border-[#FF3B4E]/45'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#FF5263]" />
                  <span>De canción a Beat</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleMidi}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    midiConnected
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                      : 'bg-[#09090B] border-white/12 text-[#D4D4DC] hover:text-white'
                  }`}
                >
                  <Piano className="h-3.5 w-3.5" />
                  <span>
                    {midiConnected
                      ? `MIDI: ${midiDeviceName.slice(0, 14)}`
                      : 'Conectar MIDI'}
                  </span>
                </button>

                {midiConnected && (
                  <button
                    type="button"
                    onClick={() => setMidiRecordEnabled((v) => !v)}
                    className={`px-2.5 py-2 rounded-xl border text-xs font-medium whitespace-nowrap ${
                      midiRecordEnabled
                        ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                        : 'bg-[#09090B] border-white/12 text-[#9898A6]'
                    }`}
                  >
                    {midiRecordEnabled ? 'Grabando MIDI' : 'Solo tocar'}
                  </button>
                )}

                <button
                  type="button"
                  disabled={isExporting}
                  onClick={handleSendBeatToDawTimeline}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-[#09090B] hover:bg-[#E4E4EA] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Layers className="h-3.5 w-3.5 text-[#FF3B4E]" />
                  <span>Enviar Beat a DAW</span>
                </button>
              </div>
            </div>

            {/* Song-to-Beat Panel (100% offline capable, 0 quota points) */}
            {showSongToBeat && (
              <div className="rounded-xl border border-[#FF3B4E]/30 bg-[#09090B] p-4 space-y-3">
                <input
                  ref={songToBeatFileInputRef}
                  type="file"
                  accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac"
                  className="hidden"
                  onChange={(e) => {
                    handleSongToBeatFromFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-white">
                      Transformar una canción en Beat (0 puntos de cuota)
                    </h3>
                    <p className="text-[11px] text-[#8E8E9B]">
                      Corta automáticamente 8 fragmentos («chops») de un audio
                      local o enlace .mp3/.wav público, o genera un ritmo
                      inspirado en tu playlist sin gastar cuota ni salir del modo
                      offline del resto del Estudio.
                    </p>
                  </div>
                  {isAnalyzingSong && (
                    <span className="text-xs font-medium text-[#FF5263]">
                      Analizando BPM y cortes…
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  {/* Option 1: Offline Local File / Track */}
                  <div className="rounded-xl border border-white/[0.08] bg-[#111115] p-3 space-y-2">
                    <p className="font-semibold text-white">
                      1. Archivo o Música local (Sin internet)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isAnalyzingSong}
                        onClick={() => songToBeatFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-white font-semibold"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>Subir MP3/WAV</span>
                      </button>
                      {localTracks.length > 0 && (
                        <select
                          value=""
                          disabled={isAnalyzingSong}
                          onChange={(e) => {
                            const found = localTracks.find(
                              (t) => t.id === e.target.value
                            );
                            if (found) handleSongToBeatFromLocal(found);
                          }}
                          className="flex-1 min-w-[120px] rounded-lg bg-[#09090B] border border-white/12 px-2 py-1.5 text-white"
                        >
                          <option value="">Elegir pista local…</option>
                          {localTracks.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.title}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  {/* Option 2: Direct CORS Audio URL from Internet */}
                  <div className="rounded-xl border border-white/[0.08] bg-[#111115] p-3 space-y-2">
                    <p className="font-semibold text-white">
                      2. Enlace directo .mp3/.wav de internet
                    </p>
                    <div className="flex gap-1.5">
                      <input
                        type="url"
                        value={songDirectUrl}
                        onChange={(e) => setSongDirectUrl(e.target.value)}
                        placeholder="https://.../sample.mp3"
                        className="flex-1 min-w-0 rounded-lg bg-[#09090B] border border-white/12 px-2.5 py-1.5 text-white placeholder:text-[#636370]"
                      />
                      <button
                        type="button"
                        disabled={isAnalyzingSong || !songDirectUrl.trim()}
                        onClick={handleSongToBeatFromUrl}
                        className="px-3 py-1.5 rounded-lg bg-white text-[#09090B] font-semibold disabled:opacity-50"
                      >
                        Cortar
                      </button>
                    </div>
                  </div>

                  {/* Option 3: Zero-quota Playlist Style Inspiration */}
                  <div className="rounded-xl border border-white/[0.08] bg-[#111115] p-3 space-y-2">
                    <p className="font-semibold text-white">
                      3. Inspirado en tu playlist (0 pts)
                    </p>
                    {loadedPlaylistTracks.length === 0 ? (
                      <p className="text-[11px] text-[#8E8E9B]">
                        Abre cualquier playlist en «Mis playlists» para usar sus
                        canciones como inspiración de estilo y BPM.
                      </p>
                    ) : (
                      <select
                        value=""
                        onChange={(e) => {
                          const found = loadedPlaylistTracks.find(
                            (t) => t.id === e.target.value
                          );
                          if (found) handleSongToBeatInspiredPlaylist(found);
                        }}
                        className="w-full rounded-lg bg-[#09090B] border border-white/12 px-2.5 py-1.5 text-white"
                      >
                        <option value="">Elegir canción cargada…</option>
                        {loadedPlaylistTracks.slice(0, 60).map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title} — {t.artist}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Patterns & Song Arrangement Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
              <div className="rounded-xl border border-white/[0.08] bg-[#09090B] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    Patrones editables
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateActivePattern((p) => ({
                          ...p,
                          lengthSteps: p.lengthSteps === 16 ? 32 : 16,
                        }))
                      }
                      className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-[var(--font-mono)] tabular-nums text-white"
                    >
                      {activePattern.lengthSteps} pasos
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const letter = String.fromCharCode(65 + patterns.length);
                        const np = createEmptyExpertPattern(
                          `pat_${Date.now()}`,
                          `Patrón ${letter}`,
                          16
                        );
                        setPatterns((prev) => [...prev, np]);
                        setActivePatternId(np.id);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FF3B4E]/15 hover:bg-[#FF3B4E]/25 text-[11px] font-medium text-[#FF8A96]"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Nuevo</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {patterns.map((pat) => (
                    <button
                      key={pat.id}
                      type="button"
                      onClick={() => setActivePatternId(pat.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        pat.id === activePattern.id
                          ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                          : 'bg-[#14141B] border-white/10 text-[#B3B3BE] hover:text-white'
                      }`}
                    >
                      {pat.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#09090B] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    Arreglista de canción (orden de secciones)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setArrangementIds((prev) => [...prev, activePattern.id])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-medium text-white"
                  >
                    <Plus className="h-3 w-3 text-[#FF5263]" />
                    <span>Añadir {activePattern.name}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {arrangementIds.map((pid, idx) => {
                    const pat = patterns.find((p) => p.id === pid);
                    if (!pat) return null;
                    const isPlayingBlock =
                      isBeatPlaying && playFullArrangement && currentArrIndex === idx;
                    return (
                      <div
                        key={`${pid}_${idx}`}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] border ${
                          isPlayingBlock
                            ? 'bg-[#FF3B4E] border-white text-white font-semibold'
                            : 'bg-[#15151D] border-white/10 text-[#D4D4DC]'
                        }`}
                      >
                        <span className="font-[var(--font-mono)] tabular-nums opacity-60">
                          {idx + 1}.
                        </span>
                        <span>{pat.name}</span>
                        {arrangementIds.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setArrangementIds((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            aria-label="Quitar del arreglo"
                            className="ml-1 opacity-70 hover:opacity-100"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Drum Sequencer + Custom Sampler Slots */}
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">
                  Secuenciador de Batería + Sampler ({activePattern.lengthSteps}{' '}
                  pasos)
                </span>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#8E8E9B]">Intensidad al pintar:</span>
                  {([0.45, 0.8, 1.0] as const).map((vel) => (
                    <button
                      key={vel}
                      type="button"
                      onClick={() => setBrushVelocity(vel)}
                      className={`px-2 py-0.5 rounded border font-[var(--font-mono)] tabular-nums text-[11px] ${
                        brushVelocity === vel
                          ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                          : 'bg-[#09090B] border-white/10 text-[#9898A6]'
                      }`}
                    >
                      {Math.round(vel * 100)}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto pb-1">
                <div
                  className="space-y-1.5"
                  style={{
                    minWidth: activePattern.lengthSteps === 32 ? '1060px' : '700px',
                  }}
                >
                  {[
                    ...DRUM_TRACKS.map((d) => ({
                      id: d.id as ExpertBeatTrackId,
                      label: d.shortLabel,
                      isSampler: false,
                    })),
                    {
                      id: 'sampler_1' as ExpertBeatTrackId,
                      label: customSamples.sampler_1.name,
                      isSampler: true,
                    },
                    {
                      id: 'sampler_2' as ExpertBeatTrackId,
                      label: customSamples.sampler_2.name,
                      isSampler: true,
                    },
                  ].map((row) => {
                    const isMuted = drumMuted[row.id];
                    const steps = activePattern.drums[row.id].slice(
                      0,
                      activePattern.lengthSteps
                    );
                    return (
                      <div
                        key={row.id}
                        className="grid items-center gap-1"
                        style={{
                          gridTemplateColumns: `200px repeat(${activePattern.lengthSteps}, minmax(0, 1fr))`,
                        }}
                      >
                        <div className="flex items-center gap-1 pr-2">
                          <button
                            type="button"
                            onClick={() =>
                              setDrumMuted((p) => ({
                                ...p,
                                [row.id]: !p[row.id],
                              }))
                            }
                            className={`p-1 rounded border ${
                              isMuted
                                ? 'bg-red-500/20 border-red-500/40 text-red-300'
                                : 'bg-[#09090B] border-white/10 text-[#8E8E9B]'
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
                            onClick={async () => {
                              const { ctx } = await ensureAudioGraph();
                              if (!beatDrumBusRef.current) return;
                              if (row.id === 'sampler_1' || row.id === 'sampler_2') {
                                if (customSamples[row.id].buffer) {
                                  triggerCustomSamplerBuffer(
                                    ctx,
                                    beatDrumBusRef.current,
                                    customSamples[row.id].buffer,
                                    ctx.currentTime + 0.01,
                                    drumVolumes[row.id]
                                  );
                                } else {
                                  pendingSampleSlotRef.current = row.id;
                                  sampleFileInputRef.current?.click();
                                }
                              } else {
                                triggerDrumSound(
                                  ctx,
                                  beatDrumBusRef.current,
                                  row.id,
                                  ctx.currentTime + 0.01,
                                  drumVolumes[row.id]
                                );
                              }
                            }}
                            className="flex-1 min-w-0 text-left px-2 py-1 rounded bg-[#09090B] border border-white/10 text-[11px] font-medium text-white truncate"
                          >
                            {row.label}
                          </button>

                          {row.isSampler && (
                            <button
                              type="button"
                              onClick={() => {
                                pendingSampleSlotRef.current = row.id as
                                  | 'sampler_1'
                                  | 'sampler_2';
                                sampleFileInputRef.current?.click();
                              }}
                              title="Cargar audio .WAV/.MP3 en Sampler"
                              className="p-1 rounded bg-white/8 hover:bg-[#FF3B4E] text-[#D4D4DC] hover:text-white"
                            >
                              <Upload className="h-3 w-3" />
                            </button>
                          )}
                        </div>

                        {steps.map((cell, sIdx) => {
                          const isNow = currentBeatStep === sIdx;
                          const beatAlt = Math.floor(sIdx / 4) % 2 === 1;
                          return (
                            <button
                              key={sIdx}
                              type="button"
                              onClick={() => {
                                updateActivePattern((pat) => {
                                  const nextRow = [...pat.drums[row.id]];
                                  nextRow[sIdx] = {
                                    active: !nextRow[sIdx].active,
                                    velocity: brushVelocity,
                                  };
                                  return {
                                    ...pat,
                                    drums: { ...pat.drums, [row.id]: nextRow },
                                  };
                                });
                              }}
                              style={{
                                opacity: cell.active
                                  ? Math.max(0.45, cell.velocity)
                                  : 1,
                              }}
                              className={`h-7 rounded border transition-all ${
                                cell.active
                                  ? isNow
                                    ? 'bg-[#ff707e] border-white'
                                    : 'bg-[#FF3B4E] border-[#ff6b79]'
                                  : isNow
                                  ? 'bg-white/18 border-white/40'
                                  : beatAlt
                                  ? 'bg-[#171720] border-white/[0.08] hover:border-white/25'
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
            </div>
          </section>

          {/* Chromatic Polyphonic Piano Roll + Dual-Osc ADSR Synth */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="text-sm font-semibold text-white">
                  Piano Roll Cromático y Polifónico (Acordes + Duración libre)
                </h2>
                <p className="text-xs text-[#8E8E9B]">
                  Haz clic en cualquier celda para añadir o quitar notas. Puedes
                  apilar varias notas en un mismo paso para crear acordes.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={pianoOctaveBase}
                  onChange={(e) =>
                    setPianoOctaveBase(parseInt(e.target.value, 10))
                  }
                  aria-label="Rango de octavas"
                  className="rounded-xl bg-[#09090B] border border-white/12 px-3 py-1.5 text-white"
                >
                  <option value={36}>Graves (Do2–Si3)</option>
                  <option value={48}>Medias (Do3–Si4)</option>
                  <option value={60}>Agudas (Do4–Si5)</option>
                </select>

                <select
                  value={scaleHighlight}
                  onChange={(e) =>
                    setScaleHighlight(e.target.value as ScaleId | 'chromatic')
                  }
                  aria-label="Guía de escala visual"
                  className="rounded-xl bg-[#09090B] border border-white/12 px-3 py-1.5 text-white"
                >
                  <option value="chromatic">Cromático libre (sin guía)</option>
                  {Object.values(SCALES).map((s) => (
                    <option key={s.id} value={s.id}>
                      Guía: {s.label}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1 rounded-xl bg-[#09090B] border border-white/10 p-1">
                  <span className="text-[#8E8E9B] px-1.5">Largo:</span>
                  {([1, 2, 3, 4] as const).map((len) => (
                    <button
                      key={len}
                      type="button"
                      onClick={() => setBrushNoteLength(len)}
                      className={`px-2 py-0.5 rounded-lg font-[var(--font-mono)] tabular-nums ${
                        brushNoteLength === len
                          ? 'bg-[#FF3B4E] text-white'
                          : 'text-[#9898A6] hover:text-white'
                      }`}
                    >
                      {len}x
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setMelodyMuted((m) => !m)}
                  className={`p-1.5 rounded-lg border ${
                    melodyMuted
                      ? 'bg-red-500/20 border-red-500/40 text-red-300'
                      : 'bg-[#09090B] border-white/10 text-white'
                  }`}
                >
                  {melodyMuted ? (
                    <VolumeX className="h-3.5 w-3.5" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    updateActivePattern((p) => ({ ...p, notes: [] }))
                  }
                  className="text-xs text-[#FF5263] hover:underline px-1"
                >
                  Limpiar notas
                </button>
              </div>
            </div>

            {/* Chord Progression Generator + Standard MIDI Export */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl bg-[#09090B] border border-white/[0.08] px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <Sparkles className="h-3.5 w-3.5 text-[#FF5263]" />
                  <span>Generar acordes:</span>
                </span>
                <select
                  value={selectedProgId}
                  onChange={(e) => setSelectedProgId(e.target.value)}
                  className="rounded-lg bg-[#14141A] border border-white/12 px-2.5 py-1 text-white"
                >
                  {CHORD_PROGRESSIONS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedProgRoot}
                  onChange={(e) => setSelectedProgRoot(Number(e.target.value))}
                  className="rounded-lg bg-[#14141A] border border-white/12 px-2.5 py-1 text-white"
                >
                  {ROOT_KEYS.map((k) => (
                    <option key={k.semitone} value={k.semitone}>
                      {k.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const maxSteps = activePattern.lengthSteps;
                    const stepsPerChord = maxSteps >= 32 ? 8 : 4;
                    const oct = Math.max(2, Math.min(5, Math.floor(pianoOctaveBase / 12) - 1));
                    const generated = buildProgressionNotes(selectedProgId, selectedProgRoot, oct, 1);
                    const mapped = generated
                      .map((n) => ({
                        id: `ch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                        midi: n.midi,
                        step: Math.round(n.startBeat) * stepsPerChord,
                        lengthSteps: Math.max(1, Math.round(stepsPerChord)),
                        velocity: n.velocity,
                      }))
                      .filter((n) => n.step < maxSteps);
                    updateActivePattern((p) => ({ ...p, notes: mapped }));
                    onNotify('info', 'Progresión de acordes insertada en el Piano Roll.');
                  }}
                  className="px-3 py-1 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-white font-semibold transition-colors"
                >
                  Insertar
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (activePattern.notes.length === 0) {
                    onNotify('error', 'No hay notas en el Piano Roll para exportar.');
                    return;
                  }
                  const midiNotes = activePattern.notes.map((n) => ({
                    midi: n.midi,
                    startBeat: n.step * 0.25,
                    durationBeats: Math.max(0.25, n.lengthSteps * 0.25),
                    velocity: n.velocity,
                  }));
                  const blob = encodeMidiFile(midiNotes, bpm, activePattern.name);
                  downloadBlobFile(
                    blob,
                    `${projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'sonata'}-${activePattern.id}.mid`
                  );
                  onNotify('info', 'Archivo MIDI (.mid) exportado.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-white/12 bg-[#14141A] hover:bg-white/10 text-white font-medium transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Exportar .MID</span>
              </button>
            </div>

            {/* Piano Roll Grid */}
            <div className="rounded-xl border border-white/[0.08] bg-[#09090B] max-h-[340px] overflow-auto">
              <div
                className="divide-y divide-white/[0.04]"
                style={{
                  minWidth: activePattern.lengthSteps === 32 ? '1060px' : '700px',
                }}
              >
                {pianoKeysDesc.map((midi) => {
                  const black = isBlackKey(midi);
                  const inScale =
                    !highlightedPitchClasses ||
                    highlightedPitchClasses.has(midi % 12);
                  return (
                    <div
                      key={midi}
                      className="grid items-stretch h-6"
                      style={{
                        gridTemplateColumns: `72px repeat(${activePattern.lengthSteps}, minmax(0, 1fr))`,
                      }}
                    >
                      <button
                        type="button"
                        onMouseDown={() => handleAuditionMidiNote(midi)}
                        className={`px-2 text-left text-[10px] font-[var(--font-mono)] tabular-nums border-r border-white/12 flex items-center justify-between ${
                          black
                            ? 'bg-[#121218] text-[#8E8E9B] hover:text-white'
                            : 'bg-[#1D1D25] text-white hover:bg-[#272733]'
                        }`}
                      >
                        <span>{midiLabel(midi)}</span>
                        {inScale && highlightedPitchClasses && (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#FF5263]" />
                        )}
                      </button>

                      {Array.from({ length: activePattern.lengthSteps }).map(
                        (_, stepIdx) => {
                          const startingNote = activePattern.notes.find(
                            (n) => n.midi === midi && n.step === stepIdx
                          );
                          const heldNote = activePattern.notes.find(
                            (n) =>
                              n.midi === midi &&
                              stepIdx >= n.step &&
                              stepIdx < n.step + n.lengthSteps
                          );
                          const isNow = currentBeatStep === stepIdx;
                          return (
                            <button
                              key={stepIdx}
                              type="button"
                              onClick={() => {
                                if (heldNote) {
                                  updateActivePattern((pat) => ({
                                    ...pat,
                                    notes: pat.notes.filter(
                                      (n) => n.id !== heldNote.id
                                    ),
                                  }));
                                } else {
                                  const newNote: PianoRollNote = {
                                    id: `note_${Date.now()}_${Math.random()
                                      .toString(36)
                                      .slice(2, 6)}`,
                                    midi,
                                    step: stepIdx,
                                    lengthSteps: Math.min(
                                      brushNoteLength,
                                      activePattern.lengthSteps - stepIdx
                                    ),
                                    velocity: brushVelocity,
                                  };
                                  updateActivePattern((pat) => ({
                                    ...pat,
                                    notes: [...pat.notes, newNote],
                                  }));
                                  handleAuditionMidiNote(midi);
                                }
                              }}
                              className={`border-r border-white/[0.04] transition-colors ${
                                startingNote
                                  ? 'bg-[#FF3B4E] hover:bg-[#ff5263]'
                                  : heldNote
                                  ? 'bg-[#FF3B4E]/55 hover:bg-[#FF3B4E]/75'
                                  : isNow
                                  ? 'bg-white/12'
                                  : inScale
                                  ? black
                                    ? 'bg-[#0E0E13] hover:bg-white/10'
                                    : 'bg-[#121218] hover:bg-white/10'
                                  : 'bg-[#09090B] hover:bg-white/8'
                              }`}
                            />
                          );
                        }
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Dual-Oscillator ADSR Synthesizer Controls */}
            <div className="rounded-xl border border-white/[0.08] bg-[#09090B]/80 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#FF5263]" />
                  <span>Sintetizador Dual-Oscilador + Filtro + ADSR</span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {SYNTH_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => setSynthPatch(preset)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] border transition-colors ${
                        synthPatch.name === preset.name
                          ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                          : 'bg-[#14141B] border-white/10 text-[#B3B3BE] hover:text-white'
                      }`}
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-[#9898A6] block">Onda Osc 1</span>
                  <select
                    value={synthPatch.osc1Wave}
                    onChange={(e) =>
                      setSynthPatch((p) => ({
                        ...p,
                        name: 'Personalizado',
                        osc1Wave: e.target.value as WaveformType,
                      }))
                    }
                    className="w-full rounded-lg bg-[#14141B] border border-white/12 px-2 py-1.5 text-white"
                  >
                    <option value="sine">Sine</option>
                    <option value="triangle">Triangle</option>
                    <option value="sawtooth">Sawtooth</option>
                    <option value="square">Square</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[#9898A6] block">Onda Osc 2</span>
                  <select
                    value={synthPatch.osc2Wave}
                    onChange={(e) =>
                      setSynthPatch((p) => ({
                        ...p,
                        name: 'Personalizado',
                        osc2Wave: e.target.value as WaveformType,
                      }))
                    }
                    className="w-full rounded-lg bg-[#14141B] border border-white/12 px-2 py-1.5 text-white"
                  >
                    <option value="sine">Sine</option>
                    <option value="triangle">Triangle</option>
                    <option value="sawtooth">Sawtooth</option>
                    <option value="square">Square</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-[#9898A6]">
                    <span>Detune Osc 2</span>
                    <span className="font-[var(--font-mono)] tabular-nums text-white">
                      {synthPatch.osc2DetuneCents}c
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    step={1}
                    value={synthPatch.osc2DetuneCents}
                    onChange={(e) =>
                      setSynthPatch((p) => ({
                        ...p,
                        osc2DetuneCents: parseInt(e.target.value, 10),
                      }))
                    }
                    className="w-full accent-[#FF3B4E]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-[#9898A6]">
                    <span>Cutoff Filtro</span>
                    <span className="font-[var(--font-mono)] tabular-nums text-white">
                      {synthPatch.filterCutoffHz} Hz
                    </span>
                  </div>
                  <input
                    type="range"
                    min={180}
                    max={12000}
                    step={50}
                    value={synthPatch.filterCutoffHz}
                    onChange={(e) =>
                      setSynthPatch((p) => ({
                        ...p,
                        filterCutoffHz: parseInt(e.target.value, 10),
                      }))
                    }
                    className="w-full accent-[#FF3B4E]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-[#9898A6]">
                    <span>Resonancia Q</span>
                    <span className="font-[var(--font-mono)] tabular-nums text-white">
                      {synthPatch.filterQ.toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={12}
                    step={0.2}
                    value={synthPatch.filterQ}
                    onChange={(e) =>
                      setSynthPatch((p) => ({
                        ...p,
                        filterQ: parseFloat(e.target.value),
                      }))
                    }
                    className="w-full accent-[#FF3B4E]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-[#9898A6]">
                    <span>Attack</span>
                    <span className="font-[var(--font-mono)] tabular-nums text-white">
                      {(synthPatch.attackSec * 1000).toFixed(0)} ms
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.005}
                    max={0.8}
                    step={0.005}
                    value={synthPatch.attackSec}
                    onChange={(e) =>
                      setSynthPatch((p) => ({
                        ...p,
                        attackSec: parseFloat(e.target.value),
                      }))
                    }
                    className="w-full accent-[#FF3B4E]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-[#9898A6]">
                    <span>Decay</span>
                    <span className="font-[var(--font-mono)] tabular-nums text-white">
                      {(synthPatch.decaySec * 1000).toFixed(0)} ms
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.02}
                    max={1.2}
                    step={0.02}
                    value={synthPatch.decaySec}
                    onChange={(e) =>
                      setSynthPatch((p) => ({
                        ...p,
                        decaySec: parseFloat(e.target.value),
                      }))
                    }
                    className="w-full accent-[#FF3B4E]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-[#9898A6]">
                    <span>Sustain</span>
                    <span className="font-[var(--font-mono)] tabular-nums text-white">
                      {Math.round(synthPatch.sustainLevel * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={synthPatch.sustainLevel}
                    onChange={(e) =>
                      setSynthPatch((p) => ({
                        ...p,
                        sustainLevel: parseFloat(e.target.value),
                      }))
                    }
                    className="w-full accent-[#FF3B4E]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-[#9898A6]">
                    <span>Release</span>
                    <span className="font-[var(--font-mono)] tabular-nums text-white">
                      {(synthPatch.releaseSec * 1000).toFixed(0)} ms
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.04}
                    max={1.5}
                    step={0.02}
                    value={synthPatch.releaseSec}
                    onChange={(e) =>
                      setSynthPatch((p) => ({
                        ...p,
                        releaseSec: parseFloat(e.target.value),
                      }))
                    }
                    className="w-full accent-[#FF3B4E]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-[#9898A6]">
                    <span>Vol. Sintetizador</span>
                    <span className="font-[var(--font-mono)] tabular-nums text-white">
                      {Math.round(melodyVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1.3}
                    step={0.05}
                    value={melodyVolume}
                    onChange={(e) => setMelodyVolume(parseFloat(e.target.value))}
                    className="w-full accent-[#FF3B4E]"
                  />
                </label>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ==========================================
          TAB 3: MASTERING RACK & STEMS EXPORT
         ========================================== */}
      {workspaceTab === 'mastering' && (
        <div className="space-y-5">
          {/* 5-Band Master EQ */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Ecualizador Paramétrico Maestro (5 Bandas)
                </h2>
                <p className="text-xs text-[#8E8E9B]">
                  Aplica en tiempo real tanto al Multipista DAW como al Beatmaker Pro.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMasterFx(createDefaultMasterFx())}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 text-xs text-[#9898A6] hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Rack</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
              {(
                [
                  { key: 'lowShelfDb', label: '80 Hz (Sub)' },
                  { key: 'lowMidDb', label: '250 Hz (Cuerpo)' },
                  { key: 'midDb', label: '1 kHz (Medios)' },
                  { key: 'highMidDb', label: '4 kHz (Presencia)' },
                  { key: 'highShelfDb', label: '10 kHz (Aire)' },
                ] as const
              ).map((band) => {
                const val = masterFx.eq[band.key];
                return (
                  <label
                    key={band.key}
                    className="rounded-xl border border-white/[0.08] bg-[#09090B] p-3 space-y-2 text-xs"
                  >
                    <div className="flex justify-between">
                      <span className="text-[#9898A6]">{band.label}</span>
                      <span className="font-[var(--font-mono)] tabular-nums text-white">
                        {val > 0 ? `+${val.toFixed(1)}` : val.toFixed(1)} dB
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={val}
                      onChange={(e) =>
                        setMasterFx((p) => ({
                          ...p,
                          eq: { ...p.eq, [band.key]: parseFloat(e.target.value) },
                        }))
                      }
                      className="w-full accent-[#FF3B4E]"
                    />
                  </label>
                );
              })}
            </div>

            {/* Dynamics, Delay, Reverb, Drive, 8D */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              {/* Compressor */}
              <div className="rounded-xl border border-white/[0.08] bg-[#09090B] p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">
                    Compresor / Limitador Bus
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setMasterFx((p) => ({
                        ...p,
                        compressorEnabled: !p.compressorEnabled,
                      }))
                    }
                    className={`px-2.5 py-1 rounded-lg font-semibold ${
                      masterFx.compressorEnabled
                        ? 'bg-[#FF3B4E] text-white'
                        : 'bg-white/10 text-[#9898A6]'
                    }`}
                  >
                    {masterFx.compressorEnabled ? 'Activo' : 'Off'}
                  </button>
                </div>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[#9898A6]">
                    <span>Threshold</span>
                    <span className="font-[var(--font-mono)] tabular-nums text-white">
                      {masterFx.compThresholdDb} dB
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-40}
                    max={0}
                    step={1}
                    value={masterFx.compThresholdDb}
                    onChange={(e) =>
                      setMasterFx((p) => ({
                        ...p,
                        compThresholdDb: parseInt(e.target.value, 10),
                      }))
                    }
                    className="w-full accent-[#FF3B4E]"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[#9898A6]">
                    <span>Ratio</span>
                    <span className="font-[var(--font-mono)] tabular-nums text-white">
                      {masterFx.compRatio.toFixed(1)}:1
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={16}
                    step={0.5}
                    value={masterFx.compRatio}
                    onChange={(e) =>
                      setMasterFx((p) => ({
                        ...p,
                        compRatio: parseFloat(e.target.value),
                      }))
                    }
                    className="w-full accent-[#FF3B4E]"
                  />
                </label>
              </div>

              {/* Tempo-Synced Delay */}
              <div className="rounded-xl border border-white/[0.08] bg-[#09090B] p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">
                    Delay / Eco (sincronizado al BPM)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setMasterFx((p) => ({
                        ...p,
                        delayEnabled: !p.delayEnabled,
                      }))
                    }
                    className={`px-2.5 py-1 rounded-lg font-semibold ${
                      masterFx.delayEnabled
                        ? 'bg-[#FF3B4E] text-white'
                        : 'bg-white/10 text-[#9898A6]'
                    }`}
                  >
                    {masterFx.delayEnabled ? 'Activo' : 'Off'}
                  </button>
                </div>
                <div className="flex gap-1.5">
                  {(['1/4', '1/8', '3/16', '1/16'] as const).map((div) => (
                    <button
                      key={div}
                      type="button"
                      onClick={() =>
                        setMasterFx((p) => ({ ...p, delayDivision: div }))
                      }
                      className={`flex-1 py-1 rounded-lg border font-[var(--font-mono)] ${
                        masterFx.delayDivision === div
                          ? 'bg-white/15 border-white/30 text-white'
                          : 'border-white/10 text-[#8E8E9B]'
                      }`}
                    >
                      {div}
                    </button>
                  ))}
                </div>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[#9898A6]">
                    <span>Feedback / Mezcla</span>
                    <span className="font-[var(--font-mono)] tabular-nums text-white">
                      {Math.round(masterFx.delayFeedback * 100)}% /{' '}
                      {Math.round(masterFx.delayMix * 100)}%
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="range"
                      min={0}
                      max={0.8}
                      step={0.05}
                      value={masterFx.delayFeedback}
                      onChange={(e) =>
                        setMasterFx((p) => ({
                          ...p,
                          delayFeedback: parseFloat(e.target.value),
                        }))
                      }
                      className="w-1/2 accent-[#FF3B4E]"
                    />
                    <input
                      type="range"
                      min={0}
                      max={0.85}
                      step={0.05}
                      value={masterFx.delayMix}
                      onChange={(e) =>
                        setMasterFx((p) => ({
                          ...p,
                          delayMix: parseFloat(e.target.value),
                        }))
                      }
                      className="w-1/2 accent-[#FF3B4E]"
                    />
                  </div>
                </label>
              </div>

              {/* Reverb, Drive, 8D & Master Output */}
              <div className="rounded-xl border border-white/[0.08] bg-[#09090B] p-4 space-y-3 text-xs">
                <label className="block space-y-1">
                  <div className="flex justify-between text-[#9898A6]">
                    <span>Reverb Espacial</span>
                    <span className="font-[var(--font-mono)] tabular-nums text-white">
                      {Math.round(masterFx.reverbMix * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={masterFx.reverbMix}
                    onChange={(e) =>
                      setMasterFx((p) => ({
                        ...p,
                        reverbMix: parseFloat(e.target.value),
                      }))
                    }
                    className="w-full accent-[#FF3B4E]"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[#9898A6]">
                    <span>Saturación / Drive cálido</span>
                    <span className="font-[var(--font-mono)] tabular-nums text-white">
                      {Math.round(masterFx.driveAmount * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={masterFx.driveAmount}
                    onChange={(e) =>
                      setMasterFx((p) => ({
                        ...p,
                        driveAmount: parseFloat(e.target.value),
                      }))
                    }
                    className="w-full accent-[#FF3B4E]"
                  />
                </label>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[#9898A6]">Paneo 8D Master</span>
                  <button
                    type="button"
                    onClick={() =>
                      setMasterFx((p) => ({ ...p, effect8d: !p.effect8d }))
                    }
                    className={`px-2.5 py-1 rounded-lg font-semibold ${
                      masterFx.effect8d
                        ? 'bg-[#FF3B4E] text-white'
                        : 'bg-white/10 text-[#9898A6]'
                    }`}
                  >
                    {masterFx.effect8d ? 'Activo' : 'Off'}
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Pro Export & Stems Section */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Exportación Profesional (.WAV y Stems por separado)
                </h2>
                <p className="text-xs text-[#8E8E9B]">
                  Elige calidad de muestreo, normalización automática (-1 dBFS) o
                  descarga pistas independientes.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={masterFx.exportSampleRate}
                  onChange={(e) =>
                    setMasterFx((p) => ({
                      ...p,
                      exportSampleRate: Number(e.target.value) as 44100 | 48000,
                    }))
                  }
                  className="rounded-xl bg-[#09090B] border border-white/12 px-3 py-1.5 text-white font-[var(--font-mono)]"
                >
                  <option value={44100}>44.1 kHz · 16-bit WAV</option>
                  <option value={48000}>48.0 kHz · 16-bit WAV</option>
                </select>

                <button
                  type="button"
                  onClick={() =>
                    setMasterFx((p) => ({
                      ...p,
                      normalizeOnExport: !p.normalizeOnExport,
                    }))
                  }
                  className={`px-3 py-1.5 rounded-xl border font-medium ${
                    masterFx.normalizeOnExport
                      ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/40 text-white'
                      : 'bg-[#09090B] border-white/10 text-[#9898A6]'
                  }`}
                >
                  Normalizar: {masterFx.normalizeOnExport ? 'Sí (-1 dB)' : 'No'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Export DAW Mix */}
              <div className="rounded-xl border border-white/[0.08] bg-[#09090B] p-4 space-y-3">
                <p className="text-xs font-semibold text-white flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[#FF5263]" />
                  <span>Proyecto Multipista DAW</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => handleExportMaster('daw', 'download')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Descargar Mezcla .WAV</span>
                  </button>
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => handleExportMaster('daw', 'local')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#09090B] hover:bg-[#E4E4EA] text-xs font-semibold disabled:opacity-50"
                  >
                    <FolderPlus className="h-3.5 w-3.5 text-[#FF3B4E]" />
                    <span>A Música local</span>
                  </button>
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => handleExportStems('daw')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/12 bg-white/6 hover:bg-white/12 text-xs font-medium text-white disabled:opacity-50"
                  >
                    <Disc3 className="h-3.5 w-3.5" />
                    <span>Exportar Stems</span>
                  </button>
                </div>
              </div>

              {/* Export Beatmaker Arrangement */}
              <div className="rounded-xl border border-white/[0.08] bg-[#09090B] p-4 space-y-3">
                <p className="text-xs font-semibold text-white flex items-center gap-2">
                  <Music className="h-4 w-4 text-[#FF5263]" />
                  <span>
                    Beatmaker Pro (
                    {playFullArrangement ? 'Arreglo completo' : activePattern.name})
                  </span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => handleExportMaster('beat', 'download')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Descargar Beat .WAV</span>
                  </button>
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => handleExportMaster('beat', 'local')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#09090B] hover:bg-[#E4E4EA] text-xs font-semibold disabled:opacity-50"
                  >
                    <FolderPlus className="h-3.5 w-3.5 text-[#FF3B4E]" />
                    <span>A Música local</span>
                  </button>
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => handleExportStems('beat')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/12 bg-white/6 hover:bg-white/12 text-xs font-medium text-white disabled:opacity-50"
                  >
                    <Disc3 className="h-3.5 w-3.5" />
                    <span>Stems (Batería / Synth)</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ==========================================
          TAB 4: MODO DJ (DOBLE DECK A / B)
         ========================================== */}
      {workspaceTab === 'dj' && (
        <DjDeckView
          localTracks={localTracks}
          onPauseMainPlayer={onPauseMainPlayer}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
