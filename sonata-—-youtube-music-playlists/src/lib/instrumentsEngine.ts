import { encodeAudioBufferToWav } from './audioStudio';

export type InstrumentFamily =
  | 'keys'
  | 'strings'
  | 'winds'
  | 'bass'
  | 'synth'
  | 'bells';

export type InstrumentSynthEngine =
  | 'acoustic_piano'
  | 'electric_piano'
  | 'organ'
  | 'clavinet'
  | 'acoustic_guitar'
  | 'electric_guitar'
  | 'harp'
  | 'strings_ensemble'
  | 'flute'
  | 'sax'
  | 'brass'
  | 'upright_bass'
  | 'bass_808'
  | 'lead_synth'
  | 'cosmic_pad'
  | 'music_box';

export interface InstrumentParams {
  attack: number; // 0.002 - 1.5 s
  decay: number; // 0.02 - 2.0 s
  sustain: number; // 0 - 1
  release: number; // 0.04 - 2.5 s
  filterCutoff: number; // 200 - 16000 Hz
  filterQ: number; // 0.5 - 12
  vibratoDepth: number; // 0 - 25 cents
  vibratoRate: number; // 1 - 10 Hz
  reverbMix: number; // 0 - 0.85
  delayMix: number; // 0 - 0.7
  drive: number; // 0 - 1
  volume: number; // 0.1 - 1
}

export interface InstrumentPreset {
  id: string;
  name: string;
  family: InstrumentFamily;
  familyLabel: string;
  engine: InstrumentSynthEngine;
  description: string;
  accentColor: string;
  defaultOctave: number;
  params: InstrumentParams;
  isCustom?: boolean;
  basePresetId?: string;
  createdAt?: number;
}

export interface InstrumentPhraseNote {
  id: string;
  midi: number;
  startBeat: number;
  durationBeats: number;
  velocity: number; // 0.2 - 1
}

export const INSTRUMENT_FAMILIES: { id: InstrumentFamily | 'all' | 'custom'; label: string }[] = [
  { id: 'all', label: 'Todos (16)' },
  { id: 'keys', label: 'Teclas' },
  { id: 'strings', label: 'Cuerdas' },
  { id: 'winds', label: 'Vientos' },
  { id: 'bass', label: 'Bajo' },
  { id: 'synth', label: 'Sintetizadores' },
  { id: 'bells', label: 'Campanas' },
  { id: 'custom', label: 'Mis sonidos' },
];

