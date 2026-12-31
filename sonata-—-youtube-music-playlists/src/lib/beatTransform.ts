import { extractWaveformPeaks, SCALES } from './audioStudio';
import {
  createEmptyExpertPattern,
  ExpertAudioClip,
  ExpertPattern,
  PianoRollNote,
} from './expertStudio';
import { detectAudioBpmFromBuffer } from './localStore';

export interface SongChop {
  id: string;
  name: string;
  startSec: number;
  buffer: AudioBuffer;
  peaks: number[];
}

export interface SongToBeatAnalysis {
  detectedBpm: number;
  styleLabel: string;
  chops: SongChop[];
  pattern: ExpertPattern;
  dawClips: ExpertAudioClip[];
  synthPresetIndex: number;
}

function createSliceBuffer(
  source: AudioBuffer,
  startSec: number,
  durationSec: number
): AudioBuffer {
  const sr = source.sampleRate;
  const startSample = Math.max(0, Math.floor(startSec * sr));
  const length = Math.max(
    Math.floor(0.08 * sr),
    Math.min(source.length - startSample, Math.floor(durationSec * sr))
  );
  const out = new AudioBuffer({
    numberOfChannels: source.numberOfChannels,
    length,
    sampleRate: sr,
  });

  const fadeInSamples = Math.min(Math.floor(0.006 * sr), Math.floor(length / 4));
  const fadeOutSamples = Math.min(Math.floor(0.025 * sr), Math.floor(length / 3));

  for (let ch = 0; ch < source.numberOfChannels; ch++) {
    const src = source.getChannelData(ch);
    const dst = out.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      let s = src[startSample + i] || 0;
      if (i < fadeInSamples) {
        s *= i / fadeInSamples;
      } else if (i > length - fadeOutSamples) {
        s *= (length - i) / fadeOutSamples;
      }
      dst[i] = s;
    }
  }
  return out;
}

/**
 * Analyzes any AudioBuffer (local MP3/WAV or CORS-enabled direct audio URL)
 * completely in the browser (0 quota, 0 tokens), extracts its BPM and 8 transient
 * slices ("chops"), and builds a playable beat pattern + DAW chop sequence.
 */
