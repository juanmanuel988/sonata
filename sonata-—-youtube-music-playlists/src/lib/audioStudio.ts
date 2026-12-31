export type EditorPresetId =
  | 'normal'
  | 'slowed_reverb'
  | 'nightcore'
  | 'bass_boost'
  | '8d'
  | 'custom';

export interface EditorFxSettings {
  preset: EditorPresetId;
  trimStartSec: number;
  trimEndSec: number;
  playbackRate: number;
  reverbMix: number;
  bassDb: number;
  midDb: number;
  trebleDb: number;
  fadeInSec: number;
  fadeOutSec: number;
  effect8d: boolean;
  masterGain: number;
  micMix: number;
}

export type DrumId =
  | 'kick'
  | 'snare'
  | 'hihat_closed'
  | 'hihat_open'
  | 'clap'
  | 'bass808';

export interface DrumTrackMeta {
  id: DrumId;
  label: string;
  shortLabel: string;
}

export const DRUM_TRACKS: DrumTrackMeta[] = [
  { id: 'kick', label: 'Bombo (Kick)', shortLabel: 'KICK' },
  { id: 'snare', label: 'Caja (Snare)', shortLabel: 'SNARE' },
  { id: 'clap', label: 'Palmas (Clap)', shortLabel: 'CLAP' },
  { id: 'hihat_closed', label: 'Hi-Hat Cerrado', shortLabel: 'CHH' },
  { id: 'hihat_open', label: 'Hi-Hat Abierto', shortLabel: 'OHH' },
  { id: 'bass808', label: 'Bajo 808', shortLabel: '808' },
];

export type MelodyInstrumentId =
  | 'lofi_keys'
  | 'synth_bass'
  | 'soft_pad'
  | 'pluck';

export const MELODY_INSTRUMENTS: { id: MelodyInstrumentId; label: string }[] = [
  { id: 'lofi_keys', label: 'Teclas Lo-Fi' },
  { id: 'synth_bass', label: 'Bajo Synth' },
  { id: 'soft_pad', label: 'Pad Suave' },
  { id: 'pluck', label: 'Pluck Melódico' },
];

export type ScaleId = 'c_min_pent' | 'a_min' | 'c_maj' | 'd_dor';

export interface ScaleDefinition {
  id: ScaleId;
  label: string;
  midiNotes: number[]; // 10 notes for keyboard/grid
  noteNames: string[];
}

export const SCALES: Record<ScaleId, ScaleDefinition> = {
  c_min_pent: {
    id: 'c_min_pent',
    label: 'Do Menor Pentatónica',
    midiNotes: [60, 63, 65, 67, 70, 72, 75, 77, 79, 82],
    noteNames: ['Do4', 'Mib4', 'Fa4', 'Sol4', 'Sib4', 'Do5', 'Mib5', 'Fa5', 'Sol5', 'Sib5'],
  },
  a_min: {
    id: 'a_min',
    label: 'La Menor Natural',
    midiNotes: [57, 59, 60, 62, 64, 65, 67, 69, 71, 72],
    noteNames: ['La3', 'Si3', 'Do4', 'Re4', 'Mi4', 'Fa4', 'Sol4', 'La4', 'Si4', 'Do5'],
  },
  c_maj: {
    id: 'c_maj',
    label: 'Do Mayor',
    midiNotes: [60, 62, 64, 65, 67, 69, 71, 72, 74, 76],
    noteNames: ['Do4', 'Re4', 'Mi4', 'Fa4', 'Sol4', 'La4', 'Si4', 'Do5', 'Re5', 'Mi5'],
  },
  d_dor: {
    id: 'd_dor',
    label: 'Re Dórico (House)',
    midiNotes: [62, 64, 65, 67, 69, 71, 72, 74, 76, 77],
    noteNames: ['Re4', 'Mi4', 'Fa4', 'Sol4', 'La4', 'Si4', 'Do5', 'Re5', 'Mi5', 'Fa5'],
  },
};

