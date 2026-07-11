import type { ResonanceScore } from '../core/resonance';
import type {
  AudioContextLike,
  AudioNodeLike,
  OscillatorNodeLike,
} from './audio-context';

export interface ScheduledResonanceGraph {
  fadeAndStop(fadeSeconds: number): void;
  disconnect(): void;
}

function cleanUpPartialGraph(
  context: AudioContextLike,
  oscillators: readonly OscillatorNodeLike[],
  nodes: readonly AudioNodeLike[],
): void {
  for (const oscillator of oscillators) {
    try {
      oscillator.stop(context.currentTime);
    } catch {
      // Preserve the original construction or scheduling failure.
    }
  }

  for (const node of nodes) {
    try {
      node.disconnect();
    } catch {
      // Attempt cleanup for every node before preserving the original error.
    }
  }
}

export function scheduleResonanceGraph(
  context: AudioContextLike,
  score: ResonanceScore,
): ScheduledResonanceGraph {
  const now = context.currentTime;
  const nodes: AudioNodeLike[] = [];
  const oscillators: OscillatorNodeLike[] = [];

  try {
    const master = context.createGain();
    nodes.push(master);
    context.connect(master, context.destination);
    master.gain.setValueAtTime(0, now);
    master.gain.linearRampToValueAtTime(
      score.masterGain,
      now + score.masterFadeInSeconds,
    );
    master.gain.setValueAtTime(
      score.masterGain,
      now + score.durationSeconds - score.masterFadeOutSeconds,
    );
    master.gain.linearRampToValueAtTime(0, now + score.durationSeconds);

    for (const voice of score.voices) {
      const oscillator = context.createOscillator();
      nodes.push(oscillator);
      oscillators.push(oscillator);

      const voiceGain = context.createGain();
      nodes.push(voiceGain);

      const filter = context.createBiquadFilter();
      nodes.push(filter);

      const panner = context.createStereoPanner();
      nodes.push(panner);

      const entryTime = now + voice.entrySeconds;
      const endTime = entryTime + voice.durationSeconds;

      oscillator.type = voice.waveform;
      oscillator.frequency.setValueAtTime(voice.frequencyHz, entryTime);
      voiceGain.gain.setValueAtTime(0, entryTime);
      voiceGain.gain.linearRampToValueAtTime(
        voice.gain,
        entryTime + voice.fadeInSeconds,
      );
      voiceGain.gain.setValueAtTime(voice.gain, endTime - voice.fadeOutSeconds);
      voiceGain.gain.linearRampToValueAtTime(0, endTime);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(voice.brightnessHz, entryTime);
      panner.pan.setValueAtTime(voice.pan, entryTime);

      context.connect(oscillator, voiceGain);
      context.connect(voiceGain, filter);
      context.connect(filter, panner);
      context.connect(panner, master);

      oscillator.start(entryTime);
      oscillator.stop(endTime);
    }

    let disconnected = false;

    return {
      fadeAndStop(fadeSeconds: number): void {
        const fadeStart = context.currentTime;
        const stopTime = fadeStart + fadeSeconds;
        master.gain.holdAtTime(fadeStart);
        master.gain.linearRampToValueAtTime(0, stopTime);

        for (const oscillator of oscillators) {
          oscillator.stop(stopTime);
        }
      },

      disconnect(): void {
        if (disconnected) {
          return;
        }

        disconnected = true;

        for (const node of nodes) {
          node.disconnect();
        }
      },
    };
  } catch (error) {
    cleanUpPartialGraph(context, oscillators, nodes);
    throw error;
  }
}