export function analyzeSongToBeat(
  sourceBuffer: AudioBuffer,
  songTitle: string
): SongToBeatAnalysis {
  const bpm = detectAudioBpmFromBuffer(sourceBuffer);
  const sr = sourceBuffer.sampleRate;
  const ch0 = sourceBuffer.getChannelData(0);

  // Pick 8 strong onset positions across the body of the song
  const winSize = Math.floor(sr * 0.04); // 40ms
  const totalWindows = Math.floor(sourceBuffer.length / winSize);
  const startWin = Math.min(Math.floor(totalWindows * 0.12), Math.max(0, totalWindows - 20));
  const endWin = Math.max(startWin + 8, Math.floor(totalWindows * 0.88));

  const windowFlux: { win: number; score: number }[] = [];
  let prevEnergy = 0;
  for (let w = startWin; w < endWin; w++) {
    let sum = 0;
    const base = w * winSize;
    for (let i = 0; i < winSize; i++) {
      const s = ch0[base + i] || 0;
      sum += s * s;
    }
    const rms = Math.sqrt(sum / winSize);
    const flux = Math.max(0, rms - prevEnergy * 0.85);
    prevEnergy = rms;
    windowFlux.push({ win: w, score: flux * 0.7 + rms * 0.3 });
  }

  windowFlux.sort((a, b) => b.score - a.score);

  const minSpacingSec = Math.max(0.45, 60 / bpm);
  const chosenStartSecs: number[] = [];
  for (const cand of windowFlux) {
    const t = (cand.win * winSize) / sr;
    if (chosenStartSecs.every((existing) => Math.abs(existing - t) >= minSpacingSec)) {
      chosenStartSecs.push(t);
      if (chosenStartSecs.length >= 8) break;
    }
  }

  // Fallback evenly spaced chops if track is very flat
  while (chosenStartSecs.length < 8) {
    const frac = 0.15 + (chosenStartSecs.length / 8) * 0.7;
    chosenStartSecs.push(Math.max(0, frac * Math.max(1, sourceBuffer.duration - 0.5)));
  }

  chosenStartSecs.sort((a, b) => a - b);

  const stepDur = 60 / bpm / 4;
  const sliceDur = Math.min(0.75, Math.max(0.28, stepDur * 3));

  const chops: SongChop[] = chosenStartSecs.map((sec, idx) => {
    const buf = createSliceBuffer(sourceBuffer, sec, sliceDur);
    return {
      id: `chop_${Date.now()}_${idx}`,
      name: `${songTitle.slice(0, 14)} #${idx + 1}`,
      startSec: sec,
      buffer: buf,
      peaks: extractWaveformPeaks(buf, 70),
    };
  });

  // Build matching rhythmic pattern (16 steps)
  const pat = createEmptyExpertPattern(`beat_${Date.now()}`, `Beat · ${songTitle.slice(0, 16)}`, 16);
  const isSlow = bpm < 96;
  const isFast = bpm > 130;

  // Kick & Snare / Clap groove adapted to BPM
  const kicks = isFast
    ? [0, 3, 6, 8, 11, 14]
    : isSlow
    ? [0, 7, 10]
    : [0, 4, 8, 12];
  const snares = isSlow ? [4, 12] : [4, 12];
  const hats = isFast
    ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
    : [0, 2, 4, 6, 8, 10, 12, 14];

  for (const s of kicks) pat.drums.kick[s] = { active: true, velocity: 0.96 };
  for (const s of snares) pat.drums.snare[s] = { active: true, velocity: 0.9 };
  for (const s of hats) {
    pat.drums.hihat_closed[s] = { active: true, velocity: s % 4 === 0 ? 0.8 : 0.52 };
  }
  pat.drums.bass808[0] = { active: true, velocity: 0.92 };
  pat.drums.bass808[8] = { active: true, velocity: 0.85 };
  if (isSlow) pat.drums.bass808[10] = { active: true, velocity: 0.8 };

  // Trigger the two primary sampled chops inside Beatmaker Pro
  pat.drums.sampler_1[0] = { active: true, velocity: 0.92 };
  pat.drums.sampler_1[8] = { active: true, velocity: 0.9 };
  pat.drums.sampler_2[4] = { active: true, velocity: 0.85 };
  pat.drums.sampler_2[12] = { active: true, velocity: 0.88 };

  // Subtle sub-bass / chord melody notes
  const scale = SCALES.c_min_pent.midiNotes;
  pat.notes = [
    { id: `n_${Date.now()}_0`, step: 0, midi: scale[0] - 12, lengthSteps: 4, velocity: 0.72 },
    { id: `n_${Date.now()}_1`, step: 8, midi: scale[2] - 12, lengthSteps: 4, velocity: 0.68 },
    { id: `n_${Date.now()}_2`, step: 12, midi: scale[1] - 12, lengthSteps: 4, velocity: 0.66 },
  ];

  // Also create 8 sequenced DAW clips spaced neatly on a 16-step (4-beat) groove
  const chopStepPlacements = [0, 2, 4, 6, 8, 10, 12, 14];
  const dawClips: ExpertAudioClip[] = chops.map((chop, idx) => ({
    id: `daw_chop_${Date.now()}_${idx}`,
    name: chop.name,
    buffer: chop.buffer,
    peaks: chop.peaks,
    startTimeSec: chopStepPlacements[idx] * stepDur,
    offsetSec: 0,
    durationSec: chop.buffer.duration,
    fadeInSec: 0.005,
    fadeOutSec: 0.03,
    playbackRate: 1,
    semitones: 0,
    gain: 0.92,
  }));

  const styleLabel = isFast
    ? 'Electro / Trap rápido'
    : isSlow
    ? 'Lo-Fi / Boom-Bap lento'
    : 'House / Groove medio';

  return {
    detectedBpm: bpm,
    styleLabel,
    chops,
    pattern: pat,
    dawClips,
    synthPresetIndex: isSlow ? 0 : isFast ? 4 : 3,
  };
}

/**
 * Zero-quota, zero-download style generator when user selects a song already
 * loaded in their playlist (uses title/artist keywords locally to propose
 * matching BPM, scale, synth patch, and rhythm pattern).
 */
