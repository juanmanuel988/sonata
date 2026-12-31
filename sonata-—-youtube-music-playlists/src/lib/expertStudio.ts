import {
  createReverbImpulse,
  decodeAudioFromFile,
  decodeAudioFromUrl,
  DRUM_TRACKS,
  DrumId,
  encodeAudioBufferToWav,
  extractWaveformPeaks,
  midiToFreq,
  triggerDrumSound,
} from './audioStudio';

// ==========================================
// DATA MODELS: EXPERT DAW & PRO BEATMAKER
// ==========================================

export type WaveformType = 'sine' | 'triangle' | 'sawtooth' | 'square';

export interface SynthPatch {
  name: string;
  osc1Wave: WaveformType;
  osc2Wave: WaveformType;
  osc2DetuneCents: number;
  osc2Mix: number; // 0..1
  attackSec: number;
  decaySec: number;
  sustainLevel: number; // 0..1
  releaseSec: number;
  filterCutoffHz: number;
  filterQ: number;
}

export const SYNTH_PRESETS: SynthPatch[] = [
  {
    name: 'Teclas Lo-Fi',
    osc1Wave: 'triangle',
    osc2Wave: 'sine',
    osc2DetuneCents: 6,
    osc2Mix: 0.45,
    attackSec: 0.015,
    decaySec: 0.25,
    sustainLevel: 0.45,
    releaseSec: 0.35,
    filterCutoffHz: 2200,
    filterQ: 1.1,
  },
  {
    name: 'Super Saw Lead',
    osc1Wave: 'sawtooth',
    osc2Wave: 'sawtooth',
    osc2DetuneCents: 18,
    osc2Mix: 0.75,
    attackSec: 0.02,
    decaySec: 0.2,
    sustainLevel: 0.78,
    releaseSec: 0.3,
    filterCutoffHz: 5200,
    filterQ: 2.2,
  },
  {
    name: 'Bajo Sub / Reese',
    osc1Wave: 'sawtooth',
    osc2Wave: 'sine',
    osc2DetuneCents: -10,
    osc2Mix: 0.8,
    attackSec: 0.01,
    decaySec: 0.22,
    sustainLevel: 0.7,
    releaseSec: 0.22,
    filterCutoffHz: 620,
    filterQ: 3.5,
  },
  {
    name: 'Pad Atmosférico',
    osc1Wave: 'sawtooth',
    osc2Wave: 'triangle',
    osc2DetuneCents: 14,
    osc2Mix: 0.6,
    attackSec: 0.18,
    decaySec: 0.4,
    sustainLevel: 0.85,
    releaseSec: 0.85,
    filterCutoffHz: 1800,
    filterQ: 1.4,
  },
  {
    name: 'Pluck Ácido',
    osc1Wave: 'square',
    osc2Wave: 'sawtooth',
    osc2DetuneCents: 8,
    osc2Mix: 0.5,
    attackSec: 0.006,
    decaySec: 0.18,
    sustainLevel: 0.15,
    releaseSec: 0.18,
    filterCutoffHz: 3400,
    filterQ: 4.5,
  },
];

export interface PianoRollNote {
  id: string;
  midi: number; // e.g. 48 (C3) .. 83 (B5)
  step: number; // 0..(patternLength-1)
  lengthSteps: number; // 1..patternLength
  velocity: number; // 0.2..1.0
}

export interface ExpertDrumStep {
  active: boolean;
  velocity: number; // 0.2..1.0
}

export interface CustomSampleSlot {
  id: string; // 'sampler_1' | 'sampler_2'
  name: string;
  buffer: AudioBuffer | null;
}

export type ExpertBeatTrackId = DrumId | 'sampler_1' | 'sampler_2';

export interface ExpertPattern {
  id: string;
  name: string;
  lengthSteps: 16 | 32;
  drums: Record<ExpertBeatTrackId, ExpertDrumStep[]>;
  notes: PianoRollNote[];
}

export interface TrackEqSettings {
  lowShelfDb: number; // 80 Hz
  lowMidDb: number; // 250 Hz
  midDb: number; // 1000 Hz
  highMidDb: number; // 4000 Hz
  highShelfDb: number; // 10000 Hz
}

export interface MasterEffectsSettings {
  eq: TrackEqSettings;
  compressorEnabled: boolean;
  compThresholdDb: number; // -40..0
  compRatio: number; // 1..20
  delayEnabled: boolean;
  delayDivision: '1/4' | '1/8' | '3/16' | '1/16';
  delayFeedback: number; // 0..0.8
  delayMix: number; // 0..0.85
  reverbMix: number; // 0..1
  driveAmount: number; // 0..1
  effect8d: boolean;
  masterGain: number; // 0.2..1.5
  normalizeOnExport: boolean;
  exportSampleRate: 44100 | 48000;
}

export interface ExpertAudioClip {
  id: string;
  name: string;
  buffer: AudioBuffer;
  peaks: number[];
  startTimeSec: number; // Position on timeline
  offsetSec: number; // Trim start inside source buffer
  durationSec: number; // Active length on timeline (at 1.0x before speed)
  fadeInSec: number;
  fadeOutSec: number;
  playbackRate: number; // 0.5..1.6
  semitones: number; // -12..+12 independent pitch shift
  gain: number; // 0.1..1.5
  // Cached pitched buffer when semitones != 0
  pitchedCacheKey?: string;
  pitchedBuffer?: AudioBuffer;
}

