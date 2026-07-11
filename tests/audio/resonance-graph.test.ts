import { describe, expect, it } from 'vitest';

import type { ResonanceScore } from '../../src/core/resonance';
import { scheduleResonanceGraph } from '../../src/audio/resonance-graph';
import { FakeAudioContext, type FakeConnection } from './fakes';

const NOW = 12.5;

const SCORE = {
  seed: 'graph contract',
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
} as const satisfies ResonanceScore;

describe('scheduleResonanceGraph', () => {
  it('constructs and schedules the complete bounded score graph', () => {
    const context = new FakeAudioContext(NOW, 'running');

    scheduleResonanceGraph(context, SCORE);

    expect(context.oscillators).toHaveLength(5);
    expect(context.gains).toHaveLength(6);
    expect(context.filters).toHaveLength(5);
    expect(context.panners).toHaveLength(5);

    const master = context.gains[0]!;
    const expectedConnections: FakeConnection[] = [
      { source: master, destination: context.destination },
    ];

    for (const [index, voice] of SCORE.voices.entries()) {
      const oscillator = context.oscillators[index]!;
      const gain = context.gains[index + 1]!;
      const filter = context.filters[index]!;
      const panner = context.panners[index]!;
      const entryTime = NOW + voice.entrySeconds;
      const endTime = entryTime + voice.durationSeconds;

      expectedConnections.push(
        { source: oscillator, destination: gain },
        { source: gain, destination: filter },
        { source: filter, destination: panner },
        { source: panner, destination: master },
      );

      expect(oscillator.type).toBe(voice.waveform);
      expect(oscillator.frequency.automationCalls).toEqual([
        {
          method: 'setValueAtTime',
          value: voice.frequencyHz,
          time: entryTime,
        },
      ]);
      expect(gain.gain.automationCalls).toEqual([
        { method: 'setValueAtTime', value: 0, time: entryTime },
        {
          method: 'linearRampToValueAtTime',
          value: voice.gain,
          time: entryTime + voice.fadeInSeconds,
        },
        {
          method: 'setValueAtTime',
          value: voice.gain,
          time: endTime - voice.fadeOutSeconds,
        },
        { method: 'linearRampToValueAtTime', value: 0, time: endTime },
      ]);
      expect(filter.type).toBe('lowpass');
      expect(filter.frequency.automationCalls).toEqual([
        {
          method: 'setValueAtTime',
          value: voice.brightnessHz,
          time: entryTime,
        },
      ]);
      expect(panner.pan.automationCalls).toEqual([
        { method: 'setValueAtTime', value: voice.pan, time: entryTime },
      ]);
      expect(oscillator.startCalls).toEqual([entryTime]);
      expect(oscillator.stopCalls).toEqual([endTime]);
      expect(endTime).toBeLessThanOrEqual(NOW + 7);
    }

    expect(context.connections).toEqual(expectedConnections);
    expect(master.gain.automationCalls).toEqual([
      { method: 'setValueAtTime', value: 0, time: NOW },
      {
        method: 'linearRampToValueAtTime',
        value: SCORE.masterGain,
        time: NOW + 0.4,
      },
      {
        method: 'setValueAtTime',
        value: SCORE.masterGain,
        time: NOW + 5.8,
      },
      { method: 'linearRampToValueAtTime', value: 0, time: NOW + 7 },
    ]);
    expect(context.oscillators.flatMap(({ stopCalls }) => stopCalls)).toSatisfy(
      (times: Array<number | undefined>) =>
        times.every((time) => time !== undefined && time <= NOW + 7),
    );
  });

  it('fades every source early and disconnects every node once', () => {
    const context = new FakeAudioContext(NOW, 'running');
    const graph = scheduleResonanceGraph(context, SCORE);
    const fadeStart = NOW + 2;
    context.currentTime = fadeStart;

    graph.fadeAndStop(0.12);
    graph.disconnect();
    graph.disconnect();

    expect(context.gains[0]!.gain.automationCalls.slice(-2)).toEqual([
      { method: 'holdAtTime', time: fadeStart },
      {
        method: 'linearRampToValueAtTime',
        value: 0,
        time: fadeStart + 0.12,
      },
    ]);

    for (const oscillator of context.oscillators) {
      expect(oscillator.stopCalls.at(-1)).toBe(fadeStart + 0.12);
    }

    for (const node of context.createdNodes) {
      expect(node.disconnectCalls).toHaveLength(1);
    }
  });

  it('stops and disconnects every partial node when scheduling fails', () => {
    const context = new FakeAudioContext(NOW, 'running');
    context.connectFailureCall = 4;

    expect(() => scheduleResonanceGraph(context, SCORE)).toThrow(
      'Injected connection failure at call 4.',
    );

    expect(context.createdNodes.length).toBeGreaterThan(0);

    for (const node of context.createdNodes) {
      expect(node.disconnectCalls).toHaveLength(1);
    }

    for (const oscillator of context.oscillators) {
      expect(oscillator.stopCalls).toContain(NOW);
    }
  });

  it('stops started sources and disconnects only owned nodes on later failure', () => {
    const context = new FakeAudioContext(NOW, 'running');
    context.connectFailureCall = 6;

    expect(() => scheduleResonanceGraph(context, SCORE)).toThrow(
      'Injected connection failure at call 6.',
    );

    expect(
      context.oscillators.some(({ startCalls }) => startCalls.length > 0),
    ).toBe(true);

    for (const oscillator of context.oscillators) {
      expect(oscillator.stopCalls).toContain(NOW);
    }

    for (const node of context.createdNodes) {
      expect(node.disconnectCalls).toHaveLength(1);
    }

    expect(context.destination.disconnectCalls).toHaveLength(0);
  });
});