export function generateInspiredBeatFromTrackMeta(
  title: string,
  artist: string
): {
  bpm: number;
  styleLabel: string;
  synthPresetIndex: number;
  pattern: ExpertPattern;
} {
  const text = `${title} ${artist}`.toLowerCase();

  let bpm = 112;
  let styleLabel = 'Pop / Groove moderno';
  let synthPresetIndex = 3;
  let kicks = [0, 4, 8, 12];
  let snares = [4, 12];
  let claps: number[] = [];
  let hats = [0, 2, 4, 6, 8, 10, 12, 14];
  let bass = [0, 6, 8, 14];
  let scale = SCALES.c_min_pent.midiNotes;

  if (/reggaeton|perreo|dembow|bad bunny|feid|karol|j balvin|ozuna|rauw|daddy/.test(text)) {
    bpm = 94;
    styleLabel = 'Reggaetón / Dembow';
    synthPresetIndex = 4;
    kicks = [0, 4, 8, 12];
    snares = [3, 6, 11, 14];
    hats = [0, 2, 4, 6, 8, 10, 12, 14];
    bass = [0, 3, 8, 11];
    scale = SCALES.a_min.midiNotes;
  } else if (/trap|hip hop|rap|drill|phonk|slowed|808|travis|kendrick|bizarrap/.test(text)) {
    bpm = 136;
    styleLabel = 'Trap / 808';
    synthPresetIndex = 4;
    kicks = [0, 6, 10];
    snares = [8];
    claps = [8];
    hats = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
    bass = [0, 3, 6, 10, 14];
    scale = SCALES.c_min_pent.midiNotes;
  } else if (/lofi|lo-fi|chill|study|acoustic|piano|ballad|sad|ambient/.test(text)) {
    bpm = 82;
    styleLabel = 'Lo-Fi Chill';
    synthPresetIndex = 0;
    kicks = [0, 7, 10];
    snares = [4, 12];
    hats = [0, 2, 4, 6, 8, 10, 12, 14];
    bass = [0, 10];
    scale = SCALES.c_maj.midiNotes;
  } else if (/house|techno|edm|dance|club|electronic|synthwave|disco|daft/.test(text)) {
    bpm = 124;
    styleLabel = 'House / Electrónica';
    synthPresetIndex = 1;
    kicks = [0, 4, 8, 12];
    claps = [4, 12];
    snares = [];
    hats = [2, 6, 10, 14];
    bass = [0, 2, 6, 8, 10, 14];
    scale = SCALES.a_min.midiNotes;
  } else if (/rock|metal|indie|punk|guitar/.test(text)) {
    bpm = 120;
    styleLabel = 'Indie / Rock Groove';
    synthPresetIndex = 2;
    kicks = [0, 3, 8, 10];
    snares = [4, 12];
    hats = [0, 2, 4, 6, 8, 10, 12, 14];
    bass = [0, 4, 8, 12];
    scale = SCALES.a_min.midiNotes;
  }

  const pat = createEmptyExpertPattern(
    `inspired_${Date.now()}`,
    `Inspirado: ${title.slice(0, 16)}`,
    16
  );

  for (const s of kicks) pat.drums.kick[s] = { active: true, velocity: 0.95 };
  for (const s of snares) pat.drums.snare[s] = { active: true, velocity: 0.88 };
  for (const s of claps) pat.drums.clap[s] = { active: true, velocity: 0.82 };
  for (const s of hats) {
    pat.drums.hihat_closed[s] = { active: true, velocity: s % 4 === 2 ? 0.78 : 0.55 };
  }
  for (const s of bass) pat.drums.bass808[s] = { active: true, velocity: 0.9 };

  const notes: PianoRollNote[] = [
    { id: `insp_0_${Date.now()}`, step: 0, midi: scale[0], lengthSteps: 3, velocity: 0.82 },
    { id: `insp_1_${Date.now()}`, step: 4, midi: scale[2], lengthSteps: 2, velocity: 0.78 },
    { id: `insp_2_${Date.now()}`, step: 8, midi: scale[3], lengthSteps: 3, velocity: 0.84 },
    { id: `insp_3_${Date.now()}`, step: 12, midi: scale[1], lengthSteps: 2, velocity: 0.74 },
  ];
  pat.notes = notes;

  return { bpm, styleLabel, synthPresetIndex, pattern: pat };
}