export interface ExpertDawTrack {
  id: string;
  name: string;
  volume: number; // 0..1.5
  pan: number; // -1..+1
  muted: boolean;
  solo: boolean;
  highPassHz: number; // 20..2000
  lowPassHz: number; // 1000..20000
  reverbSend: number; // 0..1
  delaySend: number; // 0..1
  eq: TrackEqSettings;
  clips: ExpertAudioClip[];
}

export interface ExpertProjectSummary {
  id: string;
  name: string;
  bpm: number;
  updatedAt: number;
  trackCount: number;
  patternCount: number;
}

// ==========================================
// DEFAULTS & HELPERS
// ==========================================

export function createDefaultEq(): TrackEqSettings {
  return {
    lowShelfDb: 0,
    lowMidDb: 0,
    midDb: 0,
    highMidDb: 0,
    highShelfDb: 0,
  };
}

export function createDefaultMasterFx(): MasterEffectsSettings {
  return {
    eq: createDefaultEq(),
    compressorEnabled: true,
    compThresholdDb: -12,
    compRatio: 3.5,
    delayEnabled: false,
    delayDivision: '1/8',
    delayFeedback: 0.35,
    delayMix: 0.22,
    reverbMix: 0.18,
    driveAmount: 0,
    effect8d: false,
    masterGain: 1,
    normalizeOnExport: true,
    exportSampleRate: 44100,
  };
}

export function createEmptyExpertPattern(
  id: string,
  name: string,
  lengthSteps: 16 | 32 = 16
): ExpertPattern {
  const makeRow = (): ExpertDrumStep[] =>
    Array.from({ length: 32 }, () => ({ active: false, velocity: 0.85 }));

  return {
    id,
    name,
    lengthSteps,
    drums: {
      kick: makeRow(),
      snare: makeRow(),
      clap: makeRow(),
      hihat_closed: makeRow(),
      hihat_open: makeRow(),
      bass808: makeRow(),
      sampler_1: makeRow(),
      sampler_2: makeRow(),
    },
    notes: [],
  };
}

export function createStarterExpertPatterns(): ExpertPattern[] {
  const patA = createEmptyExpertPattern('pat_a', 'Patrón A · Base', 16);
  [0, 3, 8, 10].forEach((i) => (patA.drums.kick[i] = { active: true, velocity: 0.95 }));
  [4, 12].forEach((i) => (patA.drums.snare[i] = { active: true, velocity: 0.88 }));
  [0, 2, 4, 6, 8, 10, 12, 14].forEach(
    (i) => (patA.drums.hihat_closed[i] = { active: true, velocity: i % 4 === 0 ? 0.8 : 0.55 })
  );
  [0, 8].forEach((i) => (patA.drums.bass808[i] = { active: true, velocity: 0.9 }));

  // C Minor 7th chord stab + melody
  patA.notes = [
    { id: 'n1', midi: 60, step: 0, lengthSteps: 3, velocity: 0.72 },
    { id: 'n2', midi: 63, step: 0, lengthSteps: 3, velocity: 0.65 },
    { id: 'n3', midi: 67, step: 0, lengthSteps: 3, velocity: 0.65 },
    { id: 'n4', midi: 70, step: 4, lengthSteps: 2, velocity: 0.75 },
    { id: 'n5', midi: 67, step: 8, lengthSteps: 3, velocity: 0.7 },
    { id: 'n6', midi: 65, step: 12, lengthSteps: 2, velocity: 0.72 },
  ];

  const patB = createEmptyExpertPattern('pat_b', 'Patrón B · Coro', 16);
  [0, 6, 8, 10, 14].forEach(
    (i) => (patB.drums.kick[i] = { active: true, velocity: 0.98 })
  );
  [4, 12].forEach((i) => {
    patB.drums.snare[i] = { active: true, velocity: 0.92 };
    patB.drums.clap[i] = { active: true, velocity: 0.8 };
  });
  for (let i = 0; i < 16; i++) {
    patB.drums.hihat_closed[i] = {
      active: i !== 14,
      velocity: i % 2 === 0 ? 0.85 : 0.48,
    };
  }
  patB.drums.hihat_open[14] = { active: true, velocity: 0.78 };
  [0, 6, 8, 13].forEach((i) => (patB.drums.bass808[i] = { active: true, velocity: 0.95 }));
  patB.notes = [
    { id: 'b1', midi: 60, step: 0, lengthSteps: 2, velocity: 0.8 },
    { id: 'b2', midi: 67, step: 0, lengthSteps: 2, velocity: 0.72 },
    { id: 'b3', midi: 72, step: 2, lengthSteps: 2, velocity: 0.82 },
    { id: 'b4', midi: 70, step: 4, lengthSteps: 2, velocity: 0.76 },
    { id: 'b5', midi: 68, step: 8, lengthSteps: 3, velocity: 0.78 },
    { id: 'b6', midi: 63, step: 8, lengthSteps: 3, velocity: 0.68 },
    { id: 'b7', midi: 67, step: 12, lengthSteps: 3, velocity: 0.78 },
  ];

  return [patA, patB];
}

