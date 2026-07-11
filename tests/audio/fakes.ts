import type {
  AudioContextLike,
  AudioContextLikeState,
  AudioNodeLike,
  AudioParamLike,
  FilterNodeLike,
  GainNodeLike,
  OscillatorNodeLike,
  StereoPannerNodeLike,
} from '../../src/audio/audio-context';

export type AudioParamAutomationCall =
  | {
      readonly method: 'holdAtTime';
      readonly time: number;
    }
  | {
      readonly method: 'setValueAtTime' | 'linearRampToValueAtTime';
      readonly value: number;
      readonly time: number;
    };

export class FakeAudioParam implements AudioParamLike {
  readonly automationCalls: AudioParamAutomationCall[] = [];

  constructor(public value = 0) {}

  holdAtTime(time: number): void {
    this.automationCalls.push({ method: 'holdAtTime', time });
  }

  setValueAtTime(value: number, time: number): void {
    this.value = value;
    this.automationCalls.push({ method: 'setValueAtTime', value, time });
  }

  linearRampToValueAtTime(value: number, time: number): void {
    this.value = value;
    this.automationCalls.push({
      method: 'linearRampToValueAtTime',
      value,
      time,
    });
  }
}

export type FakeAudioNodeKind =
  'destination' | 'gain' | 'oscillator' | 'filter' | 'panner';

export class FakeAudioNode implements AudioNodeLike {
  readonly disconnectCalls: number[] = [];

  constructor(readonly kind: FakeAudioNodeKind) {}

  disconnect(): void {
    this.disconnectCalls.push(this.disconnectCalls.length + 1);
  }
}

export class FakeGainNode extends FakeAudioNode implements GainNodeLike {
  readonly gain = new FakeAudioParam(1);

  constructor() {
    super('gain');
  }
}

export class FakeOscillatorNode
  extends FakeAudioNode
  implements OscillatorNodeLike
{
  type: OscillatorType = 'sine';
  readonly frequency = new FakeAudioParam(440);
  readonly startCalls: Array<number | undefined> = [];
  readonly stopCalls: Array<number | undefined> = [];

  constructor() {
    super('oscillator');
  }

  start(time?: number): void {
    this.startCalls.push(time);
  }

  stop(time?: number): void {
    this.stopCalls.push(time);
  }
}

export class FakeFilterNode extends FakeAudioNode implements FilterNodeLike {
  type: BiquadFilterType = 'lowpass';
  readonly frequency = new FakeAudioParam(350);

  constructor() {
    super('filter');
  }
}

export class FakeStereoPannerNode
  extends FakeAudioNode
  implements StereoPannerNodeLike
{
  readonly pan = new FakeAudioParam(0);

  constructor() {
    super('panner');
  }
}

export interface FakeConnection {
  readonly source: FakeAudioNode;
  readonly destination: FakeAudioNode;
}

export type FakeContextLifecycleOperation = 'resume' | 'suspend' | 'close';

export interface FakeContextLifecycleCall {
  readonly operation: FakeContextLifecycleOperation;
  readonly time: number;
}

export class FakeAudioContext implements AudioContextLike {
  readonly destination = new FakeAudioNode('destination');
  readonly gains: FakeGainNode[] = [];
  readonly oscillators: FakeOscillatorNode[] = [];
  readonly filters: FakeFilterNode[] = [];
  readonly panners: FakeStereoPannerNode[] = [];
  readonly createdNodes: FakeAudioNode[] = [];
  readonly connections: FakeConnection[] = [];
  readonly lifecycleCalls: FakeContextLifecycleCall[] = [];
  readonly stateListenerRemovals: Array<() => void> = [];
  readonly errorListenerRemovals: Array<() => void> = [];

  connectFailureCall: number | undefined;

  private readonly stateListeners = new Set<() => void>();
  private readonly errorListeners = new Set<() => void>();

  constructor(
    public currentTime = 0,
    public state: AudioContextLikeState = 'suspended',
  ) {}

  createGain(): FakeGainNode {
    const node = new FakeGainNode();
    this.gains.push(node);
    this.createdNodes.push(node);
    return node;
  }

  createOscillator(): FakeOscillatorNode {
    const node = new FakeOscillatorNode();
    this.oscillators.push(node);
    this.createdNodes.push(node);
    return node;
  }

  createBiquadFilter(): FakeFilterNode {
    const node = new FakeFilterNode();
    this.filters.push(node);
    this.createdNodes.push(node);
    return node;
  }

  createStereoPanner(): FakeStereoPannerNode {
    const node = new FakeStereoPannerNode();
    this.panners.push(node);
    this.createdNodes.push(node);
    return node;
  }

  connect(source: AudioNodeLike, destination: AudioNodeLike): void {
    const connection = {
      source: source as FakeAudioNode,
      destination: destination as FakeAudioNode,
    };
    this.connections.push(connection);

    if (this.connections.length === this.connectFailureCall) {
      throw new Error(
        `Injected connection failure at call ${this.connections.length}.`,
      );
    }
  }

  resume(): Promise<void> {
    this.recordLifecycle('resume');
    this.state = 'running';
    return Promise.resolve();
  }

  suspend(): Promise<void> {
    this.recordLifecycle('suspend');
    this.state = 'suspended';
    return Promise.resolve();
  }

  close(): Promise<void> {
    this.recordLifecycle('close');
    this.state = 'closed';
    return Promise.resolve();
  }

  onStateChange(listener: () => void): () => void {
    this.stateListeners.add(listener);
    let removed = false;

    return () => {
      if (removed) {
        return;
      }

      removed = true;
      this.stateListeners.delete(listener);
      this.stateListenerRemovals.push(listener);
    };
  }

  onError(listener: () => void): () => void {
    this.errorListeners.add(listener);
    let removed = false;

    return () => {
      if (removed) {
        return;
      }

      removed = true;
      this.errorListeners.delete(listener);
      this.errorListenerRemovals.push(listener);
    };
  }

  emitStateChange(state: AudioContextLikeState): void {
    this.state = state;

    for (const listener of this.stateListeners) {
      listener();
    }
  }

  emitError(): void {
    for (const listener of this.errorListeners) {
      listener();
    }
  }

  private recordLifecycle(operation: FakeContextLifecycleOperation): void {
    this.lifecycleCalls.push({ operation, time: this.currentTime });
  }
}
