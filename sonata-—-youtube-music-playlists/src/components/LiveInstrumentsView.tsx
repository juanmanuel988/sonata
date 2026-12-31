import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CircleDot,
  Download,
  FileAudio,
  Grid2X2,
  Music2,
  Play,
  Redo2,
  Save,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Volume2,
} from 'lucide-react';
import {
  buildProgressionNotes,
  CHORD_PROGRESSIONS,
  downloadBlobFile,
  encodeMidiFile,
  INSTRUMENT_FAMILIES,
  INSTRUMENT_PRESETS,
  InstrumentFamily,
  InstrumentParams,
  InstrumentPhraseNote,
  InstrumentPreset,
  loadCustomInstrumentSounds,
  renderInstrumentPhraseToWav,
  ROOT_KEYS,
  saveCustomInstrumentSounds,
  triggerInstrumentNote,
} from '../lib/instrumentsEngine';
import { triggerHaptic } from '../lib/mobileFeatures';

import { LocalTrack } from '../lib/localAudio';
import { recordStudioCreationEvent } from '../lib/localStore';

const DIATONIC_CHORD_PADS: {
  id: string;
  roman: string;
  label: string;
  intervals: number[];
}[] = [
  { id: 'I', roman: 'I', label: 'Tónica (M)', intervals: [0, 4, 7] },
  { id: 'ii', roman: 'ii', label: 'Menor', intervals: [2, 5, 9] },
  { id: 'iii', roman: 'iii', label: 'Menor', intervals: [4, 7, 11] },
  { id: 'IV', roman: 'IV', label: 'Subdom. (M)', intervals: [5, 9, 12] },
  { id: 'V', roman: 'V', label: 'Domin. (M)', intervals: [7, 11, 14] },
  { id: 'vi', roman: 'vi', label: 'Relat. (m)', intervals: [9, 12, 16] },
  { id: 'I7', roman: 'Imaj7', label: 'Séptima', intervals: [0, 4, 7, 11] },
  { id: 'V7', roman: 'V7', label: 'Tensión', intervals: [7, 11, 14, 17] },
];

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

interface LiveInstrumentsViewProps {
  onAddToLocalLibrary?: (track: LocalTrack, playImmediately?: boolean) => void;
  onPauseMainPlayer?: () => void;
  onNotify?: (type: 'info' | 'error', text: string) => void;
}

const WHITE_KEY_MAP = [
  { offset: 0, label: 'Do', pcKey: 'A', code: 'KeyA' },
  { offset: 2, label: 'Re', pcKey: 'S', code: 'KeyS' },
  { offset: 4, label: 'Mi', pcKey: 'D', code: 'KeyD' },
  { offset: 5, label: 'Fa', pcKey: 'F', code: 'KeyF' },
  { offset: 7, label: 'Sol', pcKey: 'G', code: 'KeyG' },
  { offset: 9, label: 'La', pcKey: 'H', code: 'KeyH' },
  { offset: 11, label: 'Si', pcKey: 'J', code: 'KeyJ' },
  { offset: 12, label: 'Do+', pcKey: 'K', code: 'KeyK' },
  { offset: 14, label: 'Re+', pcKey: 'L', code: 'KeyL' },
  { offset: 16, label: 'Mi+', pcKey: 'Ñ', code: 'Semicolon' },
  { offset: 17, label: 'Fa+', pcKey: '', code: '' },
  { offset: 19, label: 'Sol+', pcKey: '', code: '' },
  { offset: 21, label: 'La+', pcKey: '', code: '' },
  { offset: 23, label: 'Si+', pcKey: '', code: '' },
];

const BLACK_KEY_MAP = [
  { offset: 1, pcKey: 'W', code: 'KeyW', afterWhiteIdx: 0 },
  { offset: 3, pcKey: 'E', code: 'KeyE', afterWhiteIdx: 1 },
  { offset: 6, pcKey: 'T', code: 'KeyT', afterWhiteIdx: 3 },
  { offset: 8, pcKey: 'Y', code: 'KeyY', afterWhiteIdx: 4 },
  { offset: 10, pcKey: 'U', code: 'KeyU', afterWhiteIdx: 5 },
  { offset: 13, pcKey: 'O', code: 'KeyO', afterWhiteIdx: 7 },
  { offset: 15, pcKey: 'P', code: 'KeyP', afterWhiteIdx: 8 },
  { offset: 18, pcKey: '', code: '', afterWhiteIdx: 10 },
  { offset: 20, pcKey: '', code: '', afterWhiteIdx: 11 },
  { offset: 22, pcKey: '', code: '', afterWhiteIdx: 12 },
];