export type BeatPresetId = 'lofi' | 'trap' | 'house' | 'pop' | 'empty';

export interface BeatPresetData {
  id: BeatPresetId;
  label: string;
  bpm: number;
  swing: number;
  instrument: MelodyInstrumentId;
  scale: ScaleId;
  reverbMix: number;
  drums: Record<DrumId, boolean[]>;
  // Each step has null or an index into SCALES[scale].midiNotes (0..9)
  melodySteps: (number | null)[];
}

function emptyDrumGrid(): Record<DrumId, boolean[]> {
  return {
    kick: Array(16).fill(false),
    snare: Array(16).fill(false),
    clap: Array(16).fill(false),
    hihat_closed: Array(16).fill(false),
    hihat_open: Array(16).fill(false),
    bass808: Array(16).fill(false),
  };
}

function stepsFromIndices(indices: number[]): boolean[] {
  const arr = Array(16).fill(false);
  for (const idx of indices) {
    if (idx >= 0 && idx < 16) arr[idx] = true;
  }
  return arr;
}

export const BEAT_PRESETS: Record<BeatPresetId, BeatPresetData> = {
  lofi: {
    id: 'lofi',
    label: 'Lo-Fi Chill',
    bpm: 84,
    swing: 0.16,
    instrument: 'lofi_keys',
    scale: 'c_min_pent',
    reverbMix: 0.34,
    drums: {
      kick: stepsFromIndices([0, 3, 8, 10]),
      snare: stepsFromIndices([4, 12]),
      clap: Array(16).fill(false),
      hihat_closed: stepsFromIndices([0, 2, 4, 6, 8, 10, 12, 14]),
      hihat_open: stepsFromIndices([15]),
      bass808: stepsFromIndices([0, 8]),
    },
    melodySteps: [0, null, 2, null, 3, null, 4, null, 2, null, 5, null, 3, null, 1, null],
  },
  trap: {
    id: 'trap',
    label: 'Trap 808',
    bpm: 136,
    swing: 0.04,
    instrument: 'pluck',
    scale: 'c_min_pent',
    reverbMix: 0.25,
    drums: {
      kick: stepsFromIndices([0, 6, 10]),
      snare: stepsFromIndices([8]),
      clap: stepsFromIndices([8]),
      hihat_closed: stepsFromIndices([0, 1, 2, 4, 6, 7, 8, 9, 10, 12, 14, 15]),
      hihat_open: stepsFromIndices([14]),
      bass808: stepsFromIndices([0, 3, 6, 10, 13]),
    },
    melodySteps: [5, null, 4, null, 3, null, 2, null, 5, null, 6, null, 4, null, 1, null],
  },
  house: {
    id: 'house',
    label: 'House Club',
    bpm: 124,
    swing: 0.06,
    instrument: 'synth_bass',
    scale: 'd_dor',
    reverbMix: 0.28,
    drums: {
      kick: stepsFromIndices([0, 4, 8, 12]),
      snare: Array(16).fill(false),
      clap: stepsFromIndices([4, 12]),
      hihat_closed: stepsFromIndices([0, 3, 4, 7, 8, 11, 12, 15]),
      hihat_open: stepsFromIndices([2, 6, 10, 14]),
      bass808: stepsFromIndices([2, 6, 10, 14]),
    },
    melodySteps: [0, null, 2, null, 4, null, 3, null, 5, null, 3, null, 2, null, 1, null],
  },
  pop: {
    id: 'pop',
    label: 'Pop / Indie',
    bpm: 108,
    swing: 0.05,
    instrument: 'soft_pad',
    scale: 'c_maj',
    reverbMix: 0.3,
    drums: {
      kick: stepsFromIndices([0, 6, 8, 14]),
      snare: stepsFromIndices([4, 12]),
      clap: stepsFromIndices([12]),
      hihat_closed: stepsFromIndices([0, 2, 4, 6, 8, 10, 12, 14]),
      hihat_open: stepsFromIndices([14]),
      bass808: stepsFromIndices([0, 8]),
    },
    melodySteps: [0, null, null, 4, null, null, 5, null, 3, null, null, 2, null, 4, null, null],
  },
  empty: {
    id: 'empty',
    label: 'Patrón vacío',
    bpm: 100,
    swing: 0,
    instrument: 'lofi_keys',
    scale: 'c_min_pent',
    reverbMix: 0.22,
    drums: emptyDrumGrid(),
    melodySteps: Array(16).fill(null),
  },
};