export const INSTRUMENT_PRESETS: InstrumentPreset[] = [
  {
    id: 'piano_acoustic',
    name: 'Piano Acústico',
    family: 'keys',
    familyLabel: 'Teclas',
    engine: 'acoustic_piano',
    description: 'Cálido y expresivo con martillo suave y resonancia natural.',
    accentColor: '#E8B87D',
    defaultOctave: 4,
    params: {
      attack: 0.006,
      decay: 0.55,
      sustain: 0.22,
      release: 0.65,
      filterCutoff: 6800,
      filterQ: 0.8,
      vibratoDepth: 0,
      vibratoRate: 4.5,
      reverbMix: 0.28,
      delayMix: 0,
      drive: 0.04,
      volume: 0.85,
    },
  },
  {
    id: 'piano_electric',
    name: 'Piano Eléctrico',
    family: 'keys',
    familyLabel: 'Teclas',
    engine: 'electric_piano',
    description: 'Estilo Rhodes brillante y aterciopelado ideal para Lo-Fi y R&B.',
    accentColor: '#75C9E8',
    defaultOctave: 4,
    params: {
      attack: 0.008,
      decay: 0.72,
      sustain: 0.28,
      release: 0.85,
      filterCutoff: 5200,
      filterQ: 1.1,
      vibratoDepth: 6,
      vibratoRate: 4.2,
      reverbMix: 0.34,
      delayMix: 0.14,
      drive: 0.08,
      volume: 0.85,
    },
  },
  {
    id: 'organ_vintage',
    name: 'Órgano Vintage',
    family: 'keys',
    familyLabel: 'Teclas',
    engine: 'organ',
    description: 'Armónicos de tiradores clásicos con cuerpo constante.',
    accentColor: '#F29F67',
    defaultOctave: 4,
    params: {
      attack: 0.015,
      decay: 0.12,
      sustain: 0.9,
      release: 0.18,
      filterCutoff: 4400,
      filterQ: 1.0,
      vibratoDepth: 9,
      vibratoRate: 5.8,
      reverbMix: 0.22,
      delayMix: 0,
      drive: 0.16,
      volume: 0.75,
    },
  },
  {
    id: 'clavinet_funk',
    name: 'Clavinet Funk',
    family: 'keys',
    familyLabel: 'Teclas',
    engine: 'clavinet',
    description: 'Ataque percusivo y brillante perfecto para grooves rítmicos.',
    accentColor: '#E56B6F',
    defaultOctave: 4,
    params: {
      attack: 0.004,
      decay: 0.24,
      sustain: 0.16,
      release: 0.16,
      filterCutoff: 5600,
      filterQ: 2.2,
      vibratoDepth: 0,
      vibratoRate: 5,
      reverbMix: 0.14,
      delayMix: 0.08,
      drive: 0.22,
      volume: 0.8,
    },
  },
  {
    id: 'guitar_acoustic',
    name: 'Guitarra Acústica',
    family: 'strings',
    familyLabel: 'Cuerdas',
    engine: 'acoustic_guitar',
    description: 'Pulsación de cuerda cálida y definida para acordes y arpegios.',
    accentColor: '#D4A373',
    defaultOctave: 3,
    params: {
      attack: 0.005,
      decay: 0.62,
      sustain: 0.12,
      release: 0.55,
      filterCutoff: 4600,
      filterQ: 1.4,
      vibratoDepth: 2,
      vibratoRate: 4.5,
      reverbMix: 0.25,
      delayMix: 0.08,
      drive: 0.05,
      volume: 0.88,
    },
  },
  {
    id: 'guitar_electric',
    name: 'Guitarra Eléctrica',
    family: 'strings',
    familyLabel: 'Cuerdas',
    engine: 'electric_guitar',
    description: 'Tono con overdrive suave ideal para riffs y melodías con carácter.',
    accentColor: '#FF5C6C',
    defaultOctave: 3,
    params: {
      attack: 0.008,
      decay: 0.45,
      sustain: 0.48,
      release: 0.38,
      filterCutoff: 3800,
      filterQ: 2.4,
      vibratoDepth: 8,
      vibratoRate: 5.5,
      reverbMix: 0.3,
      delayMix: 0.24,
      drive: 0.55,
      volume: 0.78,
    },
  },
  {
    id: 'harp_kalimba',
    name: 'Arpa / Kalimba',
    family: 'strings',
    familyLabel: 'Cuerdas',
    engine: 'harp',
    description: 'Punteo cristalino y suave ideal para intros etéreos.',
    accentColor: '#88E0D0',
    defaultOctave: 4,
    params: {
      attack: 0.004,
      decay: 0.85,
      sustain: 0.08,
      release: 1.1,
      filterCutoff: 8400,
      filterQ: 1.0,
      vibratoDepth: 2,
      vibratoRate: 4,
      reverbMix: 0.48,
      delayMix: 0.22,
      drive: 0,
      volume: 0.85,
    },
  },
  {
    id: 'strings_ensemble',
    name: 'Violín / Cuerdas',
    family: 'strings',
    familyLabel: 'Cuerdas',
    engine: 'strings_ensemble',
    description: 'Ensamble de cuerdas cinematográficas con entrada expresiva.',
    accentColor: '#C59DF5',
    defaultOctave: 4,
    params: {
      attack: 0.22,
      decay: 0.4,
      sustain: 0.82,
      release: 0.95,
      filterCutoff: 3900,
      filterQ: 0.9,
      vibratoDepth: 10,
      vibratoRate: 5.2,
      reverbMix: 0.5,
      delayMix: 0.1,
      drive: 0.02,
      volume: 0.76,
    },
  },
  {
    id: 'flute_soft',
    name: 'Flauta Travesera',
    family: 'winds',
    familyLabel: 'Vientos',
    engine: 'flute',
    description: 'Soplo suave con armónico de aire natural y vibrato sutil.',
    accentColor: '#A3D9FF',
    defaultOctave: 5,
    params: {
      attack: 0.09,
      decay: 0.18,
      sustain: 0.78,
      release: 0.42,
      filterCutoff: 5200,
      filterQ: 1.2,
      vibratoDepth: 9,
      vibratoRate: 5.0,
      reverbMix: 0.42,
      delayMix: 0.16,
      drive: 0,
      volume: 0.82,
    },
  },
  {
    id: 'sax_warm',
    name: 'Saxofón / Clarinete',
    family: 'winds',
    familyLabel: 'Vientos',
    engine: 'sax',
    description: 'Caña cálida y vocal para solos de jazz, chill y pop.',
    accentColor: '#F3C969',
    defaultOctave: 4,
    params: {
      attack: 0.06,
      decay: 0.22,
      sustain: 0.74,
      release: 0.3,
      filterCutoff: 2900,
      filterQ: 2.6,
      vibratoDepth: 11,
      vibratoRate: 5.1,
      reverbMix: 0.32,
      delayMix: 0.1,
      drive: 0.14,
      volume: 0.8,
    },
  },
  {
    id: 'brass_trumpet',
    name: 'Trompeta / Brass',
    family: 'winds',
    familyLabel: 'Vientos',
    engine: 'brass',
    description: 'Metales brillantes y potentes para drops, trap y synthwave.',
    accentColor: '#FFB347',
    defaultOctave: 4,
    params: {
      attack: 0.055,
      decay: 0.25,
      sustain: 0.72,
      release: 0.28,
      filterCutoff: 4200,
      filterQ: 1.8,
      vibratoDepth: 5,
      vibratoRate: 5.2,
      reverbMix: 0.28,
      delayMix: 0.08,
      drive: 0.16,
      volume: 0.78,
    },
  },
  {
    id: 'bass_upright',
    name: 'Bajo Acústico',
    family: 'bass',
    familyLabel: 'Bajo',
    engine: 'upright_bass',
    description: 'Grave redondeado de contrabajo con definición cálida.',
    accentColor: '#9C89B8',
    defaultOctave: 2,
    params: {
      attack: 0.012,
      decay: 0.42,
      sustain: 0.26,
      release: 0.34,
      filterCutoff: 1100,
      filterQ: 1.3,
      vibratoDepth: 0,
      vibratoRate: 4,
      reverbMix: 0.12,
      delayMix: 0,
      drive: 0.08,
      volume: 0.92,
    },
  },
  {
    id: 'bass_808',
    name: 'Bajo 808 Sub',
    family: 'bass',
    familyLabel: 'Bajo',
    engine: 'bass_808',
    description: 'Golpe inicial con caída de tono y sub-grave profundo.',
    accentColor: '#FF3B4E',
    defaultOctave: 2,
    params: {
      attack: 0.004,
      decay: 0.78,
      sustain: 0.45,
      release: 0.42,
      filterCutoff: 880,
      filterQ: 1.5,
      vibratoDepth: 0,
      vibratoRate: 4,
      reverbMix: 0.05,
      delayMix: 0,
      drive: 0.32,
      volume: 0.95,
    },
  },
  {
    id: 'synth_lead',
    name: 'Sintetizador Lead',
    family: 'synth',
    familyLabel: 'Sintetizadores',
    engine: 'lead_synth',
    description: 'Doble oscilador brillante con presencia moderna para melodías.',
    accentColor: '#5CD8EE',
    defaultOctave: 4,
    params: {
      attack: 0.015,
      decay: 0.26,
      sustain: 0.68,
      release: 0.36,
      filterCutoff: 7400,
      filterQ: 2.8,
      vibratoDepth: 7,
      vibratoRate: 5.5,
      reverbMix: 0.34,
      delayMix: 0.28,
      drive: 0.18,
      volume: 0.78,
    },
  },
  {
    id: 'pad_lore_cosmic',
    name: 'Pad Cósmico (Lore)',
    family: 'synth',
    familyLabel: 'Sintetizadores',
    engine: 'cosmic_pad',
    description: 'Atmósfera envolvente inspirada en la paleta Lore Engine.',
    accentColor: '#7F48C8',
    defaultOctave: 3,
    params: {
      attack: 0.42,
      decay: 0.8,
      sustain: 0.84,
      release: 1.45,
      filterCutoff: 3200,
      filterQ: 1.4,
      vibratoDepth: 12,
      vibratoRate: 3.4,
      reverbMix: 0.68,
      delayMix: 0.3,
      drive: 0.05,
      volume: 0.78,
    },
  },
  {
    id: 'bells_music_box',
    name: 'Campanas / Cajita',
    family: 'bells',
    familyLabel: 'Campanas',
    engine: 'music_box',
    description: 'Timbre FM cristalino ideal para arreglos mágicos y lo-fi.',
    accentColor: '#F3E2B8',
    defaultOctave: 5,
    params: {
      attack: 0.003,
      decay: 0.95,
      sustain: 0.05,
      release: 1.25,
      filterCutoff: 11500,
      filterQ: 0.9,
      vibratoDepth: 3,
      vibratoRate: 4.5,
      reverbMix: 0.56,
      delayMix: 0.32,
      drive: 0,
      volume: 0.8,
    },
  },
];

