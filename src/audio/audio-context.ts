export type AudioContextLikeState =
  'suspended' | 'running' | 'closed' | 'interrupted';

export interface AudioParamLike {
  readonly value: number;
  holdAtTime(time: number): void;
  setValueAtTime(value: number, time: number): void;
  linearRampToValueAtTime(value: number, time: number): void;
}

export interface AudioNodeLike {
  disconnect(): void;
}

export interface GainNodeLike extends AudioNodeLike {
  readonly gain: AudioParamLike;
}

export interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorType;
  readonly frequency: AudioParamLike;
  start(time?: number): void;
  stop(time?: number): void;
}

export interface FilterNodeLike extends AudioNodeLike {
  type: BiquadFilterType;
  readonly frequency: AudioParamLike;
}

export interface StereoPannerNodeLike extends AudioNodeLike {
  readonly pan: AudioParamLike;
}

export interface AudioContextLike {
  readonly currentTime: number;
  readonly state: AudioContextLikeState;
  readonly destination: AudioNodeLike;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBiquadFilter(): FilterNodeLike;
  createStereoPanner(): StereoPannerNodeLike;
  connect(source: AudioNodeLike, destination: AudioNodeLike): void;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
  onStateChange(listener: () => void): () => void;
  onError(listener: () => void): () => void;
}

export type AudioContextFactory = () => AudioContextLike;

class BrowserAudioParam implements AudioParamLike {
  constructor(private readonly parameter: AudioParam) {}

  get value(): number {
    return this.parameter.value;
  }

  holdAtTime(time: number): void {
    const parameter = this.parameter as AudioParam & {
      cancelAndHoldAtTime?: (cancelTime: number) => AudioParam;
    };

    if (typeof parameter.cancelAndHoldAtTime === 'function') {
      parameter.cancelAndHoldAtTime(time);
      return;
    }

    const currentValue = parameter.value;
    parameter.cancelScheduledValues(time);
    parameter.setValueAtTime(currentValue, time);
  }

  setValueAtTime(value: number, time: number): void {
    this.parameter.setValueAtTime(value, time);
  }

  linearRampToValueAtTime(value: number, time: number): void {
    this.parameter.linearRampToValueAtTime(value, time);
  }
}

class BrowserAudioNode implements AudioNodeLike {
  constructor(readonly nativeNode: AudioNode) {}

  disconnect(): void {
    this.nativeNode.disconnect();
  }
}

class BrowserGainNode extends BrowserAudioNode implements GainNodeLike {
  readonly gain: AudioParamLike;

  constructor(nativeNode: GainNode) {
    super(nativeNode);
    this.gain = new BrowserAudioParam(nativeNode.gain);
  }
}

class BrowserOscillatorNode
  extends BrowserAudioNode
  implements OscillatorNodeLike
{
  readonly frequency: AudioParamLike;

  constructor(private readonly oscillator: OscillatorNode) {
    super(oscillator);
    this.frequency = new BrowserAudioParam(oscillator.frequency);
  }

  get type(): OscillatorType {
    return this.oscillator.type;
  }

  set type(value: OscillatorType) {
    this.oscillator.type = value;
  }

  start(time?: number): void {
    this.oscillator.start(time);
  }

  stop(time?: number): void {
    this.oscillator.stop(time);
  }
}

class BrowserFilterNode extends BrowserAudioNode implements FilterNodeLike {
  readonly frequency: AudioParamLike;

  constructor(private readonly filter: BiquadFilterNode) {
    super(filter);
    this.frequency = new BrowserAudioParam(filter.frequency);
  }

  get type(): BiquadFilterType {
    return this.filter.type;
  }

  set type(value: BiquadFilterType) {
    this.filter.type = value;
  }
}

class BrowserStereoPannerNode
  extends BrowserAudioNode
  implements StereoPannerNodeLike
{
  readonly pan: AudioParamLike;

  constructor(nativeNode: StereoPannerNode) {
    super(nativeNode);
    this.pan = new BrowserAudioParam(nativeNode.pan);
  }
}

function unwrapAudioNode(node: AudioNodeLike): AudioNode {
  if (!(node instanceof BrowserAudioNode)) {
    throw new TypeError('Audio nodes must belong to the browser adapter.');
  }

  return node.nativeNode;
}

class BrowserAudioContext implements AudioContextLike {
  readonly destination: AudioNodeLike;

  constructor(private readonly context: AudioContext) {
    this.destination = new BrowserAudioNode(context.destination);
  }

  get currentTime(): number {
    return this.context.currentTime;
  }

  get state(): AudioContextLikeState {
    return this.context.state as AudioContextLikeState;
  }

  createGain(): GainNodeLike {
    return new BrowserGainNode(this.context.createGain());
  }

  createOscillator(): OscillatorNodeLike {
    return new BrowserOscillatorNode(this.context.createOscillator());
  }

  createBiquadFilter(): FilterNodeLike {
    return new BrowserFilterNode(this.context.createBiquadFilter());
  }

  createStereoPanner(): StereoPannerNodeLike {
    return new BrowserStereoPannerNode(this.context.createStereoPanner());
  }

  connect(source: AudioNodeLike, destination: AudioNodeLike): void {
    unwrapAudioNode(source).connect(unwrapAudioNode(destination));
  }

  resume(): Promise<void> {
    return this.context.resume();
  }

  suspend(): Promise<void> {
    return this.context.suspend();
  }

  close(): Promise<void> {
    return this.context.close();
  }

  onStateChange(listener: () => void): () => void {
    this.context.addEventListener('statechange', listener);
    let removed = false;

    return () => {
      if (removed) {
        return;
      }

      removed = true;
      this.context.removeEventListener('statechange', listener);
    };
  }

  onError(listener: () => void): () => void {
    this.context.addEventListener('error', listener);
    let removed = false;

    return () => {
      if (removed) {
        return;
      }

      removed = true;
      this.context.removeEventListener('error', listener);
    };
  }
}

export function isWebAudioSupported(): boolean {
  return (
    typeof window !== 'undefined' && typeof window.AudioContext === 'function'
  );
}

export function createBrowserAudioContext(): AudioContextLike {
  return new BrowserAudioContext(new AudioContext());
}
