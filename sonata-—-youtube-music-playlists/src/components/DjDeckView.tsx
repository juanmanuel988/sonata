import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Disc3,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Upload,
} from 'lucide-react';
import {
  decodeAudioFromFile,
  decodeAudioFromUrl,
  extractWaveformPeaks,
} from '../lib/audioStudio';
import { LocalTrack } from '../lib/localAudio';
import { detectAudioBpmFromBuffer } from '../lib/localStore';

interface DjDeckViewProps {
  localTracks: LocalTrack[];
  onPauseMainPlayer?: () => void;
  onNotify: (type: 'info' | 'error', text: string) => void;
}

interface DeckState {
  title: string;
  buffer: AudioBuffer | null;
  peaks: number[];
  bpm: number;
  isPlaying: boolean;
  positionSec: number;
  cueSec: number;
  rate: number;
  gain: number;
  eqLowDb: number;
  eqMidDb: number;
  eqHighDb: number;
  filterValue: number; // -1 (LPF) .. 0 (bypass) .. +1 (HPF)
}

interface DeckRuntimeNodes {
  source: AudioBufferSourceNode | null;
  lowFilter: BiquadFilterNode;
  midFilter: BiquadFilterNode;
  highFilter: BiquadFilterNode;
  djFilter: BiquadFilterNode;
  deckGain: GainNode;
  crossfadeGain: GainNode;
  ctxStartTime: number;
  offsetSec: number;
}

function createInitialDeck(): DeckState {
  return {
    title: 'Sin pista cargada',
    buffer: null,
    peaks: [],
    bpm: 120,
    isPlaying: false,
    positionSec: 0,
    cueSec: 0,
    rate: 1,
    gain: 0.9,
    eqLowDb: 0,
    eqMidDb: 0,
    eqHighDb: 0,
    filterValue: 0,
  };
}