export function createDefaultEditorSettings(durationSec: number): EditorFxSettings {
  return {
    preset: 'normal',
    trimStartSec: 0,
    trimEndSec: Math.max(0.5, durationSec),
    playbackRate: 1,
    reverbMix: 0,
    bassDb: 0,
    midDb: 0,
    trebleDb: 0,
    fadeInSec: 0,
    fadeOutSec: 0,
    effect8d: false,
    masterGain: 1,
    micMix: 1,
  };
}

export function applyEditorPreset(
  preset: EditorPresetId,
  prev: EditorFxSettings
): EditorFxSettings {
  const base: EditorFxSettings = {
    ...prev,
    preset,
  };

  switch (preset) {
    case 'normal':
      return {
        ...base,
        playbackRate: 1,
        reverbMix: 0,
        bassDb: 0,
        midDb: 0,
        trebleDb: 0,
        effect8d: false,
      };
    case 'slowed_reverb':
      return {
        ...base,
        playbackRate: 0.84,
        reverbMix: 0.48,
        bassDb: 3,
        midDb: -1,
        trebleDb: -2,
        effect8d: false,
      };
    case 'nightcore':
      return {
        ...base,
        playbackRate: 1.22,
        reverbMix: 0.14,
        bassDb: 2,
        midDb: 1,
        trebleDb: 3.5,
        effect8d: false,
      };
    case 'bass_boost':
      return {
        ...base,
        playbackRate: 1,
        reverbMix: 0.08,
        bassDb: 9,
        midDb: -1.5,
        trebleDb: 1.5,
        effect8d: false,
      };
    case '8d':
      return {
        ...base,
        playbackRate: 1,
        reverbMix: 0.36,
        bassDb: 2,
        midDb: 0,
        trebleDb: 1.5,
        effect8d: true,
      };
    default:
      return base;
  }
}

export async function decodeAudioFromUrl(
  url: string,
  ctx?: AudioContext
): Promise<AudioBuffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('No se pudo leer el archivo de audio.');
  }
  const arrayBuffer = await response.arrayBuffer();
  const audioCtx =
    ctx ||
    new (window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext)();
  try {
    return await audioCtx.decodeAudioData(arrayBuffer);
  } finally {
    if (!ctx) {
      await audioCtx.close().catch(() => {});
    }
  }
}

export async function decodeAudioFromFile(
  file: File,
  ctx?: AudioContext
): Promise<AudioBuffer> {
  const arrayBuffer = await file.arrayBuffer();
  const audioCtx =
    ctx ||
    new (window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext)();
  try {
    return await audioCtx.decodeAudioData(arrayBuffer);
  } finally {
    if (!ctx) {
      await audioCtx.close().catch(() => {});
    }
  }
}

export function extractWaveformPeaks(
  buffer: AudioBuffer,
  bucketCount = 220
): number[] {
  const channelCount = buffer.numberOfChannels;
  const totalSamples = buffer.length;
  if (totalSamples === 0 || bucketCount <= 0) {
    return Array(bucketCount).fill(0.1);
  }

  const blockSize = Math.max(1, Math.floor(totalSamples / bucketCount));
  const channels: Float32Array[] = [];
  for (let c = 0; c < channelCount; c++) {
    channels.push(buffer.getChannelData(c));
  }

  const peaks: number[] = [];
  let maxPeak = 0.001;

  for (let i = 0; i < bucketCount; i++) {
    const start = i * blockSize;
    const end = Math.min(totalSamples, start + blockSize);
    const step = Math.max(1, Math.floor((end - start) / 64));
    let bucketMax = 0;

    for (let s = start; s < end; s += step) {
      let sum = 0;
      for (let c = 0; c < channelCount; c++) {
        sum += Math.abs(channels[c][s] || 0);
      }
      const avg = sum / channelCount;
      if (avg > bucketMax) bucketMax = avg;
    }

    if (bucketMax > maxPeak) maxPeak = bucketMax;
    peaks.push(bucketMax);
  }

  return peaks.map((p) => Math.max(0.04, p / maxPeak));
}