function getCustomSoundsKey(userId?: string | null): string {
  return `sonata_custom_instruments_v1_${userId || 'guest'}`;
}

export function loadCustomInstrumentSounds(
  userId?: string | null
): InstrumentPreset[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(getCustomSoundsKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is InstrumentPreset =>
        Boolean(item && typeof item.id === 'string' && typeof item.name === 'string' && item.params)
      )
      .slice(0, 48);
  } catch {
    return [];
  }
}

export function saveCustomInstrumentSounds(
  userId: string | null | undefined,
  sounds: InstrumentPreset[]
): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      getCustomSoundsKey(userId),
      JSON.stringify(sounds.slice(0, 48))
    );
  } catch {
    // ignore quota errors
  }
}

function midiToFreqLocal(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function makeDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 256;
  const buf = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buf);
  const k = Math.max(0.1, amount * 40);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

const impulseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

function getSharedReverbImpulse(ctx: BaseAudioContext): AudioBuffer {
  const existing = impulseCache.get(ctx);
  if (existing) return existing;
  const length = Math.floor(ctx.sampleRate * 2.1);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const decay = Math.pow(1 - i / length, 2.4);
      data[i] = (Math.random() * 2 - 1) * decay;
    }
  }
  impulseCache.set(ctx, buffer);
  return buffer;
}

