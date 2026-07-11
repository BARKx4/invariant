import { describe, expect, it } from 'vitest';

import {
  INVARIANT_NAMES,
  type InvariantReadings,
} from '../../src/core/invariants';
import {
  RESONANCE_DURATION_SECONDS,
  createResonanceScore,
} from '../../src/core/resonance';

const CANONICAL_READINGS: InvariantReadings = {
  curiosity: 0.39,
  care: 0.9,
  coherence: 0.89,
  doubt: 0.2,
  play: 0.64,
};

function uniformReadings(value: number): InvariantReadings {
  return {
    curiosity: value,
    care: value,
    coherence: value,
    doubt: value,
    play: value,
  };
}

describe('createResonanceScore', () => {
  it('pins the canonical resonance projection', () => {
    expect(
      createResonanceScore('care is a form of precision', CANONICAL_READINGS),
    ).toEqual({
      seed: 'care is a form of precision',
      durationSeconds: 7,
      masterGain: 0.5,
      masterFadeInSeconds: 0.4,
      masterFadeOutSeconds: 1.2,
      voices: [
        {
          invariant: 'curiosity',
          reading: 39,
          waveform: 'sine',
          frequencyHz: 110,
          gain: 0.00834,
          pan: -0.519234,
          brightnessHz: 1098.5,
          entrySeconds: 0.7625,
          durationSeconds: 5.475,
          fadeInSeconds: 0.6245,
          fadeOutSeconds: 1.234,
        },
        {
          invariant: 'care',
          reading: 90,
          waveform: 'triangle',
          frequencyHz: 138.591315,
          gain: 0.0114,
          pan: -0.310282,
          brightnessHz: 1685,
          entrySeconds: 0.125,
          durationSeconds: 6.75,
          fadeInSeconds: 0.395,
          fadeOutSeconds: 1.54,
        },
        {
          invariant: 'coherence',
          reading: 89,
          waveform: 'sine',
          frequencyHz: 164.813778,
          gain: 0.01134,
          pan: -0.014109,
          brightnessHz: 1673.5,
          entrySeconds: 0.1375,
          durationSeconds: 6.725,
          fadeInSeconds: 0.3995,
          fadeOutSeconds: 1.534,
        },
        {
          invariant: 'doubt',
          reading: 20,
          waveform: 'triangle',
          frequencyHz: 220,
          gain: 0.0072,
          pan: 0.372947,
          brightnessHz: 880,
          entrySeconds: 1,
          durationSeconds: 5,
          fadeInSeconds: 0.71,
          fadeOutSeconds: 1.12,
        },
        {
          invariant: 'play',
          reading: 64,
          waveform: 'triangle',
          frequencyHz: 329.627557,
          gain: 0.00984,
          pan: 0.491325,
          brightnessHz: 1386,
          entrySeconds: 0.45,
          durationSeconds: 6.1,
          fadeInSeconds: 0.512,
          fadeOutSeconds: 1.384,
        },
      ],
    });
  });

  it('returns structurally equal scores for identical calls', () => {
    expect(createResonanceScore('same field', CANONICAL_READINGS)).toEqual(
      createResonanceScore('same field', CANONICAL_READINGS),
    );
  });

  it('changes the seeded projection when the seed changes', () => {
    const first = createResonanceScore('first field', CANONICAL_READINGS);
    const second = createResonanceScore('second field', CANONICAL_READINGS);

    expect(second.voices).not.toEqual(first.voices);
  });

  it('keeps seeded pitch and waveform stable when readings change', () => {
    const quiet = createResonanceScore('stable field', uniformReadings(0));
    const bright = createResonanceScore('stable field', uniformReadings(1));

    const seededPitchAndWaveform = (
      score: ReturnType<typeof createResonanceScore>,
    ) =>
      score.voices.map(({ frequencyHz, waveform }) => ({
        frequencyHz,
        waveform,
      }));

    expect(seededPitchAndWaveform(bright)).toEqual(
      seededPitchAndWaveform(quiet),
    );
    expect(bright.voices).not.toEqual(quiet.voices);
  });

  it('quantizes malformed readings to bounded integers', () => {
    const score = createResonanceScore('malformed field', {
      curiosity: Number.NaN,
      care: Number.POSITIVE_INFINITY,
      coherence: Number.NEGATIVE_INFINITY,
      doubt: 3,
      play: -2,
    });

    expect(score.voices.map(({ reading }) => reading)).toEqual([
      0, 100, 0, 100, 0,
    ]);
  });

  it('preserves canonical invariant order', () => {
    const score = createResonanceScore('ordered field', CANONICAL_READINGS);

    expect(score.voices.map(({ invariant }) => invariant)).toEqual(
      INVARIANT_NAMES,
    );
  });

  it('keeps every numeric value finite and within its declared bound', () => {
    const scores = [
      createResonanceScore('lower bounds', uniformReadings(0)),
      createResonanceScore('canonical bounds', CANONICAL_READINGS),
      createResonanceScore('upper bounds', uniformReadings(1)),
      createResonanceScore('outlying bounds', uniformReadings(4)),
    ];

    for (const score of scores) {
      expect(score.durationSeconds).toBe(RESONANCE_DURATION_SECONDS);
      expect(score.masterGain).toBeGreaterThanOrEqual(0);
      expect(score.masterGain).toBeLessThanOrEqual(0.5);
      expect(score.masterFadeInSeconds).toBe(0.4);
      expect(score.masterFadeOutSeconds).toBe(1.2);

      for (const voice of score.voices) {
        const numericValues = [
          voice.reading,
          voice.frequencyHz,
          voice.gain,
          voice.pan,
          voice.brightnessHz,
          voice.entrySeconds,
          voice.durationSeconds,
          voice.fadeInSeconds,
          voice.fadeOutSeconds,
        ];

        expect(numericValues.every(Number.isFinite)).toBe(true);
        expect(voice.reading).toBeGreaterThanOrEqual(0);
        expect(voice.reading).toBeLessThanOrEqual(100);
        expect(voice.frequencyHz).toBeGreaterThanOrEqual(98);
        expect(voice.frequencyHz).toBeLessThanOrEqual(440);
        expect(voice.gain).toBeGreaterThanOrEqual(0.006);
        expect(voice.gain).toBeLessThanOrEqual(0.012);
        expect(voice.pan).toBeGreaterThanOrEqual(-0.65);
        expect(voice.pan).toBeLessThanOrEqual(0.65);
        expect(voice.brightnessHz).toBeGreaterThanOrEqual(650);
        expect(voice.brightnessHz).toBeLessThanOrEqual(1800);
        expect(voice.entrySeconds).toBeGreaterThanOrEqual(0);
        expect(voice.entrySeconds).toBeLessThanOrEqual(1.25);
        expect(voice.durationSeconds).toBeGreaterThanOrEqual(4.5);
        expect(voice.durationSeconds).toBeLessThanOrEqual(7);
        expect(voice.fadeInSeconds).toBeGreaterThanOrEqual(0.35);
        expect(voice.fadeInSeconds).toBeLessThanOrEqual(0.8);
        expect(voice.fadeOutSeconds).toBeGreaterThanOrEqual(1);
        expect(voice.fadeOutSeconds).toBeLessThanOrEqual(1.6);
      }
    }
  });

  it('keeps every voice inside the seven-second score window', () => {
    const score = createResonanceScore('bounded window', CANONICAL_READINGS);

    for (const voice of score.voices) {
      expect(voice.entrySeconds + voice.durationSeconds).toBeLessThanOrEqual(
        RESONANCE_DURATION_SECONDS,
      );
    }
  });

  it('keeps the summed voice gain at or below 0.06', () => {
    const score = createResonanceScore('bounded gain', uniformReadings(1));
    const gainSum = score.voices.reduce((sum, voice) => sum + voice.gain, 0);

    expect(gainSum).toBeLessThanOrEqual(0.06);
  });

  it('keeps the mastered summed gain at or below 0.03', () => {
    const score = createResonanceScore('bounded master', uniformReadings(1));
    const gainSum = score.voices.reduce((sum, voice) => sum + voice.gain, 0);

    expect(gainSum * score.masterGain).toBeLessThanOrEqual(0.03);
  });
});