export function createReverbImpulse(
  ctx: BaseAudioContext,
  durationSec = 2.4,
  decay = 2.6
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      const white = Math.random() * 2 - 1;
      // Gentle low-pass smoothing so synthetic reverb sounds warm rather than harsh
      lp = lp * 0.45 + white * 0.55;
      data[i] = lp * env;
    }
  }
  return impulse;
}

export interface LiveDspChain {
  input: AudioNode;
  output: AudioNode;
  bassFilter: BiquadFilterNode;
  midFilter: BiquadFilterNode;
  trebleFilter: BiquadFilterNode;
  dryGain: GainNode;
  wetGain: GainNode;
  panner: StereoPannerNode;
  lfo: OscillatorNode | null;
  lfoGain: GainNode | null;
  masterGainNode: GainNode;
}

export function buildEditorDspChain(
  ctx: BaseAudioContext,
  settings: EditorFxSettings,
  impulseBuffer: AudioBuffer
): LiveDspChain {
  const bassFilter = ctx.createBiquadFilter();
  bassFilter.type = 'lowshelf';
  bassFilter.frequency.value = 120;
  bassFilter.gain.value = settings.bassDb;

  const midFilter = ctx.createBiquadFilter();
  midFilter.type = 'peaking';
  midFilter.frequency.value = 1000;
  midFilter.Q.value = 0.85;
  midFilter.gain.value = settings.midDb;

  const trebleFilter = ctx.createBiquadFilter();
  trebleFilter.type = 'highshelf';
  trebleFilter.frequency.value = 6500;
  trebleFilter.gain.value = settings.trebleDb;

  const dryGain = ctx.createGain();
  dryGain.gain.value = Math.max(0.45, 1 - settings.reverbMix * 0.42);

  const wetGain = ctx.createGain();
  wetGain.gain.value = settings.reverbMix * 0.85;

  const convolver = ctx.createConvolver();
  convolver.buffer = impulseBuffer;

  const panner = ctx.createStereoPanner();
  panner.pan.value = 0;

  let lfo: OscillatorNode | null = null;
  let lfoGain: GainNode | null = null;

  lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 0.14; // Smooth 7s 8D circle
  lfoGain = ctx.createGain();
  lfoGain.gain.value = settings.effect8d ? 0.88 : 0;
  lfo.connect(lfoGain);
  lfoGain.connect(panner.pan);
  lfo.start(0);

  const masterGainNode = ctx.createGain();
  masterGainNode.gain.value = settings.masterGain;

  bassFilter.connect(midFilter);
  midFilter.connect(trebleFilter);

  trebleFilter.connect(dryGain);
  trebleFilter.connect(convolver);
  convolver.connect(wetGain);

  dryGain.connect(panner);
  wetGain.connect(panner);
  panner.connect(masterGainNode);

  return {
    input: bassFilter,
    output: masterGainNode,
    bassFilter,
    midFilter,
    trebleFilter,
    dryGain,
    wetGain,
    panner,
    lfo,
    lfoGain,
    masterGainNode,
  };
}