export function triggerInstrumentNote(
  ctx: BaseAudioContext,
  preset: InstrumentPreset,
  midi: number,
  startTime: number,
  durationSec: number,
  velocity = 0.85,
  destination?: AudioNode
): void {
  const p = preset.params;
  const freq = midiToFreqLocal(midi);
  const out = destination || ctx.destination;

  const env = ctx.createGain();
  const safeStart = Math.max(ctx.currentTime, startTime);
  const peak = Math.max(0.05, Math.min(1, velocity)) * p.volume * 0.42;
  const att = Math.max(0.002, p.attack);
  const dec = Math.max(0.015, p.decay);
  const sus = Math.max(0.001, p.sustain) * peak;
  const rel = Math.max(0.04, p.release);
  const noteEnd = safeStart + Math.max(0.08, durationSec);

  env.gain.setValueAtTime(0.0001, safeStart);
  env.gain.linearRampToValueAtTime(peak, safeStart + att);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0002, sus), safeStart + att + dec);
  env.gain.setValueAtTime(Math.max(0.0002, sus), Math.max(safeStart + att + dec, noteEnd));
  env.gain.exponentialRampToValueAtTime(0.0001, noteEnd + rel);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(16000, p.filterCutoff * 1.15), safeStart);
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(120, p.filterCutoff * 0.72),
    noteEnd + rel * 0.5
  );
  filter.Q.setValueAtTime(p.filterQ, safeStart);

  // Optional saturation
  let chainHead: AudioNode = filter;
  if (p.drive > 0.04) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeDriveCurve(p.drive);
    shaper.oversample = '2x';
    filter.connect(shaper);
    shaper.connect(env);
  } else {
    filter.connect(env);
  }

  // Dry path + Reverb + Delay send
  env.connect(out);
  if (p.reverbMix > 0.02) {
    const conv = ctx.createConvolver();
    conv.buffer = getSharedReverbImpulse(ctx);
    const wet = ctx.createGain();
    wet.gain.value = p.reverbMix * 0.75;
    env.connect(conv);
    conv.connect(wet);
    wet.connect(out);
  }
  if (p.delayMix > 0.02) {
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.28;
    const fb = ctx.createGain();
    fb.gain.value = 0.34;
    const dwet = ctx.createGain();
    dwet.gain.value = p.delayMix * 0.65;
    env.connect(delay);
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(dwet);
    dwet.connect(out);
  }

  // Vibrato LFO (shared across oscillators in this voice)
  let lfo: OscillatorNode | null = null;
  let lfoGain: GainNode | null = null;
  if (p.vibratoDepth > 0.5) {
    lfo = ctx.createOscillator();
    lfoGain = ctx.createGain();
    lfo.frequency.value = p.vibratoRate;
    lfoGain.gain.value = p.vibratoDepth;
    lfo.connect(lfoGain);
    lfo.start(safeStart);
    lfo.stop(noteEnd + rel + 0.05);
  }

  const spawnOsc = (
    type: OscillatorType,
    mult: number,
    detune: number,
    gainVal: number,
    freqDrop?: { startMult: number; dropTime: number }
  ) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(
      freqDrop ? freq * mult * freqDrop.startMult : freq * mult,
      safeStart
    );
    if (freqDrop) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(24, freq * mult),
        safeStart + freqDrop.dropTime
      );
    }
    osc.detune.value = detune;
    g.gain.value = gainVal;
    if (lfoGain) lfoGain.connect(osc.detune);
    osc.connect(g);
    g.connect(chainHead);
    osc.start(safeStart);
    osc.stop(noteEnd + rel + 0.06);
    return osc;
  };

  switch (preset.engine) {
    case 'acoustic_piano':
      spawnOsc('triangle', 1, 0, 0.72);
      spawnOsc('sine', 2, 1.5, 0.24);
      spawnOsc('sawtooth', 1, -1.5, 0.14);
      break;
    case 'electric_piano':
      spawnOsc('sine', 1, 0, 0.78);
      spawnOsc('triangle', 2, 2, 0.22);
      spawnOsc('sine', 4, -2, 0.09);
      break;
    case 'organ':
      spawnOsc('sine', 0.5, 0, 0.35);
      spawnOsc('sine', 1, 0, 0.55);
      spawnOsc('sine', 2, 0, 0.3);
      spawnOsc('sine', 3, 1.5, 0.18);
      break;
    case 'clavinet':
      spawnOsc('sawtooth', 1, 0, 0.52);
      spawnOsc('square', 2, 4, 0.2);
      break;
    case 'acoustic_guitar':
      spawnOsc('triangle', 1, 0, 0.65);
      spawnOsc('sawtooth', 1, 2.5, 0.22);
      spawnOsc('sine', 3, -1, 0.1);
      break;
    case 'electric_guitar':
      spawnOsc('sawtooth', 1, -3, 0.45);
      spawnOsc('square', 1, 3, 0.28);
      spawnOsc('triangle', 2, 0, 0.16);
      break;
    case 'harp':
      spawnOsc('sine', 1, 0, 0.7);
      spawnOsc('triangle', 2, 1, 0.26);
      break;
    case 'strings_ensemble':
      spawnOsc('sawtooth', 1, -10, 0.32);
      spawnOsc('sawtooth', 1, 0, 0.3);
      spawnOsc('sawtooth', 1, 10, 0.32);
      break;
    case 'flute': {
      spawnOsc('sine', 1, 0, 0.68);
      spawnOsc('triangle', 2, 0, 0.12);
      // Soft breath air burst
      const noiseLen = Math.max(128, Math.floor(ctx.sampleRate * (durationSec + rel)));
      const nBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const nd = nBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) nd[i] = (Math.random() * 2 - 1) * 0.25;
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = nBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.max(900, freq * 2.2);
      bp.Q.value = 1.6;
      const ng = ctx.createGain();
      ng.gain.value = 0.09;
      nSrc.connect(bp);
      bp.connect(ng);
      ng.connect(chainHead);
      nSrc.start(safeStart);
      nSrc.stop(noteEnd + rel + 0.03);
      break;
    }
    case 'sax':
      spawnOsc('square', 1, -2, 0.36);
      spawnOsc('sawtooth', 1, 2, 0.34);
      break;
    case 'brass':
      spawnOsc('sawtooth', 1, -5, 0.42);
      spawnOsc('sawtooth', 1, 5, 0.42);
      spawnOsc('triangle', 0.5, 0, 0.22);
      break;
    case 'upright_bass':
      spawnOsc('triangle', 1, 0, 0.78);
      spawnOsc('sine', 0.5, 0, 0.38);
      break;
    case 'bass_808':
      spawnOsc('sine', 1, 0, 0.92, { startMult: 2.8, dropTime: 0.065 });
      spawnOsc('triangle', 1, 0, 0.22, { startMult: 2.1, dropTime: 0.05 });
      break;
    case 'lead_synth':
      spawnOsc('sawtooth', 1, -7, 0.42);
      spawnOsc('sawtooth', 1, 7, 0.42);
      spawnOsc('square', 2, 0, 0.12);
      break;
    case 'cosmic_pad':
      spawnOsc('sawtooth', 1, -14, 0.26);
      spawnOsc('sawtooth', 1, 14, 0.26);
      spawnOsc('triangle', 2, 5, 0.24);
      spawnOsc('sine', 0.5, 0, 0.28);
      break;
    case 'music_box': {
      // Simple FM bell chime
      const carrier = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(freq, safeStart);
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 3.5, safeStart);
      modGain.gain.setValueAtTime(freq * 1.4, safeStart);
      modGain.gain.exponentialRampToValueAtTime(1, safeStart + 0.35);
      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(chainHead);
      mod.start(safeStart);
      carrier.start(safeStart);
      mod.stop(noteEnd + rel + 0.06);
      carrier.stop(noteEnd + rel + 0.06);
      spawnOsc('sine', 2, 0, 0.16);
      break;
    }
  }
}