export function createDawTrack(index: number, name?: string): ExpertDawTrack {
  return {
    id: `trk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: name || `Pista ${index}`,
    volume: 1,
    pan: 0,
    muted: false,
    solo: false,
    highPassHz: 20,
    lowPassHz: 20000,
    reverbSend: 0.12,
    delaySend: 0,
    eq: createDefaultEq(),
    clips: [],
  };
}

export async function createClipFromFileOrUrl(params: {
  file?: File;
  url?: string;
  name: string;
  startTimeSec?: number;
}): Promise<ExpertAudioClip> {
  const buffer = params.file
    ? await decodeAudioFromFile(params.file)
    : params.url
    ? await decodeAudioFromUrl(params.url)
    : (() => {
        throw new Error('Falta fuente de audio');
      })();

  return {
    id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: params.name,
    buffer,
    peaks: extractWaveformPeaks(buffer, 140),
    startTimeSec: params.startTimeSec ?? 0,
    offsetSec: 0,
    durationSec: buffer.duration,
    fadeInSec: 0,
    fadeOutSec: 0,
    playbackRate: 1,
    semitones: 0,
    gain: 1,
  };
}

// ==========================================
// GRANULAR OVERLAP-ADD PITCH SHIFTER (INDEPENDENT FROM SPEED)
// ==========================================

export function getClipEffectiveDuration(clip: ExpertAudioClip): number {
  return Math.max(0.05, clip.durationSec / Math.max(0.25, clip.playbackRate));
}

export function pitchShiftAudioBuffer(
  source: AudioBuffer,
  semitones: number,
  playbackRate: number
): AudioBuffer {
  if (Math.abs(semitones) < 0.05) {
    return source;
  }

  // To shift pitch by S semitones while preserving playbackRate, we use granular OLA
  // time-stretch factor = 2^(S/12), then when played back at playbackRate * 2^(S/12),
  // speed matches playbackRate and pitch shifts cleanly by S semitones!
  const pitchRatio = Math.pow(2, semitones / 12);
  const stretchFactor = pitchRatio;

  const numChannels = source.numberOfChannels;
  const sampleRate = source.sampleRate;
  const inLength = source.length;
  const outLength = Math.max(256, Math.floor(inLength * stretchFactor));

  const ctx = new OfflineAudioContext(numChannels, outLength, sampleRate);
  const outBuffer = ctx.createBuffer(numChannels, outLength, sampleRate);

  const grainSize = 2048;
  const analysisHop = 512;
  const synthesisHop = Math.max(64, Math.round(analysisHop * stretchFactor));

  // Precompute Hann window
  const win = new Float32Array(grainSize);
  for (let i = 0; i < grainSize; i++) {
    win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (grainSize - 1)));
  }

  for (let ch = 0; ch < numChannels; ch++) {
    const input = source.getChannelData(ch);
    const output = outBuffer.getChannelData(ch);
    const norm = new Float32Array(outLength);

    let inPos = 0;
    let outPos = 0;

    while (inPos + grainSize < inLength && outPos + grainSize < outLength) {
      for (let i = 0; i < grainSize; i++) {
        const w = win[i];
        output[outPos + i] += input[inPos + i] * w;
        norm[outPos + i] += w;
      }
      inPos += analysisHop;
      outPos += synthesisHop;
    }

    for (let i = 0; i < outLength; i++) {
      if (norm[i] > 0.0001) {
        output[i] /= norm[i];
      }
    }
  }

  return outBuffer;
}

export function resolveClipPlaybackBuffer(clip: ExpertAudioClip): {
  buffer: AudioBuffer;
  effectivePlaybackRate: number;
  effectiveOffsetSec: number;
  effectiveSourceLengthSec: number;
} {
  if (Math.abs(clip.semitones) < 0.05) {
    return {
      buffer: clip.buffer,
      effectivePlaybackRate: clip.playbackRate,
      effectiveOffsetSec: clip.offsetSec,
      effectiveSourceLengthSec: clip.durationSec,
    };
  }

  const key = `${clip.id}_${clip.semitones}`;
  let pitched = clip.pitchedBuffer;
  if (!pitched || clip.pitchedCacheKey !== key) {
    pitched = pitchShiftAudioBuffer(clip.buffer, clip.semitones, clip.playbackRate);
    clip.pitchedBuffer = pitched;
    clip.pitchedCacheKey = key;
  }

  const pitchRatio = Math.pow(2, clip.semitones / 12);
  return {
    buffer: pitched,
    effectivePlaybackRate: clip.playbackRate * pitchRatio,
    effectiveOffsetSec: clip.offsetSec * pitchRatio,
    effectiveSourceLengthSec: clip.durationSec * pitchRatio,
  };
}

// ==========================================
// DSP GRAPH BUILDERS (LIVE & OFFLINE)
// ==========================================

export function getDelayTimeSeconds(
  bpm: number,
  division: MasterEffectsSettings['delayDivision']
): number {
  const quarter = 60 / Math.max(40, bpm);
  switch (division) {
    case '1/4':
      return quarter;
    case '1/8':
      return quarter * 0.5;
    case '3/16':
      return quarter * 0.75;
    case '1/16':
      return quarter * 0.25;
  }
}

function makeDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT);
  const curve = new Float32Array(buffer);
  const k = amount * 28;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    if (k <= 0.01) {
      curve[i] = x;
    } else {
      curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
    }
  }
  return curve;
}

export interface MasterBusNodes {
  input: AudioNode;
  reverbSendBus: GainNode;
  delaySendBus: GainNode;
  output: AudioNode;
  eqNodes: {
    low: BiquadFilterNode;
    lowMid: BiquadFilterNode;
    mid: BiquadFilterNode;
    highMid: BiquadFilterNode;
    high: BiquadFilterNode;
  };
  compressor: DynamicsCompressorNode;
  delayNode: DelayNode;
  delayFeedback: GainNode;
  delayWet: GainNode;
  reverbWet: GainNode;
  driveShaper: WaveShaperNode;
  panner: StereoPannerNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  masterGain: GainNode;
}

export function buildMasterBus(
  ctx: BaseAudioContext,
  fx: MasterEffectsSettings,
  bpm: number,
  impulse: AudioBuffer
): MasterBusNodes {
  const input = ctx.createGain();
  const reverbSendBus = ctx.createGain();
  const delaySendBus = ctx.createGain();

  const low = ctx.createBiquadFilter();
  low.type = 'lowshelf';
  low.frequency.value = 80;
  low.gain.value = fx.eq.lowShelfDb;

  const lowMid = ctx.createBiquadFilter();
  lowMid.type = 'peaking';
  lowMid.frequency.value = 250;
  lowMid.Q.value = 1;
  lowMid.gain.value = fx.eq.lowMidDb;

  const mid = ctx.createBiquadFilter();
  mid.type = 'peaking';
  mid.frequency.value = 1000;
  mid.Q.value = 1;
  mid.gain.value = fx.eq.midDb;

  const highMid = ctx.createBiquadFilter();
  highMid.type = 'peaking';
  highMid.frequency.value = 4000;
  highMid.Q.value = 1;
  highMid.gain.value = fx.eq.highMidDb;

  const high = ctx.createBiquadFilter();
  high.type = 'highshelf';
  high.frequency.value = 10000;
  high.gain.value = fx.eq.highShelfDb;

  const driveShaper = ctx.createWaveShaper();
  driveShaper.curve = makeDriveCurve(fx.driveAmount);
  driveShaper.oversample = '2x';

  // Delay bus
  const delayNode = ctx.createDelay(2.0);
  delayNode.delayTime.value = getDelayTimeSeconds(bpm, fx.delayDivision);
  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.value = 3600;
  const delayFeedback = ctx.createGain();
  delayFeedback.gain.value = fx.delayEnabled ? fx.delayFeedback : 0;
  const delayWet = ctx.createGain();
  delayWet.gain.value = fx.delayEnabled ? fx.delayMix : 0;

  delaySendBus.connect(delayNode);
  delayNode.connect(delayFilter);
  delayFilter.connect(delayFeedback);
  delayFeedback.connect(delayNode);
  delayFilter.connect(delayWet);

  // Reverb bus
  const convolver = ctx.createConvolver();
  convolver.buffer = impulse;
  const reverbWet = ctx.createGain();
  reverbWet.gain.value = fx.reverbMix * 0.85;
  reverbSendBus.connect(convolver);
  input.connect(convolver); // global reverb contribution scaled by master reverbMix
  convolver.connect(reverbWet);

  const preCompSum = ctx.createGain();
  input.connect(low);
  low.connect(lowMid);
  lowMid.connect(mid);
  mid.connect(highMid);
  highMid.connect(high);
  high.connect(driveShaper);
  driveShaper.connect(preCompSum);

  delayWet.connect(preCompSum);
  reverbWet.connect(preCompSum);

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = fx.compressorEnabled ? fx.compThresholdDb : 0;
  compressor.ratio.value = fx.compressorEnabled ? fx.compRatio : 1;
  compressor.attack.value = 0.008;
  compressor.release.value = 0.16;

  const panner = ctx.createStereoPanner();
  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 0.15;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = fx.effect8d ? 0.88 : 0;
  lfo.connect(lfoGain);
  lfoGain.connect(panner.pan);
  lfo.start(0);

  const masterGain = ctx.createGain();
  masterGain.gain.value = fx.masterGain;

  const safetyLimiter = ctx.createDynamicsCompressor();
  safetyLimiter.threshold.value = -1.0;
  safetyLimiter.knee.value = 0;
  safetyLimiter.ratio.value = 18;
  safetyLimiter.attack.value = 0.002;
  safetyLimiter.release.value = 0.08;

  preCompSum.connect(compressor);
  compressor.connect(panner);
  panner.connect(masterGain);
  masterGain.connect(safetyLimiter);

  return {
    input,
    reverbSendBus,
    delaySendBus,
    output: safetyLimiter,
    eqNodes: { low, lowMid, mid, highMid, high },
    compressor,
    delayNode,
    delayFeedback,
    delayWet,
    reverbWet,
    driveShaper,
    panner,
    lfo,
    lfoGain,
    masterGain,
  };
}

export function syncMasterBusLive(
  ctx: AudioContext,
  bus: MasterBusNodes,
  fx: MasterEffectsSettings,
  bpm: number
): void {
  const now = ctx.currentTime;
  bus.eqNodes.low.gain.setTargetAtTime(fx.eq.lowShelfDb, now, 0.025);
  bus.eqNodes.lowMid.gain.setTargetAtTime(fx.eq.lowMidDb, now, 0.025);
  bus.eqNodes.mid.gain.setTargetAtTime(fx.eq.midDb, now, 0.025);
  bus.eqNodes.highMid.gain.setTargetAtTime(fx.eq.highMidDb, now, 0.025);
  bus.eqNodes.high.gain.setTargetAtTime(fx.eq.highShelfDb, now, 0.025);

  bus.compressor.threshold.setTargetAtTime(
    fx.compressorEnabled ? fx.compThresholdDb : 0,
    now,
    0.03
  );
  bus.compressor.ratio.setTargetAtTime(
    fx.compressorEnabled ? fx.compRatio : 1,
    now,
    0.03
  );

  bus.delayNode.delayTime.setTargetAtTime(
    getDelayTimeSeconds(bpm, fx.delayDivision),
    now,
    0.04
  );
  bus.delayFeedback.gain.setTargetAtTime(
    fx.delayEnabled ? fx.delayFeedback : 0,
    now,
    0.03
  );
  bus.delayWet.gain.setTargetAtTime(
    fx.delayEnabled ? fx.delayMix : 0,
    now,
    0.03
  );
  bus.reverbWet.gain.setTargetAtTime(fx.reverbMix * 0.85, now, 0.03);
  bus.driveShaper.curve = makeDriveCurve(fx.driveAmount);
  bus.lfoGain.gain.setTargetAtTime(fx.effect8d ? 0.88 : 0, now, 0.04);
  if (!fx.effect8d) {
    bus.panner.pan.setTargetAtTime(0, now, 0.04);
  }
  bus.masterGain.gain.setTargetAtTime(fx.masterGain, now, 0.025);
}

export function connectDawTrackNodes(
  ctx: BaseAudioContext,
  track: ExpertDawTrack,
  masterBus: MasterBusNodes
): GainNode {
  const trackInput = ctx.createGain();

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = track.highPassHz;

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = track.lowPassHz;

  const eqLow = ctx.createBiquadFilter();
  eqLow.type = 'lowshelf';
  eqLow.frequency.value = 80;
  eqLow.gain.value = track.eq.lowShelfDb;

  const eqMid = ctx.createBiquadFilter();
  eqMid.type = 'peaking';
  eqMid.frequency.value = 1000;
  eqMid.Q.value = 0.9;
  eqMid.gain.value = track.eq.midDb;

  const eqHigh = ctx.createBiquadFilter();
  eqHigh.type = 'highshelf';
  eqHigh.frequency.value = 8000;
  eqHigh.gain.value = track.eq.highShelfDb;

  const pan = ctx.createStereoPanner();
  pan.pan.value = track.pan;

  const vol = ctx.createGain();
  vol.gain.value = track.volume;

  const revSend = ctx.createGain();
  revSend.gain.value = track.reverbSend;

  const delSend = ctx.createGain();
  delSend.gain.value = track.delaySend;

  trackInput.connect(hp);
  hp.connect(lp);
  lp.connect(eqLow);
  eqLow.connect(eqMid);
  eqMid.connect(eqHigh);
  eqHigh.connect(pan);
  pan.connect(vol);

  vol.connect(masterBus.input);
  vol.connect(revSend);
  revSend.connect(masterBus.reverbSendBus);
  vol.connect(delSend);
  delSend.connect(masterBus.delaySendBus);

  return trackInput;
}

// ==========================================
// ADVANCED SYNTHESIZER VOICE (DUAL OSC + ADSR + RESONANT FILTER)
// ==========================================

export function triggerExpertSynthNote(
  ctx: BaseAudioContext,
  destination: AudioNode,
  patch: SynthPatch,
  midiNote: number,
  time: number,
  sustainDurationSec: number,
  velocity = 0.75
): void {
  const freq = midiToFreq(midiNote);
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = patch.osc1Wave;
  osc2.type = patch.osc2Wave;
  osc1.frequency.setValueAtTime(freq, time);
  osc2.frequency.setValueAtTime(freq, time);
  osc2.detune.setValueAtTime(patch.osc2DetuneCents, time);

  const osc1Gain = ctx.createGain();
  osc1Gain.gain.value = 1;
  const osc2Gain = ctx.createGain();
  osc2Gain.gain.value = patch.osc2Mix;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(patch.filterCutoffHz, time);
  filter.Q.setValueAtTime(patch.filterQ, time);

  const env = ctx.createGain();
  const peak = Math.max(0.05, Math.min(1, velocity)) * 0.36;
  const sustainVal = Math.max(0.001, peak * patch.sustainLevel);

  const atkEnd = time + Math.max(0.004, patch.attackSec);
  const decEnd = atkEnd + Math.max(0.02, patch.decaySec);
  const noteOff = Math.max(decEnd + 0.02, time + sustainDurationSec);
  const relEnd = noteOff + Math.max(0.03, patch.releaseSec);

  env.gain.setValueAtTime(0.0005, time);
  env.gain.linearRampToValueAtTime(peak, atkEnd);
  env.gain.exponentialRampToValueAtTime(sustainVal, decEnd);
  env.gain.setValueAtTime(sustainVal, noteOff);
  env.gain.exponentialRampToValueAtTime(0.0005, relEnd);

  osc1.connect(osc1Gain);
  osc2.connect(osc2Gain);
  osc1Gain.connect(filter);
  osc2Gain.connect(filter);
  filter.connect(env);
  env.connect(destination);

  osc1.start(time);
  osc2.start(time);
  osc1.stop(relEnd + 0.03);
  osc2.stop(relEnd + 0.03);
}

export function triggerCustomSamplerBuffer(
  ctx: BaseAudioContext,
  destination: AudioNode,
  buffer: AudioBuffer | null,
  time: number,
  volume: number
): void {
  if (!buffer) return;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const g = ctx.createGain();
  g.gain.value = Math.max(0, Math.min(1.4, volume));
  src.connect(g);
  g.connect(destination);
  src.start(time);
}

// ==========================================
// NORMALIZATION & OFFLINE RENDERERS
// ==========================================

function normalizeAudioBufferInPlace(buffer: AudioBuffer, targetPeak = 0.94): void {
  let maxAbs = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const ch = buffer.getChannelData(c);
    for (let i = 0; i < ch.length; i++) {
      const v = Math.abs(ch[i]);
      if (v > maxAbs) maxAbs = v;
    }
  }
  if (maxAbs < 0.001) return;
  const ratio = targetPeak / maxAbs;
  if (ratio > 3.5) return; // avoid boosting near-silence excessively
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const ch = buffer.getChannelData(c);
    for (let i = 0; i < ch.length; i++) {
      ch[i] = Math.max(-1, Math.min(1, ch[i] * ratio));
    }
  }
}

export function computeTimelineTotalDuration(tracks: ExpertDawTrack[]): number {
  let maxEnd = 0;
  for (const t of tracks) {
    for (const c of t.clips) {
      const end = c.startTimeSec + getClipEffectiveDuration(c);
      if (end > maxEnd) maxEnd = end;
    }
  }
  return maxEnd;
}

export async function renderDawTimelineToBuffer(params: {
  tracks: ExpertDawTrack[];
  masterFx: MasterEffectsSettings;
  bpm: number;
  onlyTrackId?: string;
}): Promise<AudioBuffer> {
  const anySolo = params.tracks.some((t) => t.solo);
  const activeTracks = params.tracks.filter((t) => {
    if (params.onlyTrackId) return t.id === params.onlyTrackId;
    if (t.muted) return false;
    if (anySolo && !t.solo) return false;
    return true;
  });

  const contentDur = computeTimelineTotalDuration(activeTracks);
  if (contentDur <= 0.05) {
    throw new Error('No hay clips activos en la línea de tiempo para exportar.');
  }

  const tail = params.masterFx.reverbMix > 0.02 || params.masterFx.delayEnabled ? 1.5 : 0.1;
  const totalDur = contentDur + tail;
  const sampleRate = params.masterFx.exportSampleRate;
  const totalFrames = Math.ceil(totalDur * sampleRate);

  const offline = new OfflineAudioContext(2, totalFrames, sampleRate);
  const impulse = createReverbImpulse(offline, 2.3, 2.7);
  const masterBus = buildMasterBus(offline, params.masterFx, params.bpm, impulse);
  masterBus.output.connect(offline.destination);

  for (const track of activeTracks) {
    const trackIn = connectDawTrackNodes(offline, track, masterBus);

    for (const clip of track.clips) {
      const resolved = resolveClipPlaybackBuffer(clip);
      const effectiveDur = getClipEffectiveDuration(clip);
      const src = offline.createBufferSource();
      src.buffer = resolved.buffer;
      src.playbackRate.value = resolved.effectivePlaybackRate;

      const clipGain = offline.createGain();
      const t0 = Math.max(0, clip.startTimeSec);
      const tEnd = t0 + effectiveDur;
      const fi = Math.min(clip.fadeInSec, effectiveDur * 0.45);
      const fo = Math.min(clip.fadeOutSec, effectiveDur * 0.45);

      if (fi > 0.01) {
        clipGain.gain.setValueAtTime(0.0005, t0);
        clipGain.gain.linearRampToValueAtTime(clip.gain, t0 + fi);
      } else {
        clipGain.gain.setValueAtTime(clip.gain, t0);
      }

      if (fo > 0.01) {
        const foStart = Math.max(t0 + fi, tEnd - fo);
        clipGain.gain.setValueAtTime(clip.gain, foStart);
        clipGain.gain.linearRampToValueAtTime(0.0005, tEnd);
      }

      src.connect(clipGain);
      clipGain.connect(trackIn);

      const safeOffset = Math.max(
        0,
        Math.min(resolved.effectiveOffsetSec, resolved.buffer.duration - 0.05)
      );
      const safeSourceLen = Math.min(
        resolved.effectiveSourceLengthSec,
        resolved.buffer.duration - safeOffset
      );
      src.start(t0, safeOffset, Math.max(0.02, safeSourceLen));
    }
  }

  const rendered = await offline.startRendering();
  if (params.masterFx.normalizeOnExport) {
    normalizeAudioBufferInPlace(rendered);
  }
  return rendered;
}

export async function renderDawTimelineToWav(params: {
  tracks: ExpertDawTrack[];
  masterFx: MasterEffectsSettings;
  bpm: number;
  onlyTrackId?: string;
}): Promise<{ blob: Blob; durationSec: number; buffer: AudioBuffer }> {
  const buffer = await renderDawTimelineToBuffer(params);
  return {
    blob: encodeAudioBufferToWav(buffer),
    durationSec: Math.max(1, Math.round(buffer.duration)),
    buffer,
  };
}

export interface RenderExpertArrangementParams {
  bpm: number;
  swing: number;
  patterns: ExpertPattern[];
  arrangementIds: string[]; // Sequence of pattern IDs
  synthPatch: SynthPatch;
  masterFx: MasterEffectsSettings;
  drumVolumes: Record<ExpertBeatTrackId, number>;
  drumMuted: Record<ExpertBeatTrackId, boolean>;
  melodyVolume: number;
  melodyMuted: boolean;
  customSamples: Record<'sampler_1' | 'sampler_2', CustomSampleSlot>;
  stemFilter?: 'all' | 'drums' | 'melody';
}

export async function renderExpertArrangementToBuffer(
  params: RenderExpertArrangementParams
): Promise<AudioBuffer> {
  const stepDur = 60 / params.bpm / 4;
  const seqPatterns = params.arrangementIds
    .map((id) => params.patterns.find((p) => p.id === id))
    .filter((p): p is ExpertPattern => Boolean(p));

  const list = seqPatterns.length > 0 ? seqPatterns : params.patterns.slice(0, 1);
  let totalSteps = 0;
  for (const p of list) totalSteps += p.lengthSteps;

  const songDur = Math.max(0.5, totalSteps * stepDur);
  const totalDur = songDur + 1.4;
  const sampleRate = params.masterFx.exportSampleRate;
  const totalFrames = Math.ceil(totalDur * sampleRate);

  const offline = new OfflineAudioContext(2, totalFrames, sampleRate);
  const impulse = createReverbImpulse(offline, 2.2, 2.7);
  const masterBus = buildMasterBus(offline, params.masterFx, params.bpm, impulse);
  masterBus.output.connect(offline.destination);

  const drumBus = offline.createGain();
  drumBus.gain.value = 1;
  drumBus.connect(masterBus.input);

  const melodyBus = offline.createGain();
  melodyBus.gain.value = params.melodyVolume;
  melodyBus.connect(masterBus.input);
  melodyBus.connect(masterBus.delaySendBus);

  const includeDrums = !params.stemFilter || params.stemFilter !== 'melody';
  const includeMelody = !params.stemFilter || params.stemFilter !== 'drums';

  let stepOffset = 0;
  for (const pat of list) {
    for (let s = 0; s < pat.lengthSteps; s++) {
      const absStep = stepOffset + s;
      const swingOffset = s % 2 === 1 ? stepDur * params.swing : 0;
      const t = absStep * stepDur + swingOffset;

      if (includeDrums) {
        for (const meta of DRUM_TRACKS) {
          if (params.drumMuted[meta.id]) continue;
          const cell = pat.drums[meta.id]?.[s];
          if (cell?.active) {
            triggerDrumSound(
              offline,
              drumBus,
              meta.id,
              t,
              (params.drumVolumes[meta.id] ?? 0.85) * cell.velocity
            );
          }
        }

        for (const smpId of ['sampler_1', 'sampler_2'] as const) {
          if (params.drumMuted[smpId]) continue;
          const cell = pat.drums[smpId]?.[s];
          if (cell?.active && params.customSamples[smpId]?.buffer) {
            triggerCustomSamplerBuffer(
              offline,
              drumBus,
              params.customSamples[smpId].buffer,
              t,
              (params.drumVolumes[smpId] ?? 0.9) * cell.velocity
            );
          }
        }
      }
    }

    if (includeMelody && !params.melodyMuted) {
      for (const note of pat.notes) {
        if (note.step >= pat.lengthSteps) continue;
        const absStep = stepOffset + note.step;
        const swingOffset = note.step % 2 === 1 ? stepDur * params.swing : 0;
        const t = absStep * stepDur + swingOffset;
        const dur = Math.max(0.08, note.lengthSteps * stepDur * 0.94);

        triggerExpertSynthNote(
          offline,
          melodyBus,
          params.synthPatch,
          note.midi,
          t,
          dur,
          note.velocity
        );
      }
    }

    stepOffset += pat.lengthSteps;
  }

  const rendered = await offline.startRendering();
  if (params.masterFx.normalizeOnExport) {
    normalizeAudioBufferInPlace(rendered);
  }
  return rendered;
}

export async function renderExpertArrangementToWav(
  params: RenderExpertArrangementParams
): Promise<{ blob: Blob; durationSec: number; buffer: AudioBuffer }> {
  const buffer = await renderExpertArrangementToBuffer(params);
  return {
    blob: encodeAudioBufferToWav(buffer),
    durationSec: Math.max(1, Math.round(buffer.duration)),
    buffer,
  };
}

// ==========================================
// OFFLINE PROJECT PERSISTENCE (INDEXEDDB)
// ==========================================

const PROJECTS_DB_NAME = 'sonata_studio_projects_db';
const PROJECTS_STORE = 'projects_v1';

interface SerializedClip {
  id: string;
  name: string;
  sampleRate: number;
  channels: ArrayBuffer[];
  startTimeSec: number;
  offsetSec: number;
  durationSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  playbackRate: number;
  semitones: number;
  gain: number;
}

interface SerializedTrack extends Omit<ExpertDawTrack, 'clips'> {
  clips: SerializedClip[];
}

interface SerializedSampleSlot {
  id: string;
  name: string;
  sampleRate?: number;
  channels?: ArrayBuffer[];
}

export interface StoredExpertProject {
  id: string;
  name: string;
  updatedAt: number;
  bpm: number;
  swing: number;
  masterFx: MasterEffectsSettings;
  tracks: SerializedTrack[];
  patterns: ExpertPattern[];
  arrangementIds: string[];
  synthPatch: SynthPatch;
  drumVolumes: Record<ExpertBeatTrackId, number>;
  drumMuted: Record<ExpertBeatTrackId, boolean>;
  melodyVolume: number;
  melodyMuted: boolean;
  customSamples: Record<'sampler_1' | 'sampler_2', SerializedSampleSlot>;
}

export interface ExpertProjectState {
  id: string;
  name: string;
  bpm: number;
  swing: number;
  masterFx: MasterEffectsSettings;
  tracks: ExpertDawTrack[];
  patterns: ExpertPattern[];
  arrangementIds: string[];
  synthPatch: SynthPatch;
  drumVolumes: Record<ExpertBeatTrackId, number>;
  drumMuted: Record<ExpertBeatTrackId, boolean>;
  melodyVolume: number;
  melodyMuted: boolean;
  customSamples: Record<'sampler_1' | 'sampler_2', CustomSampleSlot>;
}

function serializeAudioBuffer(buf: AudioBuffer): {
  sampleRate: number;
  channels: ArrayBuffer[];
} {
  const channels: ArrayBuffer[] = [];
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const data = buf.getChannelData(c);
    channels.push(data.slice().buffer);
  }
  return { sampleRate: buf.sampleRate, channels };
}

function deserializeAudioBuffer(
  sampleRate: number,
  channels: ArrayBuffer[]
): AudioBuffer {
  const len = channels[0] ? Math.floor(channels[0].byteLength / 4) : 1;
  const ctx = new OfflineAudioContext(Math.max(1, channels.length), len, sampleRate);
  const buf = ctx.createBuffer(Math.max(1, channels.length), len, sampleRate);
  for (let c = 0; c < channels.length; c++) {
    buf.copyToChannel(new Float32Array(channels[c]), c);
  }
  return buf;
}

function openProjectsDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(PROJECTS_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
          db.createObjectStore(PROJECTS_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveExpertProjectOffline(
  project: ExpertProjectState
): Promise<void> {
  const db = await openProjectsDb();
  if (!db) {
    throw new Error('IndexedDB no disponible para guardar el proyecto.');
  }

  const serializedTracks: SerializedTrack[] = project.tracks.map((tr) => ({
    ...tr,
    clips: tr.clips.map((c) => {
      const s = serializeAudioBuffer(c.buffer);
      return {
        id: c.id,
        name: c.name,
        sampleRate: s.sampleRate,
        channels: s.channels,
        startTimeSec: c.startTimeSec,
        offsetSec: c.offsetSec,
        durationSec: c.durationSec,
        fadeInSec: c.fadeInSec,
        fadeOutSec: c.fadeOutSec,
        playbackRate: c.playbackRate,
        semitones: c.semitones,
        gain: c.gain,
      };
    }),
  }));

  const serializeSlot = (slot: CustomSampleSlot): SerializedSampleSlot => {
    if (!slot.buffer) return { id: slot.id, name: slot.name };
    const s = serializeAudioBuffer(slot.buffer);
    return {
      id: slot.id,
      name: slot.name,
      sampleRate: s.sampleRate,
      channels: s.channels,
    };
  };

  const payload: StoredExpertProject = {
    id: project.id,
    name: project.name,
    updatedAt: Date.now(),
    bpm: project.bpm,
    swing: project.swing,
    masterFx: project.masterFx,
    tracks: serializedTracks,
    patterns: project.patterns,
    arrangementIds: project.arrangementIds,
    synthPatch: project.synthPatch,
    drumVolumes: project.drumVolumes,
    drumMuted: project.drumMuted,
    melodyVolume: project.melodyVolume,
    melodyMuted: project.melodyMuted,
    customSamples: {
      sampler_1: serializeSlot(project.customSamples.sampler_1),
      sampler_2: serializeSlot(project.customSamples.sampler_2),
    },
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROJECTS_STORE, 'readwrite');
      tx.objectStore(PROJECTS_STORE).put(payload);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function listExpertProjectsOffline(): Promise<
  ExpertProjectSummary[]
> {
  const db = await openProjectsDb();
  if (!db) return [];
  try {
    const items = await new Promise<StoredExpertProject[]>((resolve) => {
      const tx = db.transaction(PROJECTS_STORE, 'readonly');
      const req = tx.objectStore(PROJECTS_STORE).getAll();
      req.onsuccess = () => resolve((req.result as StoredExpertProject[]) || []);
      req.onerror = () => resolve([]);
    });
    return items
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((p) => ({
        id: p.id,
        name: p.name,
        bpm: p.bpm,
        updatedAt: p.updatedAt,
        trackCount: p.tracks.length,
        patternCount: p.patterns.length,
      }));
  } finally {
    db.close();
  }
}

export async function loadExpertProjectOffline(
  id: string
): Promise<ExpertProjectState | null> {
  const db = await openProjectsDb();
  if (!db) return null;
  try {
    const stored = await new Promise<StoredExpertProject | null>((resolve) => {
      const tx = db.transaction(PROJECTS_STORE, 'readonly');
      const req = tx.objectStore(PROJECTS_STORE).get(id);
      req.onsuccess = () =>
        resolve((req.result as StoredExpertProject | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
    if (!stored) return null;

    const tracks: ExpertDawTrack[] = stored.tracks.map((tr) => ({
      ...tr,
      clips: tr.clips.map((c) => {
        const buffer = deserializeAudioBuffer(c.sampleRate, c.channels);
        return {
          id: c.id,
          name: c.name,
          buffer,
          peaks: extractWaveformPeaks(buffer, 140),
          startTimeSec: c.startTimeSec,
          offsetSec: c.offsetSec,
          durationSec: c.durationSec,
          fadeInSec: c.fadeInSec,
          fadeOutSec: c.fadeOutSec,
          playbackRate: c.playbackRate,
          semitones: c.semitones,
          gain: c.gain,
        };
      }),
    }));

    const deserializeSlot = (s: SerializedSampleSlot): CustomSampleSlot => ({
      id: s.id,
      name: s.name,
      buffer:
        s.sampleRate && s.channels
          ? deserializeAudioBuffer(s.sampleRate, s.channels)
          : null,
    });

    return {
      id: stored.id,
      name: stored.name,
      bpm: stored.bpm,
      swing: stored.swing,
      masterFx: stored.masterFx,
      tracks,
      patterns: stored.patterns,
      arrangementIds: stored.arrangementIds,
      synthPatch: stored.synthPatch,
      drumVolumes: stored.drumVolumes,
      drumMuted: stored.drumMuted,
      melodyVolume: stored.melodyVolume,
      melodyMuted: stored.melodyMuted,
      customSamples: {
        sampler_1: deserializeSlot(stored.customSamples.sampler_1),
        sampler_2: deserializeSlot(stored.customSamples.sampler_2),
      },
    };
  } finally {
    db.close();
  }
}

export async function deleteExpertProjectOffline(id: string): Promise<void> {
  const db = await openProjectsDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(PROJECTS_STORE, 'readwrite');
      tx.objectStore(PROJECTS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } finally {
    db.close();
  }
}