export function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = numFrames * blockAlign;
  const totalByteLength = 44 + dataByteLength;

  const arrayBuffer = new ArrayBuffer(totalByteLength);
  const view = new DataView(arrayBuffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16-bit
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i] || 0));
      const int16 = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      view.setInt16(offset, int16, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export async function renderEditedAudioToWav(
  sourceBuffer: AudioBuffer,
  settings: EditorFxSettings,
  micBuffer?: AudioBuffer | null
): Promise<{ blob: Blob; durationSec: number }> {
  const startSec = Math.max(0, Math.min(settings.trimStartSec, sourceBuffer.duration - 0.1));
  const endSec = Math.max(
    startSec + 0.15,
    Math.min(settings.trimEndSec, sourceBuffer.duration)
  );
  const trimmedSourceDur = endSec - startSec;
  const outputDur = Math.max(0.2, trimmedSourceDur / settings.playbackRate);
  const tailReverb = settings.reverbMix > 0.02 ? 1.4 : 0.05;
  const totalRenderDur = outputDur + tailReverb;

  const sampleRate = Math.min(48000, Math.max(44100, sourceBuffer.sampleRate));
  const totalFrames = Math.ceil(totalRenderDur * sampleRate);

  const offline = new OfflineAudioContext(2, totalFrames, sampleRate);
  const impulse = createReverbImpulse(offline, 2.4, 2.6);
  const chain = buildEditorDspChain(offline, settings, impulse);

  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.value = -3;
  compressor.ratio.value = 3;
  chain.output.connect(compressor);
  compressor.connect(offline.destination);

  const sourceNode = offline.createBufferSource();
  sourceNode.buffer = sourceBuffer;
  sourceNode.playbackRate.value = settings.playbackRate;

  const fadeGain = offline.createGain();
  const fadeIn = Math.min(settings.fadeInSec, outputDur * 0.45);
  const fadeOut = Math.min(settings.fadeOutSec, outputDur * 0.45);

  if (fadeIn > 0.01) {
    fadeGain.gain.setValueAtTime(0.001, 0);
    fadeGain.gain.linearRampToValueAtTime(1, fadeIn);
  } else {
    fadeGain.gain.setValueAtTime(1, 0);
  }

  if (fadeOut > 0.01) {
    const fadeOutStart = Math.max(fadeIn, outputDur - fadeOut);
    fadeGain.gain.setValueAtTime(1, fadeOutStart);
    fadeGain.gain.linearRampToValueAtTime(0.0001, outputDur);
  }

  sourceNode.connect(fadeGain);
  fadeGain.connect(chain.input);
  sourceNode.start(0, startSec, trimmedSourceDur);

  if (micBuffer && settings.micMix > 0.01) {
    const micNode = offline.createBufferSource();
    micNode.buffer = micBuffer;
    const micGain = offline.createGain();
    micGain.gain.value = settings.micMix;

    const micReverb = offline.createConvolver();
    micReverb.buffer = impulse;
    const micWet = offline.createGain();
    micWet.gain.value = 0.16;

    micNode.connect(micGain);
    micGain.connect(compressor);
    micGain.connect(micReverb);
    micReverb.connect(micWet);
    micWet.connect(compressor);
    micNode.start(0, 0, Math.min(micBuffer.duration, outputDur));
  }

  const rendered = await offline.startRendering();
  const blob = encodeAudioBufferToWav(rendered);
  return {
    blob,
    durationSec: Math.round(totalRenderDur),
  };
}

// ==========================================
// Procedural Beatmaker & Synthesizer Engine
// ==========================================

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

let cachedNoiseBuffer: AudioBuffer | null = null;
function getWhiteNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (
    cachedNoiseBuffer &&
    cachedNoiseBuffer.sampleRate === ctx.sampleRate &&
    !(ctx instanceof OfflineAudioContext)
  ) {
    return cachedNoiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.6);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  if (!(ctx instanceof OfflineAudioContext)) {
    cachedNoiseBuffer = buffer;
  }
  return buffer;
}