export async function renderInstrumentPhraseToWav(
  preset: InstrumentPreset,
  notes: InstrumentPhraseNote[],
  bpm: number
): Promise<Blob> {
  const secPerBeat = 60 / Math.max(40, bpm);
  const lastEnd = notes.reduce(
    (max, n) => Math.max(max, (n.startBeat + n.durationBeats) * secPerBeat),
    2.0
  );
  const totalSec = Math.min(90, lastEnd + preset.params.release + 1.2);
  const sampleRate = 44100;
  const offline = new OfflineAudioContext(2, Math.ceil(totalSec * sampleRate), sampleRate);

  const master = offline.createGain();
  master.gain.value = 0.85;
  master.connect(offline.destination);

  for (const n of notes) {
    triggerInstrumentNote(
      offline,
      preset,
      n.midi,
      n.startBeat * secPerBeat,
      Math.max(0.1, n.durationBeats * secPerBeat),
      n.velocity,
      master
    );
  }

  const rendered = await offline.startRendering();
  return encodeAudioBufferToWav(rendered);
}

// ==========================================
// CHORD PROGRESSION GENERATOR
// ==========================================
export interface ChordProgressionTemplate {
  id: string;
  name: string;
  mood: string;
  chords: number[][]; // semitone offsets from root MIDI
}