function formatDeckTime(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

export const DjDeckView: React.FC<DjDeckViewProps> = ({
  localTracks,
  onPauseMainPlayer,
  onNotify,
}) => {
  const [deckA, setDeckA] = useState<DeckState>(createInitialDeck);
  const [deckB, setDeckB] = useState<DeckState>(createInitialDeck);
  const [crossfader, setCrossfader] = useState(0.5); // 0 = full A, 0.5 = center, 1 = full B
  const [masterVol, setMasterVol] = useState(0.9);

  const fileAInputRef = useRef<HTMLInputElement | null>(null);
  const fileBInputRef = useRef<HTMLInputElement | null>(null);

  const ctxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const runtimeRef = useRef<{
    A: DeckRuntimeNodes | null;
    B: DeckRuntimeNodes | null;
  }>({ A: null, B: null });
  const rafRef = useRef<number | null>(null);

  const deckARef = useRef(deckA);
  deckARef.current = deckA;
  const deckBRef = useRef(deckB);
  deckBRef.current = deckB;

  const ensureDjAudioGraph = useCallback(async () => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;

    if (!ctxRef.current || ctxRef.current.state === 'closed') {
      const ctx = new AudioCtx();
      ctxRef.current = ctx;

      const master = ctx.createGain();
      master.gain.value = masterVol;
      master.connect(ctx.destination);
      masterGainRef.current = master;

      const buildDeckChannel = (): DeckRuntimeNodes => {
        const lowFilter = ctx.createBiquadFilter();
        lowFilter.type = 'lowshelf';
        lowFilter.frequency.value = 180;

        const midFilter = ctx.createBiquadFilter();
        midFilter.type = 'peaking';
        midFilter.frequency.value = 1000;
        midFilter.Q.value = 0.9;

        const highFilter = ctx.createBiquadFilter();
        highFilter.type = 'highshelf';
        highFilter.frequency.value = 4800;

        const djFilter = ctx.createBiquadFilter();
        djFilter.type = 'allpass';
        djFilter.frequency.value = 1000;

        const deckGain = ctx.createGain();
        const crossfadeGain = ctx.createGain();

        lowFilter.connect(midFilter);
        midFilter.connect(highFilter);
        highFilter.connect(djFilter);
        djFilter.connect(deckGain);
        deckGain.connect(crossfadeGain);
        crossfadeGain.connect(master);

        return {
          source: null,
          lowFilter,
          midFilter,
          highFilter,
          djFilter,
          deckGain,
          crossfadeGain,
          ctxStartTime: 0,
          offsetSec: 0,
        };
      };

      runtimeRef.current = {
        A: buildDeckChannel(),
        B: buildDeckChannel(),
      };
    }

    if (ctxRef.current.state === 'suspended') {
      await ctxRef.current.resume();
    }
    return ctxRef.current;
  }, [masterVol]);

  const stopDeckSource = useCallback((side: 'A' | 'B') => {
    const node = runtimeRef.current[side];
    if (node?.source) {
      try {
        node.source.onended = null;
        node.source.stop();
        node.source.disconnect();
      } catch {
        // ignore
      }
      node.source = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      stopDeckSource('A');
      stopDeckSource('B');
      ctxRef.current?.close().catch(() => {});
    };
  }, [stopDeckSource]);

  // Sync live EQ, filter, rate, gain, and equal-power crossfader
  useEffect(() => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (masterGainRef.current) {
      masterGainRef.current.gain.setTargetAtTime(masterVol, now, 0.02);
    }

    const syncSide = (side: 'A' | 'B', d: DeckState, xfGain: number) => {
      const rt = runtimeRef.current[side];
      if (!rt) return;
      rt.lowFilter.gain.setTargetAtTime(d.eqLowDb, now, 0.02);
      rt.midFilter.gain.setTargetAtTime(d.eqMidDb, now, 0.02);
      rt.highFilter.gain.setTargetAtTime(d.eqHighDb, now, 0.02);
      rt.deckGain.gain.setTargetAtTime(d.gain, now, 0.02);
      rt.crossfadeGain.gain.setTargetAtTime(xfGain, now, 0.02);

      if (Math.abs(d.filterValue) < 0.04) {
        rt.djFilter.type = 'allpass';
      } else if (d.filterValue < 0) {
        rt.djFilter.type = 'lowpass';
        const freq = 220 * Math.pow(80, 1 + d.filterValue);
        rt.djFilter.frequency.setTargetAtTime(
          Math.max(180, Math.min(18000, freq)),
          now,
          0.025
        );
        rt.djFilter.Q.value = 1.6;
      } else {
        rt.djFilter.type = 'highpass';
        const freq = 60 * Math.pow(90, d.filterValue);
        rt.djFilter.frequency.setTargetAtTime(
          Math.max(40, Math.min(8500, freq)),
          now,
          0.025
        );
        rt.djFilter.Q.value = 1.6;
      }

      if (rt.source) {
        rt.source.playbackRate.setTargetAtTime(d.rate, now, 0.02);
      }
    };

    const gainA = Math.cos(crossfader * Math.PI * 0.5);
    const gainB = Math.sin(crossfader * Math.PI * 0.5);
    syncSide('A', deckA, gainA);
    syncSide('B', deckB, gainB);
  }, [deckA, deckB, crossfader, masterVol]);

  // Playhead updater loop while either deck plays
  useEffect(() => {
    if (!deckA.isPlaying && !deckB.isPlaying) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    const tick = () => {
      const ctx = ctxRef.current;
      if (ctx) {
        if (deckARef.current.isPlaying && runtimeRef.current.A && deckARef.current.buffer) {
          const rt = runtimeRef.current.A;
          const pos =
            rt.offsetSec +
            (ctx.currentTime - rt.ctxStartTime) * deckARef.current.rate;
          setDeckA((prev) => ({
            ...prev,
            positionSec: Math.min(prev.buffer?.duration || 0, pos),
          }));
        }
        if (deckBRef.current.isPlaying && runtimeRef.current.B && deckBRef.current.buffer) {
          const rt = runtimeRef.current.B;
          const pos =
            rt.offsetSec +
            (ctx.currentTime - rt.ctxStartTime) * deckBRef.current.rate;
          setDeckB((prev) => ({
            ...prev,
            positionSec: Math.min(prev.buffer?.duration || 0, pos),
          }));
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [deckA.isPlaying, deckB.isPlaying]);

  const startDeckAt = async (side: 'A' | 'B', startSec: number) => {
    const state = side === 'A' ? deckARef.current : deckBRef.current;
    const setState = side === 'A' ? setDeckA : setDeckB;
    if (!state.buffer) return;

    onPauseMainPlayer?.();
    const ctx = await ensureDjAudioGraph();
    stopDeckSource(side);

    const rt = runtimeRef.current[side];
    if (!rt) return;

    const clampedStart = Math.max(
      0,
      Math.min(startSec, Math.max(0, state.buffer.duration - 0.05))
    );
    const src = ctx.createBufferSource();
    src.buffer = state.buffer;
    src.playbackRate.value = state.rate;
    src.connect(rt.lowFilter);

    rt.source = src;
    rt.ctxStartTime = ctx.currentTime;
    rt.offsetSec = clampedStart;

    src.onended = () => {
      if (rt.source === src) {
        rt.source = null;
        setState((prev) => ({ ...prev, isPlaying: false, positionSec: 0 }));
      }
    };

    src.start(0, clampedStart);
    setState((prev) => ({ ...prev, isPlaying: true, positionSec: clampedStart }));
  };

  const togglePlayDeck = async (side: 'A' | 'B') => {
    const state = side === 'A' ? deckARef.current : deckBRef.current;
    const setState = side === 'A' ? setDeckA : setDeckB;
    if (!state.buffer) {
      onNotify('error', `Carga una canción en Deck ${side} primero.`);
      return;
    }

    if (state.isPlaying) {
      const ctx = ctxRef.current;
      const rt = runtimeRef.current[side];
      const exactPos =
        ctx && rt
          ? rt.offsetSec + (ctx.currentTime - rt.ctxStartTime) * state.rate
          : state.positionSec;
      stopDeckSource(side);
      setState((prev) => ({
        ...prev,
        isPlaying: false,
        positionSec: Math.min(prev.buffer?.duration || 0, exactPos),
      }));
    } else {
      await startDeckAt(side, state.positionSec);
    }
  };

  const handleLoadDeck = async (
    side: 'A' | 'B',
    source: { file?: File; localTrack?: LocalTrack }
  ) => {
    const setState = side === 'A' ? setDeckA : setDeckB;
    try {
      const buffer = source.file
        ? await decodeAudioFromFile(source.file)
        : source.localTrack
        ? await decodeAudioFromUrl(source.localTrack.objectUrl)
        : null;
      if (!buffer) return;

      stopDeckSource(side);
      const title =
        source.localTrack?.title ||
        source.file?.name.replace(/\.[^/.]+$/, '') ||
        `Pista Deck ${side}`;
      const bpm =
        source.localTrack?.bpm && source.localTrack.bpm > 0
          ? source.localTrack.bpm
          : detectAudioBpmFromBuffer(buffer);
      const peaks = extractWaveformPeaks(buffer, 160);

      setState({
        ...createInitialDeck(),
        title,
        buffer,
        peaks,
        bpm,
      });
      onNotify('info', `«${title}» (${bpm} BPM) cargado en Deck ${side}.`);
    } catch {
      onNotify('error', `No se pudo cargar el audio en Deck ${side}.`);
    }
  };

  const handleSyncDeck = (side: 'A' | 'B') => {
    const target = side === 'A' ? deckBRef.current : deckARef.current;
    const current = side === 'A' ? deckARef.current : deckBRef.current;
    const setCurrent = side === 'A' ? setDeckA : setDeckB;
    if (!current.buffer || !target.buffer || current.bpm <= 0) return;

    const targetEffectiveBpm = target.bpm * target.rate;
    const nextRate = Math.max(
      0.75,
      Math.min(1.25, targetEffectiveBpm / current.bpm)
    );
    setCurrent((prev) => ({ ...prev, rate: nextRate }));
    onNotify(
      'info',
      `Deck ${side} sincronizado a ${Math.round(targetEffectiveBpm)} BPM.`
    );
  };

  const renderDeck = (side: 'A' | 'B', deck: DeckState, setDeck: React.Dispatch<React.SetStateAction<DeckState>>) => {
    const effectiveBpm = Math.round(deck.bpm * deck.rate);
    const dur = deck.buffer?.duration || 1;
    const progressPct = Math.min(100, Math.max(0, (deck.positionSec / dur) * 100));

    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#111115] p-4 sm:p-5 space-y-4">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`h-8 w-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
                side === 'A'
                  ? 'bg-[#FF3B4E] text-white'
                  : 'bg-white text-[#09090B]'
              }`}
            >
              {side}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate max-w-[200px]">
                {deck.title}
              </p>
              <p className="text-[11px] text-[#8E8E9B] font-[var(--font-mono)] tabular-nums">
                {deck.buffer
                  ? `${effectiveBpm} BPM · ${formatDeckTime(deck.positionSec)} / ${formatDeckTime(dur)}`
                  : 'Carga un archivo o pista local'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                (side === 'A' ? fileAInputRef : fileBInputRef).current?.click()
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/12 bg-[#09090B] hover:bg-white/10 text-[11px] font-medium text-white whitespace-nowrap shrink-0"
            >
              <Upload className="h-3 w-3 text-[#FF5263]" />
              <span>Archivo</span>
            </button>

            {localTracks.length > 0 && (
              <select
                value=""
                onChange={(e) => {
                  const found = localTracks.find((t) => t.id === e.target.value);
                  if (found) handleLoadDeck(side, { localTrack: found });
                }}
                aria-label={`Elegir canción para Deck ${side}`}
                className="rounded-lg bg-[#09090B] border border-white/12 px-2 py-1.5 text-[11px] text-white max-w-[140px]"
              >
                <option value="">Pista local…</option>
                {localTracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Clickable Waveform Display */}
        <div
          onClick={(e) => {
            if (!deck.buffer) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
            const targetSec = frac * deck.buffer.duration;
            if (deck.isPlaying) {
              startDeckAt(side, targetSec);
            } else {
              setDeck((prev) => ({ ...prev, positionSec: targetSec }));
            }
          }}
          title="Haz clic para saltar a cualquier punto"
          className="relative h-16 rounded-xl border border-white/[0.08] bg-[#09090B] px-2 flex items-center gap-[2px] overflow-hidden cursor-pointer"
        >
          {deck.peaks.length === 0 ? (
            <div className="w-full text-center text-[11px] text-[#636370]">
              Sin forma de onda
            </div>
          ) : (
            deck.peaks.map((pk, idx) => {
              const barPct = (idx / deck.peaks.length) * 100;
              const passed = barPct <= progressPct;
              return (
                <div
                  key={idx}
                  className="flex-1 rounded-full transition-colors"
                  style={{
                    height: `${Math.max(10, Math.round(pk * 85))}%`,
                    backgroundColor: passed
                      ? side === 'A'
                        ? '#FF3B4E'
                        : '#FFFFFF'
                      : 'rgba(255,255,255,0.2)',
                  }}
                />
              );
            })
          )}
          {deck.buffer && (
            <div
              className="absolute inset-y-0 w-0.5 bg-white pointer-events-none"
              style={{ left: `${progressPct}%` }}
            />
          )}
        </div>

        {/* Transport & Sync Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => togglePlayDeck(side)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                deck.isPlaying
                  ? 'bg-[#FF3B4E] text-white'
                  : 'bg-white text-[#09090B] hover:bg-[#E4E4EA]'
              }`}
            >
              {deck.isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5 fill-current" />
                  <span>Pausar</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Play</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!deck.buffer}
              onClick={() => {
                if (deck.isPlaying) {
                  startDeckAt(side, deck.cueSec);
                } else {
                  setDeck((prev) => ({ ...prev, cueSec: prev.positionSec }));
                  onNotify(
                    'info',
                    `Punto CUE fijado en ${formatDeckTime(deck.positionSec)} (Deck ${side}).`
                  );
                }
              }}
              className="px-3 py-2 rounded-xl border border-white/12 bg-[#09090B] hover:bg-white/10 text-xs font-semibold text-white disabled:opacity-40 whitespace-nowrap"
            >
              CUE
            </button>

            <button
              type="button"
              disabled={!deck.buffer || !(side === 'A' ? deckB.buffer : deckA.buffer)}
              onClick={() => handleSyncDeck(side)}
              className="px-3 py-2 rounded-xl border border-white/12 bg-[#09090B] hover:border-[#FF3B4E]/50 text-xs font-semibold text-[#FF8A96] disabled:opacity-40 whitespace-nowrap"
            >
              Sync BPM
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!deck.buffer}
              onClick={() => {
                const target = Math.max(0, deck.positionSec - 0.08);
                if (deck.isPlaying) startDeckAt(side, target);
                else setDeck((p) => ({ ...p, positionSec: target }));
              }}
              className="px-2 py-1.5 rounded-lg bg-[#09090B] border border-white/10 text-[11px] font-[var(--font-mono)] text-[#B3B3BE] hover:text-white disabled:opacity-40"
            >
              -80ms
            </button>
            <button
              type="button"
              disabled={!deck.buffer}
              onClick={() => {
                const target = Math.min(dur, deck.positionSec + 0.08);
                if (deck.isPlaying) startDeckAt(side, target);
                else setDeck((p) => ({ ...p, positionSec: target }));
              }}
              className="px-2 py-1.5 rounded-lg bg-[#09090B] border border-white/10 text-[11px] font-[var(--font-mono)] text-[#B3B3BE] hover:text-white disabled:opacity-40"
            >
              +80ms
            </button>
          </div>
        </div>

        {/* Tempo, Filter, 3-Band EQ & Gain */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs pt-1 border-t border-white/[0.06]">
          <label className="space-y-1">
            <div className="flex justify-between text-[#9898A6]">
              <span>Tempo / Pitch</span>
              <span className="font-[var(--font-mono)] tabular-nums text-white">
                {((deck.rate - 1) * 100 >= 0 ? '+' : '') +
                  ((deck.rate - 1) * 100).toFixed(1)}
                %
              </span>
            </div>
            <input
              type="range"
              min={0.75}
              max={1.25}
              step={0.005}
              value={deck.rate}
              onChange={(e) =>
                setDeck((p) => ({ ...p, rate: parseFloat(e.target.value) }))
              }
              className="w-full accent-[#FF3B4E]"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-[#9898A6]">
              <span>Filtro DJ</span>
              <span className="font-[var(--font-mono)] tabular-nums text-white">
                {Math.abs(deck.filterValue) < 0.04
                  ? 'Off'
                  : deck.filterValue < 0
                  ? 'LPF'
                  : 'HPF'}
              </span>
            </div>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.02}
              value={deck.filterValue}
              onChange={(e) =>
                setDeck((p) => ({ ...p, filterValue: parseFloat(e.target.value) }))
              }
              className="w-full accent-[#FF3B4E]"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-[#9898A6]">
              <span>Volumen Deck</span>
              <span className="font-[var(--font-mono)] tabular-nums text-white">
                {Math.round(deck.gain * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1.3}
              step={0.02}
              value={deck.gain}
              onChange={(e) =>
                setDeck((p) => ({ ...p, gain: parseFloat(e.target.value) }))
              }
              className="w-full accent-[#FF3B4E]"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-[#9898A6]">
              <span>Graves</span>
              <span className="font-[var(--font-mono)] tabular-nums text-white">
                {deck.eqLowDb > 0 ? `+${deck.eqLowDb}` : deck.eqLowDb} dB
              </span>
            </div>
            <input
              type="range"
              min={-18}
              max={9}
              step={0.5}
              value={deck.eqLowDb}
              onChange={(e) =>
                setDeck((p) => ({ ...p, eqLowDb: parseFloat(e.target.value) }))
              }
              className="w-full accent-[#FF3B4E]"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-[#9898A6]">
              <span>Medios</span>
              <span className="font-[var(--font-mono)] tabular-nums text-white">
                {deck.eqMidDb > 0 ? `+${deck.eqMidDb}` : deck.eqMidDb} dB
              </span>
            </div>
            <input
              type="range"
              min={-18}
              max={9}
              step={0.5}
              value={deck.eqMidDb}
              onChange={(e) =>
                setDeck((p) => ({ ...p, eqMidDb: parseFloat(e.target.value) }))
              }
              className="w-full accent-[#FF3B4E]"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-[#9898A6]">
              <span>Agudos</span>
              <span className="font-[var(--font-mono)] tabular-nums text-white">
                {deck.eqHighDb > 0 ? `+${deck.eqHighDb}` : deck.eqHighDb} dB
              </span>
            </div>
            <input
              type="range"
              min={-18}
              max={9}
              step={0.5}
              value={deck.eqHighDb}
              onChange={(e) =>
                setDeck((p) => ({ ...p, eqHighDb: parseFloat(e.target.value) }))
              }
              className="w-full accent-[#FF3B4E]"
            />
          </label>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <input
        ref={fileAInputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleLoadDeck('A', { file: f });
          e.target.value = '';
        }}
      />
      <input
        ref={fileBInputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleLoadDeck('B', { file: f });
          e.target.value = '';
        }}
      />

      {/* Two Decks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {renderDeck('A', deckA, setDeckA)}
        {renderDeck('B', deckB, setDeckB)}
      </div>

      {/* Central Crossfader & Master Console */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-2.5 text-xs text-[#9898A6] shrink-0">
          <Disc3 className="h-4 w-4 text-[#FF5263]" />
          <span>Mezclador Doble Deck · 100% offline Web Audio</span>
        </div>

        <div className="flex-1 w-full max-w-md space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-[#FF5263]">Deck A</span>
            <button
              type="button"
              onClick={() => setCrossfader(0.5)}
              className="inline-flex items-center gap-1 text-[11px] text-[#9898A6] hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Centro</span>
            </button>
            <span className="text-white">Deck B</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={crossfader}
            aria-label="Crossfader Deck A a Deck B"
            onChange={(e) => setCrossfader(parseFloat(e.target.value))}
            className="w-full accent-[#FF3B4E]"
          />
        </div>

        <label className="flex items-center gap-2.5 text-xs shrink-0">
          <Sliders className="h-3.5 w-3.5 text-[#9898A6]" />
          <span className="text-[#9898A6]">Máster:</span>
          <input
            type="range"
            min={0}
            max={1.25}
            step={0.02}
            value={masterVol}
            onChange={(e) => setMasterVol(parseFloat(e.target.value))}
            className="w-24 accent-[#FF3B4E]"
          />
          <span className="font-[var(--font-mono)] tabular-nums text-white w-9">
            {Math.round(masterVol * 100)}%
          </span>
        </label>
      </section>
    </div>
  );
};