export function triggerDrumSound(
  ctx: BaseAudioContext,
  destination: AudioNode,
  drum: DrumId,
  time: number,
  volume = 0.85
): void {
  const safeVol = Math.max(0, Math.min(1.2, volume));
  if (safeVol <= 0.001) return;

  if (drum === 'kick') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + 0.11);

    gain.gain.setValueAtTime(safeVol * 1.1, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.32);

    osc.connect(gain);
    gain.connect(destination);
    osc.start(time);
    osc.stop(time + 0.34);
    return;
  }

  if (drum === 'bass808') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(86, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.08);

    gain.gain.setValueAtTime(safeVol * 0.95, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.45);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(destination);
    osc.start(time);
    osc.stop(time + 0.48);
    return;
  }

  if (drum === 'snare') {
    const noise = ctx.createBufferSource();
    noise.buffer = getWhiteNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1100;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(safeVol * 0.65, time);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(destination);
    noise.start(time);
    noise.stop(time + 0.2);

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(185, time);
    osc.frequency.exponentialRampToValueAtTime(100, time + 0.08);
    oscGain.gain.setValueAtTime(safeVol * 0.5, time);
    oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
    osc.connect(oscGain);
    oscGain.connect(destination);
    osc.start(time);
    osc.stop(time + 0.13);
    return;
  }

  if (drum === 'clap') {
    const taps = [0, 0.012, 0.024];
    for (let i = 0; i < taps.length; i++) {
      const t = time + taps[i];
      const noise = ctx.createBufferSource();
      noise.buffer = getWhiteNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1600;
      bp.Q.value = 1.1;
      const g = ctx.createGain();
      const dur = i === taps.length - 1 ? 0.19 : 0.04;
      g.gain.setValueAtTime(safeVol * 0.55, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      noise.connect(bp);
      bp.connect(g);
      g.connect(destination);
      noise.start(t);
      noise.stop(t + dur + 0.02);
    }
    return;
  }

  // hihat_closed or hihat_open
  const isOpen = drum === 'hihat_open';
  const noise = ctx.createBufferSource();
  noise.buffer = getWhiteNoiseBuffer(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 6800;
  const g = ctx.createGain();
  const dur = isOpen ? 0.28 : 0.055;
  g.gain.setValueAtTime(safeVol * (isOpen ? 0.4 : 0.34), time);
  g.gain.exponentialRampToValueAtTime(0.001, time + dur);
  noise.connect(hp);
  hp.connect(g);
  g.connect(destination);
  noise.start(time);
  noise.stop(time + dur + 0.02);
}

export function triggerSynthNote(
  ctx: BaseAudioContext,
  destination: AudioNode,
  instrument: MelodyInstrumentId,
  midiNote: number,
  time: number,
  durationSec = 0.32,
  velocity = 0.65
): void {
  const freq = midiToFreq(midiNote);
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';

  if (instrument === 'lofi_keys') {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 1.003, time);

    filter.frequency.setValueAtTime(1700, time);
    filter.frequency.exponentialRampToValueAtTime(650, time + durationSec);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(velocity * 0.45, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, time + Math.max(0.32, durationSec));

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + Math.max(0.36, durationSec + 0.06));
    osc2.stop(time + Math.max(0.36, durationSec + 0.06));
    return;
  }

  if (instrument === 'synth_bass') {
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    osc.type = 'sawtooth';
    sub.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.5, time);
    sub.frequency.setValueAtTime(freq * 0.25, time);

    filter.frequency.setValueAtTime(950, time);
    filter.frequency.exponentialRampToValueAtTime(210, time + 0.18);
    filter.Q.value = 3.2;

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(velocity * 0.5, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, time + Math.max(0.28, durationSec));

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    osc.start(time);
    sub.start(time);
    osc.stop(time + Math.max(0.32, durationSec + 0.04));
    sub.stop(time + Math.max(0.32, durationSec + 0.04));
    return;
  }

  if (instrument === 'soft_pad') {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq * 0.996, time);
    osc2.frequency.setValueAtTime(freq * 1.004, time);

    filter.frequency.setValueAtTime(1250, time);
    const totalDur = Math.max(0.55, durationSec * 1.5);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(velocity * 0.34, time + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.001, time + totalDur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + totalDur + 0.05);
    osc2.stop(time + totalDur + 0.05);
    return;
  }

  // pluck
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.setValueAtTime(freq, time);
  filter.frequency.setValueAtTime(3600, time);
  filter.frequency.exponentialRampToValueAtTime(380, time + 0.18);
  filter.Q.value = 1.6;

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(velocity * 0.38, time + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.001, time + Math.max(0.24, durationSec));

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(destination);
  osc.start(time);
  osc.stop(time + Math.max(0.28, durationSec + 0.04));
}