export const CHORD_PROGRESSIONS: ChordProgressionTemplate[] = [
  {
    id: 'pop_classic',
    name: 'Pop Clásico',
    mood: 'Luminosa y pegajosa',
    chords: [
      [0, 4, 7],
      [7, 11, 14],
      [9, 12, 16],
      [5, 9, 12],
    ],
  },
  {
    id: 'lofi_chill',
    name: 'Lo-Fi Chill',
    mood: 'Nostálgica y cálida',
    chords: [
      [2, 5, 9, 12],
      [7, 11, 14, 17],
      [0, 4, 7, 11],
      [9, 12, 16, 19],
    ],
  },
  {
    id: 'trap_dark',
    name: 'Trap Oscuro',
    mood: 'Tensa y atmosférica',
    chords: [
      [0, 3, 7],
      [8, 12, 15],
      [7, 10, 14],
      [5, 8, 12],
    ],
  },
  {
    id: 'synthwave',
    name: 'Synthwave 80s',
    mood: 'Nocturna y épica',
    chords: [
      [9, 12, 16],
      [5, 9, 12],
      [0, 4, 7],
      [7, 11, 14],
    ],
  },
  {
    id: 'jazz_velvet',
    name: 'Jazz Terciopelo',
    mood: 'Sofisticada (ii-V-I)',
    chords: [
      [2, 5, 9, 12],
      [7, 11, 14, 17],
      [0, 4, 7, 11],
      [0, 4, 7, 11],
    ],
  },
  {
    id: 'reggaeton',
    name: 'Urbano / Reggaetón',
    mood: 'Rítmica y bailable',
    chords: [
      [9, 12, 16],
      [5, 9, 12],
      [7, 11, 14],
      [4, 7, 11],
    ],
  },
  {
    id: 'emotional',
    name: 'Emotiva (Lore)',
    mood: 'Cósmica y cinematográfica',
    chords: [
      [0, 3, 7, 10],
      [8, 12, 15, 19],
      [3, 7, 10, 14],
      [10, 14, 17, 22],
    ],
  },
];

