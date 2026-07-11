import {
  INVARIANT_NAMES,
  type InvariantName,
  type InvariantReadings,
} from './invariants';
import { createRandom } from './random';

export const RESONANCE_DURATION_SECONDS = 7;
export type ResonanceWaveform = 'sine' | 'triangle';

export interface ResonanceVoice {
  readonly invariant: InvariantName;
  readonly reading: number;
  readonly waveform: ResonanceWaveform;
  readonly frequencyHz: number;
  readonly gain: number;
  readonly pan: number;
  readonly brightnessHz: number;
  readonly entrySeconds: number;
  readonly durationSeconds: number;
  readonly fadeInSeconds: number;
  readonly fadeOutSeconds: number;
}

export interface ResonanceScore {
  readonly seed: string;
  readonly durationSeconds: number;
  readonly masterGain: number;
  readonly masterFadeInSeconds: number;
  readonly masterFadeOutSeconds: number;
  readonly voices: readonly ResonanceVoice[];
}

const ROOT_MIDI = [43, 44, 45] as const;
const GRAMMARS = [
  [0, 7, 12, 19, 24],
  [0, 5, 12, 17, 24],
  [0, 4, 7, 12, 19],
] as const;
const PAN_CENTERS = [-0.57, -0.3, 0, 0.3, 0.57] as const;

const ROUNDING_FACTOR = 1_000_000;

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function clampAndRound(
  value: number,
  minimum: number,
  maximum: number,
): number {
  const rounded =
    Math.round(clamp(value, minimum, maximum) * ROUNDING_FACTOR) /
    ROUNDING_FACTOR;

  return Object.is(rounded, -0) ? 0 : rounded;
}

function quantizeReading(value: number): number {
  const normalized = Number.isNaN(value) ? 0 : clamp(value, 0, 1);
  return Math.round(normalized * 100);
}

function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function createResonanceScore(
  seed: string,
  readings: InvariantReadings,
): ResonanceScore {
  const random = createRandom(`resonance:${seed}`);
  const rootMidi = ROOT_MIDI[Math.floor(random() * ROOT_MIDI.length)]!;
  const grammar = GRAMMARS[Math.floor(random() * GRAMMARS.length)]!;

  const voices = INVARIANT_NAMES.map((invariant, index): ResonanceVoice => {
    const reading = quantizeReading(readings[invariant]);
    const ratio = reading / 100;
    const waveform: ResonanceWaveform = random() < 0.5 ? 'sine' : 'triangle';
    const frequencyHz = clampAndRound(
      midiToFrequency(rootMidi + grammar[index]!),
      98,
      440,
    );
    const gain = clampAndRound(0.006 + 0.006 * ratio, 0.006, 0.012);
    const pan = clampAndRound(
      PAN_CENTERS[index]! + (random() * 2 - 1) * 0.08,
      -0.65,
      0.65,
    );
    const brightnessHz = clampAndRound(650 + 1150 * ratio, 650, 1800);
    const entrySeconds = clampAndRound(1.25 * (1 - ratio), 0, 1.25);
    const durationSeconds = clampAndRound(
      Math.min(4.5 + 2.5 * ratio, RESONANCE_DURATION_SECONDS - entrySeconds),
      4.5,
      RESONANCE_DURATION_SECONDS,
    );
    const fadeInSeconds = clampAndRound(0.8 - 0.45 * ratio, 0.35, 0.8);
    const fadeOutSeconds = clampAndRound(1 + 0.6 * ratio, 1, 1.6);

    return {
      invariant,
      reading,
      waveform,
      frequencyHz,
      gain,
      pan,
      brightnessHz,
      entrySeconds,
      durationSeconds,
      fadeInSeconds,
      fadeOutSeconds,
    };
  });

  return {
    seed,
    durationSeconds: RESONANCE_DURATION_SECONDS,
    masterGain: 0.5,
    masterFadeInSeconds: 0.4,
    masterFadeOutSeconds: 1.2,
    voices,
  };
}