export interface RenderBeatParams {
  bpm: number;
  swing: number;
  bars: number;
  drums: Record<DrumId, boolean[]>;
  drumVolumes: Record<DrumId, number>;
  drumMuted: Record<DrumId, boolean>;
  melodyInstrument: MelodyInstrumentId;
  melodyScale: ScaleId;
  melodySteps: (number | null)[];
  melodyMuted: boolean;
  melodyVolume: number;
  reverbMix: number;
  masterVolume: number;
}

export async function renderBeatToWav(
  params: RenderBeatParams
): Promise<{ blob: Blob; durationSec: number }> {
  const stepDur = 60 / params.bpm / 4;
  const totalSteps = params.bars * 16;
  const loopDur = totalSteps * stepDur;
  const tailDur = 1.1;
  const sampleRate = 44100;
  const totalFrames = Math.ceil((loopDur + tailDur) * sampleRate);

  const offline = new OfflineAudioContext(2, totalFrames, sampleRate);
  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.value = -4;
  compressor.ratio.value = 3;

  const master = offline.createGain();
  master.gain.value = params.masterVolume;
  master.connect(compressor);
  compressor.connect(offline.destination);

  const reverb = offline.createConvolver();
  reverb.buffer = createReverbImpulse(offline, 2.0, 2.8);
  const wetGain = offline.createGain();
  wetGain.gain.value = params.reverbMix * 0.7;
  reverb.connect(wetGain);
  wetGain.connect(master);

  const melodyBus = offline.createGain();
  melodyBus.gain.value = params.melodyVolume;
  melodyBus.connect(master);
  melodyBus.connect(reverb);

  const drumBus = offline.createGain();
  drumBus.gain.value = 1;
  drumBus.connect(master);

  const snareVerbBus = offline.createGain();
  snareVerbBus.gain.value = 0.35;
  snareVerbBus.connect(reverb);

  const scaleNotes = SCALES[params.melodyScale].midiNotes;

  for (let absStep = 0; absStep < totalSteps; absStep++) {
    const step = absStep % 16;
    const swingOffset = step % 2 === 1 ? stepDur * params.swing : 0;
    const t = absStep * stepDur + swingOffset;

    for (const meta of DRUM_TRACKS) {
      if (params.drumMuted[meta.id]) continue;
      if (params.drums[meta.id][step]) {
        const dest =
          meta.id === 'snare' || meta.id === 'clap' ? snareVerbBus : drumBus;
        triggerDrumSound(
          offline,
          dest,
          meta.id,
          t,
          params.drumVolumes[meta.id] ?? 0.85
        );
        if (meta.id === 'snare' || meta.id === 'clap') {
          triggerDrumSound(
            offline,
            drumBus,
            meta.id,
            t,
            params.drumVolumes[meta.id] ?? 0.85
          );
        }
      }
    }

    if (!params.melodyMuted) {
      const noteIdx = params.melodySteps[step];
      if (noteIdx !== null && noteIdx >= 0 && noteIdx < scaleNotes.length) {
        triggerSynthNote(
          offline,
          melodyBus,
          params.melodyInstrument,
          scaleNotes[noteIdx],
          t,
          stepDur * 1.9,
          0.7
        );
      }
    }
  }

  const rendered = await offline.startRendering();
  return {
    blob: encodeAudioBufferToWav(rendered),
    durationSec: Math.max(1, Math.round(loopDur)),
  };
}