export const ROOT_KEYS: { label: string; semitone: number }[] = [
  { label: 'Do (C)', semitone: 0 },
  { label: 'Do# (C#)', semitone: 1 },
  { label: 'Re (D)', semitone: 2 },
  { label: 'Re# (D#)', semitone: 3 },
  { label: 'Mi (E)', semitone: 4 },
  { label: 'Fa (F)', semitone: 5 },
  { label: 'Fa# (F#)', semitone: 6 },
  { label: 'Sol (G)', semitone: 7 },
  { label: 'Sol# (G#)', semitone: 8 },
  { label: 'La (A)', semitone: 9 },
  { label: 'La# (A#)', semitone: 10 },
  { label: 'Si (B)', semitone: 11 },
];

export function buildProgressionNotes(
  templateId: string,
  rootSemitone: number,
  octave = 4,
  beatsPerChord = 2
): InstrumentPhraseNote[] {
  const tpl =
    CHORD_PROGRESSIONS.find((c) => c.id === templateId) || CHORD_PROGRESSIONS[0];
  const baseMidi = (octave + 1) * 12 + rootSemitone;
  const out: InstrumentPhraseNote[] = [];
  tpl.chords.forEach((intervals, chordIdx) => {
    const startBeat = chordIdx * beatsPerChord;
    intervals.forEach((iv, i) => {
      out.push({
        id: `prog_${Date.now()}_${chordIdx}_${i}`,
        midi: Math.min(96, Math.max(24, baseMidi + iv)),
        startBeat,
        durationBeats: Math.max(0.5, beatsPerChord - 0.1),
        velocity: 0.78 - i * 0.04,
      });
    });
  });
  return out;
}

// ==========================================
// STANDARD MIDI FILE (.mid) EXPORTER
// ==========================================
function encodeVarLen(value: number): number[] {
  let buffer = value & 0x7f;
  const bytes: number[] = [];
  while ((value >>= 7) > 0) {
    buffer <<= 8;
    buffer |= (value & 0x7f) | 0x80;
  }
  while (true) {
    bytes.push(buffer & 0xff);
    if (buffer & 0x80) buffer >>= 8;
    else break;
  }
  return bytes;
}

export function encodeMidiFile(
  notes: { midi: number; startBeat: number; durationBeats: number; velocity?: number }[],
  bpm: number,
  trackName = 'Sonata'
): Blob {
  const ppq = 480;
  const tempoMicros = Math.round(60_000_000 / Math.max(40, Math.min(240, bpm)));

  type MidiEvent = { tick: number; bytes: number[] };
  const events: MidiEvent[] = [
    {
      tick: 0,
      bytes: [
        0xff,
        0x51,
        0x03,
        (tempoMicros >> 16) & 0xff,
        (tempoMicros >> 8) & 0xff,
        tempoMicros & 0xff,
      ],
    },
  ];

  // Track name meta event
  const nameBytes = Array.from(new TextEncoder().encode(trackName.slice(0, 32)));
  events.push({
    tick: 0,
    bytes: [0xff, 0x03, nameBytes.length, ...nameBytes],
  });

  for (const n of notes) {
    const startTick = Math.max(0, Math.round(n.startBeat * ppq));
    const endTick = Math.max(startTick + 60, Math.round((n.startBeat + n.durationBeats) * ppq));
    const midi = Math.max(0, Math.min(127, Math.round(n.midi)));
    const vel = Math.max(20, Math.min(127, Math.round((n.velocity ?? 0.8) * 127)));
    events.push({ tick: startTick, bytes: [0x90, midi, vel] });
    events.push({ tick: endTick, bytes: [0x80, midi, 0] });
  }

  events.sort((a, b) => a.tick - b.tick);

  const trackData: number[] = [];
  let lastTick = 0;
  for (const ev of events) {
    const delta = Math.max(0, ev.tick - lastTick);
    lastTick = ev.tick;
    trackData.push(...encodeVarLen(delta), ...ev.bytes);
  }
  // End of track
  trackData.push(0x00, 0xff, 0x2f, 0x00);

  const trackLen = trackData.length;
  const header = [
    0x4d, 0x54, 0x68, 0x64, // MThd
    0x00, 0x00, 0x00, 0x06, // header length
    0x00, 0x00, // format 0
    0x00, 0x01, // 1 track
    (ppq >> 8) & 0xff, ppq & 0xff,
    0x4d, 0x54, 0x72, 0x6b, // MTrk
    (trackLen >> 24) & 0xff,
    (trackLen >> 16) & 0xff,
    (trackLen >> 8) & 0xff,
    trackLen & 0xff,
  ];

  const out = new Uint8Array(header.length + trackData.length);
  out.set(header, 0);
  out.set(trackData, header.length);
  return new Blob([out], { type: 'audio/midi' });
}