export const LiveInstrumentsView: React.FC<LiveInstrumentsViewProps> = ({
  onAddToLocalLibrary,
  onPauseMainPlayer,
  onNotify,
}) => {
  const [familyFilter, setFamilyFilter] = useState<InstrumentFamily | 'all' | 'custom'>('all');
  const [customSounds, setCustomSounds] = useState<InstrumentPreset[]>(() =>
    loadCustomInstrumentSounds(null)
  );
  const [selectedPreset, setSelectedPreset] = useState<InstrumentPreset>(
    INSTRUMENT_PRESETS[0]
  );
  const [draftParams, setDraftParams] = useState<InstrumentParams>(
    () => ({ ...INSTRUMENT_PRESETS[0].params })
  );
  const [octave, setOctave] = useState<number>(INSTRUMENT_PRESETS[0].defaultOctave);
  const [customName, setCustomName] = useState('');
  const [activeMidiKeys, setActiveMidiKeys] = useState<number[]>([]);
  const [bpm, setBpm] = useState(110);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [countInOn, setCountInOn] = useState(true);
  const [countInNumber, setCountInNumber] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isPlayingPhrase, setIsPlayingPhrase] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [selectedProgId, setSelectedProgId] = useState(CHORD_PROGRESSIONS[1].id);
  const [selectedRootKey, setSelectedRootKey] = useState(0);
  const [midiDeviceName, setMidiDeviceName] = useState<string>('');
  const [peakLevel, setPeakLevel] = useState(0);
  const [inputMode, setInputMode] = useState<'keyboard' | 'pads'>('keyboard');
  const [activePadId, setActivePadId] = useState<string | null>(null);

  // Phrase Notes + Undo / Redo Stack
  const [phraseNotes, setPhraseNotes] = useState<InstrumentPhraseNote[]>([]);
  const [undoStack, setUndoStack] = useState<InstrumentPhraseNote[][]>([]);
  const [redoStack, setRedoStack] = useState<InstrumentPhraseNote[][]>([]);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const recordStartTimeRef = useRef<number>(0);
  const phraseTimerRef = useRef<number | null>(null);
  const metTimerRef = useRef<number | null>(null);
  const activeSoundRef = useRef<InstrumentPreset>(selectedPreset);

  const activeInstrument: InstrumentPreset = useMemo(
    () => ({
      ...selectedPreset,
      params: draftParams,
    }),
    [selectedPreset, draftParams]
  );
  activeSoundRef.current = activeInstrument;

  const ensureAudio = useCallback(() => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const master = ctx.createGain();
      master.gain.value = 0.88;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      master.connect(analyser);
      analyser.connect(ctx.destination);
      audioCtxRef.current = ctx;
      masterGainRef.current = master;
      analyserRef.current = analyser;
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return {
      ctx: audioCtxRef.current,
      out: masterGainRef.current || audioCtxRef.current.destination,
    };
  }, []);

  // Peak meter loop
  useEffect(() => {
    let rafId = 0;
    const buf = new Uint8Array(64);
    const tick = () => {
      const an = analyserRef.current;
      if (an) {
        an.getByteTimeDomainData(buf);
        let peak = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = Math.abs((buf[i] - 128) / 128);
          if (v > peak) peak = v;
        }
        setPeakLevel((prev) => (peak > prev ? peak : prev * 0.86));
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      if (phraseTimerRef.current) window.clearTimeout(phraseTimerRef.current);
      if (metTimerRef.current) window.clearInterval(metTimerRef.current);
      audioCtxRef.current?.close().catch(() => {});
    };
  }, []);

  const playMetronomeClick = useCallback(
    (accent = false) => {
      const { ctx, out } = ensureAudio();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = accent ? 1200 : 880;
      g.gain.setValueAtTime(accent ? 0.24 : 0.14, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.055);
      osc.connect(g);
      g.connect(out);
      osc.start();
      osc.stop(ctx.currentTime + 0.06);
    },
    [ensureAudio]
  );

  // Metronome interval while recording
  useEffect(() => {
    if (metTimerRef.current) {
      window.clearInterval(metTimerRef.current);
      metTimerRef.current = null;
    }
    if (!isRecording || !metronomeOn) return;
    let beat = 0;
    const ms = Math.round((60 / Math.max(40, bpm)) * 1000);
    metTimerRef.current = window.setInterval(() => {
      playMetronomeClick(beat % 4 === 0);
      beat++;
    }, ms);
    return () => {
      if (metTimerRef.current) {
        window.clearInterval(metTimerRef.current);
        metTimerRef.current = null;
      }
    };
  }, [isRecording, metronomeOn, bpm, playMetronomeClick]);

  const commitPhraseNotes = useCallback(
    (next: InstrumentPhraseNote[]) => {
      setUndoStack((prev) => [...prev.slice(-24), phraseNotes]);
      setRedoStack([]);
      setPhraseNotes(next);
    },
    [phraseNotes]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, phraseNotes]);
    setPhraseNotes(previous);
  }, [undoStack, phraseNotes]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, phraseNotes]);
    setPhraseNotes(next);
  }, [redoStack, phraseNotes]);

  const playNote = useCallback(
    (midi: number, durationSec = 0.55, velocity = 0.85) => {
      onPauseMainPlayer?.();
      triggerHaptic(8);
      const { ctx, out } = ensureAudio();
      triggerInstrumentNote(
        ctx,
        activeSoundRef.current,
        midi,
        ctx.currentTime,
        durationSec,
        velocity,
        out
      );
      setActiveMidiKeys((prev) => (prev.includes(midi) ? prev : [...prev, midi]));
      window.setTimeout(() => {
        setActiveMidiKeys((prev) => prev.filter((k) => k !== midi));
      }, 210);

      if (isRecording) {
        const elapsedSec = Math.max(0, (performance.now() - recordStartTimeRef.current) / 1000);
        const beat = Math.round(((elapsedSec * bpm) / 60) * 4) / 4; // 1/16 snap
        setPhraseNotes((prev) => [
          ...prev,
          {
            id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            midi,
            startBeat: beat,
            durationBeats: 1,
            velocity,
          },
        ]);
      }
    },
    [ensureAudio, onPauseMainPlayer, isRecording, bpm]
  );

  const playChordPad = useCallback(
    (padId: string, intervals: number[]) => {
      onPauseMainPlayer?.();
      triggerHaptic(14);
      const { ctx, out } = ensureAudio();
      const baseMidi = (octave + 1) * 12 + selectedRootKey;
      const midis = intervals.map((i) => baseMidi + i);
      const now = ctx.currentTime;
      for (const midi of midis) {
        triggerInstrumentNote(ctx, activeSoundRef.current, midi, now, 0.9, 0.78, out);
      }
      setActivePadId(padId);
      setActiveMidiKeys((prev) => Array.from(new Set([...prev, ...midis])));
      window.setTimeout(() => {
        setActivePadId((cur) => (cur === padId ? null : cur));
        setActiveMidiKeys((prev) => prev.filter((k) => !midis.includes(k)));
      }, 320);

      if (isRecording) {
        const elapsedSec = Math.max(0, (performance.now() - recordStartTimeRef.current) / 1000);
        const beat = Math.round(((elapsedSec * bpm) / 60) * 4) / 4;
        setPhraseNotes((prev) => [
          ...prev,
          ...midis.map((midi) => ({
            id: `c_${Date.now()}_${midi}_${Math.random().toString(36).slice(2, 5)}`,
            midi,
            startBeat: beat,
            durationBeats: 2,
            velocity: 0.78,
          })),
        ]);
      }
    },
    [ensureAudio, onPauseMainPlayer, octave, selectedRootKey, isRecording, bpm]
  );

  // PC keyboard shortcuts + Undo/Redo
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
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if (e.repeat) return;
      const white = WHITE_KEY_MAP.find((k) => k.code && k.code === e.code);
      if (white) {
        playNote((octave + 1) * 12 + white.offset);
        return;
      }
      const black = BLACK_KEY_MAP.find((k) => k.code && k.code === e.code);
      if (black) {
        playNote((octave + 1) * 12 + black.offset);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [octave, playNote, handleUndo, handleRedo]);

  // Optional Web MIDI controller support
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('requestMIDIAccess' in navigator)) {
      return;
    }
    let disposed = false;
    (navigator as Navigator & { requestMIDIAccess: () => Promise<MIDIAccess> })
      .requestMIDIAccess()
      .then((midiAccess) => {
        if (disposed) return;
        const bindInputs = () => {
          let firstName = '';
          midiAccess.inputs.forEach((input) => {
            if (!firstName && input.name) firstName = input.name;
            input.onmidimessage = (ev) => {
              const data = ev.data;
              if (!data || data.length < 3) return;
              const status = data[0] & 0xf0;
              const note = data[1];
              const vel = data[2];
              if (status === 0x90 && vel > 0) {
                playNote(note, 0.7, vel / 127);
              }
            };
          });
          setMidiDeviceName(firstName);
        };
        bindInputs();
        midiAccess.onstatechange = bindInputs;
      })
      .catch(() => {
        // user declined MIDI permission or unsupported
      });
    return () => {
      disposed = true;
    };
  }, [playNote]);

  const handleSelectPreset = (preset: InstrumentPreset) => {
    setSelectedPreset(preset);
    setDraftParams({ ...preset.params });
    setOctave(preset.defaultOctave);
    // Short preview chime
    onPauseMainPlayer?.();
    const { ctx, out } = ensureAudio();
    triggerInstrumentNote(ctx, preset, (preset.defaultOctave + 1) * 12, ctx.currentTime, 0.45, 0.78, out);
  };

  const handleSaveCustomSound = () => {
    const trimmed = customName.trim();
    if (!trimmed) {
      onNotify?.('error', 'Ponle un nombre a tu sonido antes de guardarlo.');
      return;
    }
    const newSound: InstrumentPreset = {
      ...selectedPreset,
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed.slice(0, 36),
      description: `Sonido personalizado basado en ${selectedPreset.name}.`,
      params: { ...draftParams },
      defaultOctave: octave,
      isCustom: true,
      basePresetId: selectedPreset.basePresetId || selectedPreset.id,
      createdAt: Date.now(),
    };
    const next = [newSound, ...customSounds].slice(0, 48);
    setCustomSounds(next);
    saveCustomInstrumentSounds(null, next);
    setSelectedPreset(newSound);
    setCustomName('');
    onNotify?.('info', `Sonido «${newSound.name}» guardado en Mis sonidos.`);
  };

  const handleDeleteCustomSound = (id: string) => {
    const next = customSounds.filter((s) => s.id !== id);
    setCustomSounds(next);
    saveCustomInstrumentSounds(null, next);
    if (selectedPreset.id === id) {
      handleSelectPreset(INSTRUMENT_PRESETS[0]);
    }
    onNotify?.('info', 'Sonido eliminado.');
  };

  const handleToggleRecord = () => {
    if (isRecording) {
      setIsRecording(false);
      setCountInNumber(null);
      onNotify?.('info', `Grabación detenida (${phraseNotes.length} notas).`);
      return;
    }
    onPauseMainPlayer?.();
    ensureAudio();
    if (countInOn) {
      let step = 4;
      setCountInNumber(step);
      playMetronomeClick(true);
      const ms = Math.round((60 / Math.max(40, bpm)) * 1000);
      const iv = window.setInterval(() => {
        step--;
        if (step <= 0) {
          window.clearInterval(iv);
          setCountInNumber(null);
          recordStartTimeRef.current = performance.now();
          setUndoStack((prev) => [...prev.slice(-24), phraseNotes]);
          setRedoStack([]);
          setIsRecording(true);
        } else {
          setCountInNumber(step);
          playMetronomeClick(false);
        }
      }, ms);
    } else {
      recordStartTimeRef.current = performance.now();
      setUndoStack((prev) => [...prev.slice(-24), phraseNotes]);
      setRedoStack([]);
      setIsRecording(true);
    }
  };

  const handlePlayPhrase = () => {
    if (isPlayingPhrase) {
      setIsPlayingPhrase(false);
      if (phraseTimerRef.current) window.clearTimeout(phraseTimerRef.current);
      return;
    }
    if (phraseNotes.length === 0) {
      onNotify?.('error', 'Primero graba algunas notas o carga una progresión de acordes.');
      return;
    }
    onPauseMainPlayer?.();
    const { ctx, out } = ensureAudio();
    const secPerBeat = 60 / Math.max(40, bpm);
    const start = ctx.currentTime + 0.04;
    let maxEnd = 0;

    for (const n of phraseNotes) {
      const dur = Math.max(0.12, n.durationBeats * secPerBeat);
      triggerInstrumentNote(
        ctx,
        activeInstrument,
        n.midi,
        start + n.startBeat * secPerBeat,
        dur,
        n.velocity,
        out
      );
      maxEnd = Math.max(maxEnd, n.startBeat * secPerBeat + dur);
    }

    setIsPlayingPhrase(true);
    phraseTimerRef.current = window.setTimeout(() => {
      setIsPlayingPhrase(false);
    }, Math.ceil((maxEnd + 0.35) * 1000));
  };

  const handleInsertProgression = () => {
    const progNotes = buildProgressionNotes(selectedProgId, selectedRootKey, octave, 2);
    commitPhraseNotes(progNotes);
    onNotify?.('info', 'Progresión de acordes cargada. ¡Pulsa Reproducir o cambia de instrumento!');
  };

  const handleExportWav = async (sendToLocal = false) => {
    if (phraseNotes.length === 0) {
      onNotify?.('error', 'Agrega o graba notas primero para exportar el audio.');
      return;
    }
    setIsExporting(true);
    try {
      const blob = await renderInstrumentPhraseToWav(activeInstrument, phraseNotes, bpm);
      const safeName = activeInstrument.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      const filename = `sonata-${safeName || 'instrumento'}.wav`;
      if (sendToLocal && onAddToLocalLibrary) {
        const objectUrl = URL.createObjectURL(blob);
        const secPerBeat = 60 / Math.max(40, bpm);
        const lastEnd = phraseNotes.reduce(
          (max, n) => Math.max(max, (n.startBeat + n.durationBeats) * secPerBeat),
          2.0
        );
        const durationSec = Math.min(90, lastEnd + activeInstrument.params.release + 1.2);
        const finalTitle = `${activeInstrument.name} · ${bpm} BPM`;
        const newTrack: LocalTrack = {
          id: `studio_inst_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          title: finalTitle,
          artist: 'Sonata Instrumentos',
          folderName: 'Creadas en Estudio',
          fileName: filename,
          fileSizeBytes: blob.size,
          durationSeconds: durationSec,
          durationFormatted: formatSeconds(durationSec),
          objectUrl,
        };
        recordStudioCreationEvent();
        onAddToLocalLibrary(newTrack, true);
        onNotify?.('info', `«${finalTitle}» añadida a Música Local y reproduciéndose.`);
      } else {
        downloadBlobFile(blob, filename);
        onNotify?.('info', `Audio WAV descargado: ${filename}`);
      }
    } catch {
      onNotify?.('error', 'No se pudo generar el archivo WAV.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportMidi = () => {
    if (phraseNotes.length === 0) {
      onNotify?.('error', 'No hay notas para exportar a MIDI.');
      return;
    }
    const blob = encodeMidiFile(phraseNotes, bpm, activeInstrument.name);
    const safeName = activeInstrument.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    downloadBlobFile(blob, `sonata-${safeName || 'melodia'}.mid`);
    onNotify?.('info', 'Archivo MIDI (.mid) descargado. Ábrelo en FL Studio, Ableton o Logic.');
  };

  const visibleInstruments = useMemo(() => {
    if (familyFilter === 'custom') return customSounds;
    if (familyFilter === 'all') return INSTRUMENT_PRESETS;
    return INSTRUMENT_PRESETS.filter((p) => p.family === familyFilter);
  }, [familyFilter, customSounds]);

  return (
    <div className="space-y-6">
      {/* Header & Family Filter */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Music2 className="h-5 w-5 text-[#FF5263]" />
              <span>Instrumentos en vivo y Creador de Sonidos</span>
            </h2>
            <p className="text-xs text-[#8E8E9B] mt-0.5">
              16 instrumentos reales sintetizados al instante en tu navegador + guarda tus propios sonidos personalizados ilimitados.
              {midiDeviceName && (
                <span className="ml-2 text-emerald-400 font-medium">
                  · Controlador MIDI: {midiDeviceName}
                </span>
              )}
            </p>
          </div>

          {/* Live Peak VU Meter */}
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#09090B] border border-white/[0.08]">
            <Volume2 className="h-3.5 w-3.5 text-[#8E8E9B]" />
            <div className="w-24 h-2 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-75 sonata-gradient-bar"
                style={{
                  width: `${Math.min(100, Math.round(peakLevel * 115))}%`,
                  backgroundColor: peakLevel > 0.85 ? '#ef4444' : 'var(--sonata-accent)',
                }}
              />
            </div>
            <span className="text-[10px] font-[var(--font-mono)] tabular-nums text-[#9898A6] w-9 text-right">
              {peakLevel > 0.01 ? `${Math.round(20 * Math.log10(peakLevel))}dB` : '-∞'}
            </span>
          </div>
        </div>

        {/* Family chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {INSTRUMENT_FAMILIES.map((fam) => {
            const active = familyFilter === fam.id;
            return (
              <button
                key={fam.id}
                type="button"
                onClick={() => setFamilyFilter(fam.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#FF3B4E] border-[#FF3B4E] text-white'
                    : 'bg-[#09090B] border-white/[0.08] text-[#B3B3BE] hover:text-white'
                }`}
              >
                {fam.label}
                {fam.id === 'custom' && customSounds.length > 0
                  ? ` (${customSounds.length})`
                  : ''}
              </button>
            );
          })}
        </div>

        {/* Instrument Grid */}
        {visibleInstruments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/12 p-6 text-center text-xs text-[#8E8E9B]">
            Aún no has guardado sonidos personalizados. Ajusta cualquier instrumento abajo y pulsa{' '}
            <strong className="text-white">Guardar mi sonido</strong>.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {visibleInstruments.map((inst) => {
              const active = selectedPreset.id === inst.id;
              return (
                <div
                  key={inst.id}
                  onClick={() => handleSelectPreset(inst)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') handleSelectPreset(inst);
                  }}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer relative ${
                    active
                      ? 'bg-white/[0.09] border-white/30 ring-1 ring-white/15'
                      : 'bg-[#14141A] border-white/[0.07] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full mt-1 shrink-0"
                      style={{ backgroundColor: inst.accentColor }}
                    />
                    <span className="text-[10px] text-[#8E8E9B] uppercase tracking-wider truncate flex-1">
                      {inst.isCustom ? 'Personalizado' : inst.familyLabel}
                    </span>
                    {inst.isCustom && (
                      <button
                        type="button"
                        aria-label={`Eliminar ${inst.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCustomSound(inst.id);
                        }}
                        className="p-0.5 text-[#8E8E9B] hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="text-xs font-bold text-white mt-1.5 truncate">
                    {inst.name}
                  </p>
                  <p className="text-[10px] text-[#8E8E9B] line-clamp-1 mt-0.5">
                    {inst.description}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Playable 2-Octave Keyboard + Transport / Recorder */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleRecord}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                isRecording
                  ? 'bg-red-500 text-white animate-pulse'
                  : 'bg-white/[0.08] hover:bg-white/[0.15] text-white'
              }`}
            >
              <CircleDot className="h-4 w-4" />
              <span>
                {countInNumber !== null
                  ? `Conteo: ${countInNumber}...`
                  : isRecording
                    ? 'Detener grabación'
                    : 'Grabar notas'}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePlayPhrase}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white transition-colors"
            >
              {isPlayingPhrase ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Detener</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Reproducir ({phraseNotes.length})</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              title="Deshacer (Ctrl+Z)"
              aria-label="Deshacer"
              className="p-2 rounded-xl border border-white/10 bg-[#09090B] text-[#B3B3BE] hover:text-white disabled:opacity-30"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="Rehacer (Ctrl+Shift+Z)"
              aria-label="Rehacer"
              className="p-2 rounded-xl border border-white/10 bg-[#09090B] text-[#B3B3BE] hover:text-white disabled:opacity-30"
            >
              <Redo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => commitPhraseNotes([])}
              disabled={phraseNotes.length === 0}
              title="Limpiar notas"
              className="p-2 rounded-xl border border-white/10 bg-[#09090B] text-[#B3B3BE] hover:text-red-400 disabled:opacity-30"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 text-[#B3B3BE]">
              <span>BPM</span>
              <input
                type="number"
                min={50}
                max={200}
                value={bpm}
                onChange={(e) =>
                  setBpm(Math.max(50, Math.min(200, Number(e.target.value) || 110)))
                }
                className="w-14 rounded-lg bg-[#09090B] border border-white/12 px-2 py-1 text-center font-[var(--font-mono)] text-white"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 text-[#B3B3BE]">
              <span>Octava</span>
              <select
                value={octave}
                onChange={(e) => setOctave(Number(e.target.value))}
                className="rounded-lg bg-[#09090B] border border-white/12 px-2 py-1 text-white"
              >
                {[2, 3, 4, 5].map((oct) => (
                  <option key={oct} value={oct}>
                    C{oct}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => setMetronomeOn((v) => !v)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                metronomeOn
                  ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/50 text-white'
                  : 'bg-[#09090B] border-white/10 text-[#8E8E9B]'
              }`}
            >
              Metrónomo
            </button>
            <button
              type="button"
              onClick={() => setCountInOn((v) => !v)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                countInOn
                  ? 'bg-[#FF3B4E]/15 border-[#FF3B4E]/50 text-white'
                  : 'bg-[#09090B] border-white/10 text-[#8E8E9B]'
              }`}
            >
              Conteo 1-4
            </button>
          </div>
        </div>

        {/* Keyboard / Thumb Chord Pads Mode Switch */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex rounded-xl border border-white/10 bg-[#09090B] p-1 gap-1">
            <button
              type="button"
              onClick={() => setInputMode('keyboard')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                inputMode === 'keyboard'
                  ? 'bg-[#FF3B4E] text-white'
                  : 'text-[#A0A0AE] hover:text-white'
              }`}
            >
              Teclado (2 octavas)
            </button>
            <button
              type="button"
              onClick={() => setInputMode('pads')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                inputMode === 'pads'
                  ? 'bg-[#FF3B4E] text-white'
                  : 'text-[#A0A0AE] hover:text-white'
              }`}
            >
              <Grid2X2 className="h-3.5 w-3.5" />
              <span>Pads de acordes</span>
            </button>
          </div>
          {inputMode === 'pads' && (
            <span className="text-[11px] text-[#8E8E9B]">
              Tonalidad: <strong className="text-white">{ROOT_KEYS.find((k) => k.semitone === selectedRootKey)?.label || 'C'}</strong> · Octava C{octave}
            </span>
          )}
        </div>

        {inputMode === 'keyboard' ? (
          /* Interactive 2-Octave Keyboard */
          <div className="relative h-40 sm:h-44 select-none rounded-xl overflow-hidden border border-white/12 bg-[#09090B] p-1">
            <div className="relative h-full w-full flex gap-0.5">
              {WHITE_KEY_MAP.map((wk) => {
                const midi = (octave + 1) * 12 + wk.offset;
                const active = activeMidiKeys.includes(midi);
                return (
                  <button
                    key={wk.offset}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      playNote(midi);
                    }}
                    className={`flex-1 h-full rounded-b-lg flex flex-col items-center justify-end pb-2 transition-colors border ${
                      active
                        ? 'bg-[#5CD8EE] border-[#5CD8EE] text-[#0F0C1B]'
                        : 'bg-[#F4F4F6] hover:bg-white border-black/15 text-[#303038]'
                    }`}
                  >
                    {wk.pcKey && (
                      <span className="text-[10px] font-bold font-[var(--font-mono)] opacity-75">
                        {wk.pcKey}
                      </span>
                    )}
                    <span className="text-[9px] font-medium opacity-60 hidden sm:inline">
                      {wk.label}
                    </span>
                  </button>
                );
              })}

              {/* Black keys overlay */}
              {BLACK_KEY_MAP.map((bk) => {
                const midi = (octave + 1) * 12 + bk.offset;
                const active = activeMidiKeys.includes(midi);
                const leftPct = ((bk.afterWhiteIdx + 1) / WHITE_KEY_MAP.length) * 100;
                return (
                  <button
                    key={bk.offset}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      playNote(midi);
                    }}
                    style={{
                      left: `calc(${leftPct}% - 2.3%)`,
                      width: '4.6%',
                    }}
                    className={`absolute top-0 h-[58%] z-10 rounded-b-lg border border-black/60 flex items-end justify-center pb-1.5 transition-colors shadow-lg ${
                      active
                        ? 'bg-[#7F48C8] text-white'
                        : 'bg-[#181820] hover:bg-[#272733] text-[#9898A6]'
                    }`}
                  >
                    {bk.pcKey && (
                      <span className="text-[9px] font-[var(--font-mono)] font-bold">
                        {bk.pcKey}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* Big Thumb-Friendly Chord Pads Grid for Phones */
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 select-none">
            {DIATONIC_CHORD_PADS.map((pad) => {
              const isActive = activePadId === pad.id;
              const rootLabel =
                ROOT_KEYS[(selectedRootKey + pad.intervals[0]) % 12]?.label || '';
              return (
                <button
                  key={pad.id}
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    playChordPad(pad.id, pad.intervals);
                  }}
                  className={`h-24 sm:h-28 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all active:scale-95 ${
                    isActive
                      ? 'bg-[#FF3B4E] border-white/60 text-white shadow-lg'
                      : 'bg-[#171720] hover:bg-[#20202C] border-white/10 text-white'
                  }`}
                >
                  <span className="text-xl font-black tracking-tight font-[var(--font-mono)]">
                    {pad.roman}
                  </span>
                  <span className="text-xs font-semibold text-white/90">
                    {rootLabel}
                  </span>
                  <span className="text-[10px] text-white/60">
                    {pad.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Chord Progression Generator + Export Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.07]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
              <Sparkles className="h-3.5 w-3.5 text-[#FF5263]" />
              <span>Progresión rápida:</span>
            </span>
            <select
              value={selectedProgId}
              onChange={(e) => setSelectedProgId(e.target.value)}
              className="rounded-lg bg-[#09090B] border border-white/12 px-2.5 py-1.5 text-xs text-white"
            >
              {CHORD_PROGRESSIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.mood})
                </option>
              ))}
            </select>
            <select
              value={selectedRootKey}
              onChange={(e) => setSelectedRootKey(Number(e.target.value))}
              className="rounded-lg bg-[#09090B] border border-white/12 px-2.5 py-1.5 text-xs text-white"
            >
              {ROOT_KEYS.map((k) => (
                <option key={k.semitone} value={k.semitone}>
                  {k.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleInsertProgression}
              className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-white transition-colors"
            >
              Generar acordes
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isExporting || phraseNotes.length === 0}
              onClick={() => handleExportWav(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 bg-[#09090B] hover:bg-white/8 text-xs font-medium text-white disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              <span>WAV</span>
            </button>
            <button
              type="button"
              disabled={phraseNotes.length === 0}
              onClick={handleExportMidi}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 bg-[#09090B] hover:bg-white/8 text-xs font-medium text-white disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              <span>MIDI (.mid)</span>
            </button>
            {onAddToLocalLibrary && (
              <button
                type="button"
                disabled={isExporting || phraseNotes.length === 0}
                onClick={() => handleExportWav(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white disabled:opacity-40"
              >
                <FileAudio className="h-3.5 w-3.5" />
                <span>Guardar en Local</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Sound Designer Rack: "Quédate con este sonido" */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sliders className="h-4 w-4 text-[#FF5263]" />
              <span>Personalizar y guardar «{selectedPreset.name}»</span>
            </h3>
            <p className="text-xs text-[#8E8E9B]">
              Ajusta el timbre a tu gusto y guárdalo para usarlo cuando quieras tocar o componer.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveCustomSound();
              }}
              placeholder="Nombre de tu sonido..."
              className="rounded-xl bg-[#09090B] border border-white/10 px-3 py-2 text-xs text-white placeholder:text-[#636370] focus:outline-none focus:border-[#FF3B4E] w-44"
            />
            <button
              type="button"
              onClick={handleSaveCustomSound}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-xs font-semibold text-white whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Guardar mi sonido</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {(
            [
              { key: 'attack', label: 'Ataque', min: 0.002, max: 1.2, step: 0.005, fmt: (v: number) => `${Math.round(v * 1000)}ms` },
              { key: 'decay', label: 'Decaimiento', min: 0.03, max: 1.8, step: 0.01, fmt: (v: number) => `${v.toFixed(2)}s` },
              { key: 'sustain', label: 'Sustain', min: 0, max: 1, step: 0.02, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { key: 'release', label: 'Liberación', min: 0.05, max: 2.2, step: 0.02, fmt: (v: number) => `${v.toFixed(2)}s` },
              { key: 'filterCutoff', label: 'Brillo (Filtro)', min: 250, max: 14000, step: 50, fmt: (v: number) => `${Math.round(v)}Hz` },
              { key: 'filterQ', label: 'Resonancia', min: 0.5, max: 10, step: 0.1, fmt: (v: number) => v.toFixed(1) },
              { key: 'vibratoDepth', label: 'Vibrato', min: 0, max: 24, step: 1, fmt: (v: number) => `${v}c` },
              { key: 'reverbMix', label: 'Reverb', min: 0, max: 0.85, step: 0.02, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { key: 'delayMix', label: 'Delay / Eco', min: 0, max: 0.65, step: 0.02, fmt: (v: number) => `${Math.round(v * 100)}%` },
              { key: 'drive', label: 'Saturación', min: 0, max: 1, step: 0.02, fmt: (v: number) => `${Math.round(v * 100)}%` },
            ] as {
              key: keyof InstrumentParams;
              label: string;
              min: number;
              max: number;
              step: number;
              fmt: (v: number) => string;
            }[]
          ).map((ctrl) => (
            <label key={ctrl.key} className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[#B3B3BE] truncate">{ctrl.label}</span>
                <span className="font-[var(--font-mono)] tabular-nums text-[11px] text-white">
                  {ctrl.fmt(draftParams[ctrl.key])}
                </span>
              </div>
              <input
                type="range"
                min={ctrl.min}
                max={ctrl.max}
                step={ctrl.step}
                value={draftParams[ctrl.key]}
                onChange={(e) =>
                  setDraftParams((prev) => ({
                    ...prev,
                    [ctrl.key]: Number(e.target.value),
                  }))
                }
                className="w-full accent-[#FF3B4E]"
              />
            </label>
          ))}
        </div>
      </section>
    </div>
  );
};