export function downloadBlobFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// ==========================================
// LIGHTWEIGHT KEY & BPM DETECTOR
// ==========================================
const NOTE_LABELS_ES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

export function detectKeyAndBpmFromBuffer(buffer: AudioBuffer): {
  bpm: number;
  keyLabel: string;
} {
  const data = buffer.getChannelData(0);
  const sr = buffer.sampleRate;

  // --- BPM Estimation via amplitude envelope autocorrelation ---
  const maxSamples = Math.min(data.length, sr * 25);
  const hop = Math.max(256, Math.floor(sr / 100)); // ~100 env frames/sec
  const envLen = Math.floor(maxSamples / hop);
  const env = new Float32Array(envLen);
  for (let i = 0; i < envLen; i++) {
    let sum = 0;
    const start = i * hop;
    for (let j = 0; j < hop; j++) {
      const v = data[start + j] || 0;
      sum += v * v;
    }
    env[i] = Math.sqrt(sum / hop);
  }
  const envRate = sr / hop;
  const minLag = Math.floor(envRate * (60 / 180));
  const maxLag = Math.min(envLen - 1, Math.floor(envRate * (60 / 68)));
  let bestLag = Math.floor(envRate * 0.5);
  let bestCorr = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    for (let i = 0; i < envLen - lag; i++) {
      corr += env[i] * env[i + lag];
    }
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }
  let estBpm = Math.round((60 * envRate) / Math.max(1, bestLag));
  if (estBpm < 70) estBpm *= 2;
  if (estBpm > 175) estBpm = Math.round(estBpm / 2);

  // --- Dominant Key Estimation via Goertzel pitch-class energy ---
  const sliceLen = Math.min(data.length, Math.floor(sr * 1.5));
  const startOffset = Math.floor(Math.max(0, data.length * 0.25));
  const chroma = new Float64Array(12);
  for (let pc = 0; pc < 12; pc++) {
    let energy = 0;
    for (const octave of [3, 4]) {
      const midi = (octave + 1) * 12 + pc;
      const targetFreq = midiToFreqLocal(midi);
      const omega = (2 * Math.PI * targetFreq) / sr;
      const coeff = 2 * Math.cos(omega);
      let s1 = 0;
      let s2 = 0;
      for (let i = 0; i < sliceLen; i++) {
        const s0 = (data[startOffset + i] || 0) + coeff * s1 - s2;
        s2 = s1;
        s1 = s0;
      }
      energy += Math.max(0, s1 * s1 + s2 * s2 - coeff * s1 * s2);
    }
    chroma[pc] = energy;
  }

  let bestPc = 0;
  let bestScore = -1;
  for (let pc = 0; pc < 12; pc++) {
    // Simple major triad profile weight
    const score = chroma[pc] + chroma[(pc + 4) % 12] * 0.7 + chroma[(pc + 7) % 12] * 0.85;
    if (score > bestScore) {
      bestScore = score;
      bestPc = pc;
    }
  }

  return {
    bpm: Math.max(60, Math.min(180, estBpm || 120)),
    keyLabel: NOTE_LABELS_ES[bestPc],
  };
}
