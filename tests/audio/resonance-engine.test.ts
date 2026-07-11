import { afterEach, describe, expect, it, vi } from 'vitest';

import { createResonanceEngine } from '../../src/audio/resonance-engine';
import { createResonanceScore } from '../../src/core/resonance';
import { FakeAudioContext } from './fakes';

const SCORE = createResonanceScore('engine contract', {
  curiosity: 0.2,
  care: 0.4,
  coherence: 0.6,
  doubt: 0.8,
  play: 1,
});

class DeferredResumeAudioContext extends FakeAudioContext {
  private readonly resumePromise: Promise<void>;
  private resolvePendingResume!: () => void;
  private rejectPendingResume!: (error: unknown) => void;

  constructor() {
    super(0, 'suspended');
    this.resumePromise = new Promise<void>((resolve, reject) => {
      this.resolvePendingResume = resolve;
      this.rejectPendingResume = reject;
    });
  }

  override resume(): Promise<void> {
    void super.resume();
    this.state = 'suspended';

    return this.resumePromise.then(() => {
      this.state = 'running';
    });
  }

  resolveResume(): void {
    this.resolvePendingResume();
  }

  rejectResume(error: unknown): void {
    this.rejectPendingResume(error);
  }
}

class PartialScheduleFailureContext extends FakeAudioContext {
  readonly scheduleError = new Error('Partial schedule failed.');

  override createBiquadFilter() {
    if (this.filters.length === 1) {
      throw this.scheduleError;
    }

    return super.createBiquadFilter();
  }
}

class EmittingLifecycleAudioContext extends FakeAudioContext {
  override suspend(): Promise<void> {
    const suspension = super.suspend();
    this.emitStateChange('suspended');
    return suspension;
  }

  override close(): Promise<void> {
    const closure = super.close();
    this.emitStateChange('closed');
    return closure;
  }
}

class DeferredSuspendAudioContext extends FakeAudioContext {
  private readonly suspendPromise: Promise<void>;
  private resolvePendingSuspend!: () => void;

  constructor() {
    super(0, 'running');
    this.suspendPromise = new Promise<void>((resolve) => {
      this.resolvePendingSuspend = resolve;
    });
  }

  override suspend(): Promise<void> {
    void super.suspend();
    return this.suspendPromise;
  }

  resolveSuspend(): void {
    this.resolvePendingSuspend();
  }
}

interface DeferredEffect {
  readonly promise: Promise<void>;
  readonly resolve: () => void;
  readonly reject: (error: unknown) => void;
}

function createDeferredEffect(): DeferredEffect {
  let resolveEffect!: () => void;
  let rejectEffect!: (error: unknown) => void;
  const promise = new Promise<void>((resolve, reject) => {
    resolveEffect = resolve;
    rejectEffect = reject;
  });

  return { promise, resolve: resolveEffect, reject: rejectEffect };
}

class DeferredEffectAudioContext extends FakeAudioContext {
  private readonly suspensions: DeferredEffect[] = [];
  private readonly closures: DeferredEffect[] = [];

  override suspend(): Promise<void> {
    this.lifecycleCalls.push({ operation: 'suspend', time: this.currentTime });
    const suspension = createDeferredEffect();
    this.suspensions.push(suspension);

    return suspension.promise.then(() => {
      this.emitStateChange('suspended');
    });
  }

  override close(): Promise<void> {
    this.lifecycleCalls.push({ operation: 'close', time: this.currentTime });
    const closure = createDeferredEffect();
    this.closures.push(closure);

    return closure.promise.then(() => {
      this.emitStateChange('closed');
    });
  }

  resolveSuspend(index = 0): void {
    this.suspensions[index]!.resolve();
  }

  rejectSuspend(error: unknown, index = 0): void {
    this.suspensions[index]!.reject(error);
  }

  resolveClose(index = 0): void {
    this.closures[index]!.resolve();
  }

  rejectClose(error: unknown, index = 0): void {
    this.closures[index]!.reject(error);
  }
}

class DeferredResumeAndEffectsAudioContext extends DeferredEffectAudioContext {
  private readonly pendingResume = createDeferredEffect();

  constructor() {
    super(0, 'suspended');
  }

  override resume(): Promise<void> {
    this.lifecycleCalls.push({ operation: 'resume', time: this.currentTime });

    return this.pendingResume.promise.then(() => {
      this.emitStateChange('running');
    });
  }

  resolveResume(): void {
    this.pendingResume.resolve();
  }

  rejectResume(error: unknown): void {
    this.pendingResume.reject(error);
  }
}

class RejectingSuspendAudioContext extends FakeAudioContext {
  readonly suspendError = new Error('Suspend failed.');

  override suspend(): Promise<void> {
    void super.suspend();
    return Promise.reject(this.suspendError);
  }
}

class FirstDeferredSuspendAudioContext extends FakeAudioContext {
  readonly suspendError = new Error('Deferred suspend failed.');
  private readonly firstSuspend: Promise<void>;
  private resolveFirstSuspend!: () => void;
  private rejectFirstSuspend!: (error: unknown) => void;
  private suspendCount = 0;

  constructor() {
    super(0, 'running');
    this.firstSuspend = new Promise<void>((resolve, reject) => {
      this.resolveFirstSuspend = resolve;
      this.rejectFirstSuspend = reject;
    });
  }

  override suspend(): Promise<void> {
    const suspension = super.suspend();
    this.suspendCount += 1;

    return this.suspendCount === 1 ? this.firstSuspend : suspension;
  }

  settleFirstSuspend(outcome: 'resolve' | 'reject'): void {
    if (outcome === 'resolve') {
      this.resolveFirstSuspend();
      return;
    }

    this.rejectFirstSuspend(this.suspendError);
  }
}

class QueuedSuspendEventAudioContext extends FakeAudioContext {
  private deferredResume:
    | { readonly promise: Promise<void>; readonly resolve: () => void }
    | undefined;

  deferNextResume(): void {
    let resolveResume!: () => void;
    const promise = new Promise<void>((resolve) => {
      resolveResume = resolve;
    });
    this.deferredResume = { promise, resolve: resolveResume };
  }

  override resume(): Promise<void> {
    const deferredResume = this.deferredResume;

    if (deferredResume === undefined) {
      return super.resume();
    }

    void super.resume();
    this.state = 'suspended';

    return deferredResume.promise.then(() => {
      this.deferredResume = undefined;
      this.state = 'running';
    });
  }

  resolveResume(): void {
    this.deferredResume?.resolve();
  }
}

class ListenerRegistrationFailureContext extends FakeAudioContext {
  readonly registrationError = new Error('State listener registration failed.');

  override onStateChange(): () => void {
    throw this.registrationError;
  }
}

class ErrorListenerRegistrationFailureContext extends FakeAudioContext {
  readonly registrationError = new Error('Error listener registration failed.');

  override onError(): () => void {
    throw this.registrationError;
  }
}

afterEach(() => {
  vi.useRealTimers();
});

async function beginPendingNativeSuspend() {
  const context = new FirstDeferredSuspendAudioContext();
  const transitions = vi.fn();
  const engine = createResonanceEngine({
    contextFactory: () => context,
    onTransition: transitions,
  });
  await engine.play(SCORE);
  const stopping = engine.stop('user');

  vi.advanceTimersByTime(120);
  await Promise.resolve();

  expect(context.lifecycleCalls.map(({ operation }) => operation)).toEqual([
    'suspend',
  ]);

  return { context, engine, stopping, transitions };
}

describe('createResonanceEngine', () => {
  it('lazily constructs, synchronously resumes, and schedules five voices', async () => {
    const context = new FakeAudioContext(0, 'suspended');
    const contextFactory = vi.fn(() => context);
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory,
      onTransition: transitions,
    });

    expect(contextFactory).not.toHaveBeenCalled();
    expect(transitions).toHaveBeenCalledWith({
      state: 'idle',
      reason: 'initial',
    });

    const playing = engine.play(SCORE);

    expect(contextFactory).toHaveBeenCalledOnce();
    expect(context.lifecycleCalls).toEqual([{ operation: 'resume', time: 0 }]);
    expect(engine.state).toBe('starting');

    await playing;

    expect(context.oscillators).toHaveLength(5);
    expect(engine.state).toBe('playing');
    expect(transitions.mock.calls.map(([transition]) => transition)).toEqual([
      { state: 'idle', reason: 'initial' },
      { state: 'starting' },
      { state: 'playing' },
    ]);
  });

  it('keeps play inert while an audio lifecycle is already active', async () => {
    vi.useFakeTimers();
    const context = new FakeAudioContext(0, 'running');
    const contextFactory = vi.fn(() => context);
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory,
      onTransition: transitions,
    });
    await engine.play(SCORE);
    const transitionCount = transitions.mock.calls.length;

    const repeatedPlay = engine.play(SCORE);

    expect(engine.state).toBe('playing');
    expect(contextFactory).toHaveBeenCalledOnce();
    expect(context.createdNodes).toHaveLength(21);
    expect(transitions).toHaveBeenCalledTimes(transitionCount);

    await repeatedPlay;
    await vi.advanceTimersByTimeAsync(7_000);

    expect(context.createdNodes).toHaveLength(21);
    expect(engine.state).toBe('idle');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'idle',
      reason: 'completed',
    });
  });

  it('disconnects, suspends, and completes once after seven seconds', async () => {
    vi.useFakeTimers();
    const context = new FakeAudioContext(0, 'running');
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory: () => context,
      onTransition: transitions,
    });

    await engine.play(SCORE);
    await vi.advanceTimersByTimeAsync(6_999);

    expect(engine.state).toBe('playing');
    expect(context.lifecycleCalls).toEqual([]);

    await vi.advanceTimersByTimeAsync(1);

    expect(engine.state).toBe('idle');
    expect(context.lifecycleCalls).toEqual([{ operation: 'suspend', time: 0 }]);
    expect(
      context.createdNodes.every(
        ({ disconnectCalls }) => disconnectCalls.length === 1,
      ),
    ).toBe(true);
    expect(
      transitions.mock.calls.filter(
        ([transition]) =>
          transition.state === 'idle' && transition.reason === 'completed',
      ),
    ).toHaveLength(1);

    await vi.runAllTimersAsync();

    expect(
      transitions.mock.calls.filter(
        ([transition]) =>
          transition.state === 'idle' && transition.reason === 'completed',
      ),
    ).toHaveLength(1);
  });

  it('uses the fixed seven-second completion contract for malformed scores', async () => {
    vi.useFakeTimers();
    const context = new FakeAudioContext(0, 'running');
    const engine = createResonanceEngine({
      contextFactory: () => context,
      onTransition: vi.fn(),
    });
    const malformedScore = { ...SCORE, durationSeconds: 0.001 };

    await engine.play(malformedScore);
    await vi.advanceTimersByTimeAsync(1);

    expect(engine.state).toBe('playing');

    await vi.advanceTimersByTimeAsync(6_999);

    expect(engine.state).toBe('idle');
  });

  it('fades for 120ms before disconnecting and suspending on user stop', async () => {
    vi.useFakeTimers();
    const context = new FakeAudioContext(0, 'running');
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory: () => context,
      onTransition: transitions,
    });
    await engine.play(SCORE);
    context.currentTime = 2;

    const stopping = engine.stop('user');

    expect(engine.state).toBe('stopping');
    expect(context.gains[0]!.gain.automationCalls.slice(-2)).toEqual([
      { method: 'holdAtTime', time: 2 },
      { method: 'linearRampToValueAtTime', value: 0, time: 2.12 },
    ]);
    expect(
      context.oscillators.every(({ stopCalls }) => stopCalls.at(-1) === 2.12),
    ).toBe(true);
    expect(
      context.createdNodes.every(
        ({ disconnectCalls }) => disconnectCalls.length === 0,
      ),
    ).toBe(true);
    expect(context.lifecycleCalls).toEqual([]);

    await vi.advanceTimersByTimeAsync(119);
    expect(engine.state).toBe('stopping');

    await vi.advanceTimersByTimeAsync(1);
    await stopping;

    expect(
      context.createdNodes.every(
        ({ disconnectCalls }) => disconnectCalls.length === 1,
      ),
    ).toBe(true);
    expect(context.lifecycleCalls).toEqual([{ operation: 'suspend', time: 2 }]);
    expect(engine.state).toBe('idle');
    expect(transitions.mock.calls.map(([transition]) => transition)).toEqual([
      { state: 'idle', reason: 'initial' },
      { state: 'starting' },
      { state: 'playing' },
      { state: 'stopping', reason: 'user' },
      { state: 'idle', reason: 'user' },
    ]);
  });

  it('promotes an in-flight user stop without orphaning its cleanup', async () => {
    vi.useFakeTimers();
    const context = new FakeAudioContext(0, 'running');
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory: () => context,
      onTransition: transitions,
    });
    await engine.play(SCORE);

    const userStop = engine.stop('user');
    const fieldStop = engine.stop('field-change');

    await vi.advanceTimersByTimeAsync(120);
    await Promise.all([userStop, fieldStop]);

    expect(
      context.createdNodes.every(
        ({ disconnectCalls }) => disconnectCalls.length === 1,
      ),
    ).toBe(true);
    expect(context.lifecycleCalls.map(({ operation }) => operation)).toEqual([
      'suspend',
    ]);
    expect(engine.state).toBe('idle');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'idle',
      reason: 'field-change',
    });
  });

  it('lets hidden cancellation immediately claim an in-flight stop', async () => {
    vi.useFakeTimers();
    const context = new FakeAudioContext(0, 'running');
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory: () => context,
      onTransition: transitions,
    });
    await engine.play(SCORE);

    const userStop = engine.stop('user');
    await engine.setDocumentHidden(true);

    expect(
      context.createdNodes.every(
        ({ disconnectCalls }) => disconnectCalls.length === 1,
      ),
    ).toBe(true);
    expect(context.lifecycleCalls.map(({ operation }) => operation)).toEqual([
      'suspend',
    ]);
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'idle',
      reason: 'hidden',
    });
    const transitionCount = transitions.mock.calls.length;

    await vi.advanceTimersByTimeAsync(120);
    await userStop;

    expect(
      context.createdNodes.every(
        ({ disconnectCalls }) => disconnectCalls.length === 1,
      ),
    ).toBe(true);
    expect(context.lifecycleCalls.map(({ operation }) => operation)).toEqual([
      'suspend',
    ]);
    expect(transitions).toHaveBeenCalledTimes(transitionCount);
  });

  it('lets disposal immediately claim an in-flight stop', async () => {
    vi.useFakeTimers();
    const context = new FakeAudioContext(0, 'running');
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory: () => context,
      onTransition: transitions,
    });
    await engine.play(SCORE);

    const userStop = engine.stop('user');
    await engine.dispose();

    expect(
      context.createdNodes.every(
        ({ disconnectCalls }) => disconnectCalls.length === 1,
      ),
    ).toBe(true);
    expect(context.lifecycleCalls.map(({ operation }) => operation)).toEqual([
      'close',
    ]);
    expect(context.stateListenerRemovals).toHaveLength(1);
    expect(engine.state).toBe('disposed');
    const transitionCount = transitions.mock.calls.length;

    await vi.advanceTimersByTimeAsync(120);
    await userStop;

    expect(
      context.createdNodes.every(
        ({ disconnectCalls }) => disconnectCalls.length === 1,
      ),
    ).toBe(true);
    expect(context.lifecycleCalls.map(({ operation }) => operation)).toEqual([
      'close',
    ]);
    expect(transitions).toHaveBeenCalledTimes(transitionCount);
  });

  it('lets external interruption immediately claim an in-flight stop', async () => {
    vi.useFakeTimers();
    const context = new FakeAudioContext(0, 'running');
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory: () => context,
      onTransition: transitions,
    });
    await engine.play(SCORE);

    const userStop = engine.stop('user');
    context.emitStateChange('interrupted');

    expect(
      context.createdNodes.every(
        ({ disconnectCalls }) => disconnectCalls.length === 1,
      ),
    ).toBe(true);
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'idle',
      reason: 'interrupted',
    });
    const transitionCount = transitions.mock.calls.length;

    await vi.advanceTimersByTimeAsync(120);
    await userStop;

    expect(
      context.createdNodes.every(
        ({ disconnectCalls }) => disconnectCalls.length === 1,
      ),
    ).toBe(true);
    expect(transitions).toHaveBeenCalledTimes(transitionCount);
  });

  it('keeps hidden cleanup owned until a pending native suspend settles', async () => {
    vi.useFakeTimers();

    for (const outcome of ['resolve', 'reject'] as const) {
      const { context, engine, stopping, transitions } =
        await beginPendingNativeSuspend();
      let stopSettled = false;
      void stopping.then(() => {
        stopSettled = true;
      });

      const hiding = engine.setDocumentHidden(true);
      await Promise.resolve();
      await Promise.resolve();

      expect(stopSettled).toBe(false);
      expect(engine.state).toBe('stopping');
      expect(
        context.createdNodes.every(
          ({ disconnectCalls }) => disconnectCalls.length === 1,
        ),
      ).toBe(true);
      const transitionCount = transitions.mock.calls.length;

      context.settleFirstSuspend(outcome);
      await Promise.all([stopping, hiding]);
      await Promise.resolve();
      await Promise.resolve();

      expect(engine.state).toBe(outcome === 'resolve' ? 'idle' : 'failed');
      expect(transitions).toHaveBeenCalledTimes(transitionCount + 1);
      expect(transitions).toHaveBeenLastCalledWith(
        outcome === 'resolve'
          ? { state: 'idle', reason: 'hidden' }
          : {
              state: 'failed',
              phase: 'cleanup',
              error: context.suspendError,
            },
      );
    }
  });

  it('settles a pending native suspend when disposal claims cleanup', async () => {
    vi.useFakeTimers();

    for (const outcome of ['resolve', 'reject'] as const) {
      const { context, engine, stopping, transitions } =
        await beginPendingNativeSuspend();
      let stopSettled = false;
      void stopping.then(() => {
        stopSettled = true;
      });

      await engine.dispose();
      await Promise.resolve();
      await Promise.resolve();

      expect(stopSettled).toBe(true);
      expect(engine.state).toBe('disposed');
      expect(context.lifecycleCalls.map(({ operation }) => operation)).toEqual([
        'suspend',
        'close',
      ]);
      expect(
        context.createdNodes.every(
          ({ disconnectCalls }) => disconnectCalls.length === 1,
        ),
      ).toBe(true);
      const transitionCount = transitions.mock.calls.length;

      context.settleFirstSuspend(outcome);
      await Promise.resolve();
      await Promise.resolve();

      expect(engine.state).toBe('disposed');
      expect(transitions).toHaveBeenCalledTimes(transitionCount);
    }
  });

  it('settles a pending native suspend when interruption claims cleanup', async () => {
    vi.useFakeTimers();

    for (const outcome of ['resolve', 'reject'] as const) {
      const { context, engine, stopping, transitions } =
        await beginPendingNativeSuspend();
      let stopSettled = false;
      void stopping.then(() => {
        stopSettled = true;
      });

      context.emitStateChange('interrupted');
      await Promise.resolve();
      await Promise.resolve();

      expect(stopSettled).toBe(true);
      expect(engine.state).toBe('idle');
      expect(transitions).toHaveBeenLastCalledWith({
        state: 'idle',
        reason: 'interrupted',
      });
      expect(
        context.createdNodes.every(
          ({ disconnectCalls }) => disconnectCalls.length === 1,
        ),
      ).toBe(true);
      const transitionCount = transitions.mock.calls.length;

      context.settleFirstSuspend(outcome);
      await Promise.resolve();
      await Promise.resolve();

      expect(engine.state).toBe('idle');
      expect(transitions).toHaveBeenCalledTimes(transitionCount);
    }
  });

  it('abandons a pending resume immediately for every non-disposal cancellation', async () => {
    const cases = [
      { cancellation: 'user', lateResume: 'resolve' },
      { cancellation: 'field-change', lateResume: 'reject' },
      { cancellation: 'hidden', lateResume: 'resolve' },
      { cancellation: 'pagehide-persisted', lateResume: 'reject' },
    ] as const;

    for (const { cancellation, lateResume } of cases) {
      const abandonedContext = new DeferredResumeAndEffectsAudioContext();
      const freshContext = new FakeAudioContext(0, 'running');
      const contexts = [abandonedContext, freshContext];
      const transitions = vi.fn();
      const engine = createResonanceEngine({
        contextFactory: () => contexts.shift()!,
        onTransition: transitions,
      });
      const playing = engine.play(SCORE);

      expect(engine.state).toBe('starting');

      let canceling: Promise<void>;
      switch (cancellation) {
        case 'user':
        case 'field-change':
          canceling = engine.stop(cancellation);
          break;
        case 'hidden':
          canceling = engine.setDocumentHidden(true);
          break;
        case 'pagehide-persisted':
          canceling = engine.pageHide(true);
          break;
      }

      const cancellationOutcome = await Promise.race([
        Promise.all([canceling, playing]).then(() => 'settled' as const),
        new Promise<'pending'>((resolve) => {
          globalThis.setTimeout(() => resolve('pending'), 0);
        }),
      ]);

      expect(cancellationOutcome).toBe('settled');
      expect(engine.state).toBe('idle');
      expect(transitions).toHaveBeenLastCalledWith({
        state: 'idle',
        reason: cancellation,
      });
      expect(
        abandonedContext.lifecycleCalls.map(({ operation }) => operation),
      ).toEqual(['resume', 'close']);
      expect(abandonedContext.stateListenerRemovals).toHaveLength(1);
      expect(abandonedContext.errorListenerRemovals).toHaveLength(1);
      expect(abandonedContext.oscillators).toHaveLength(0);

      await engine.play(SCORE);

      expect(engine.state).toBe('playing');
      expect(freshContext.oscillators).toHaveLength(5);
      const transitionCount = transitions.mock.calls.length;

      if (lateResume === 'resolve') {
        abandonedContext.resolveResume();
      } else {
        abandonedContext.rejectResume(new Error('Late resume rejection.'));
      }
      abandonedContext.resolveClose();
      await playing;
      await Promise.resolve();
      await Promise.resolve();

      expect(engine.state).toBe('playing');
      expect(transitions).toHaveBeenCalledTimes(transitionCount);

      await engine.dispose();
    }
  });

  it('keeps synchronous disposal terminal when it claims a pending-start stop', async () => {
    const context = new DeferredResumeAudioContext();
    const transitions = vi.fn();
    let disposal: Promise<void> | undefined;
    const engineHolder: {
      current?: ReturnType<typeof createResonanceEngine>;
    } = {};
    const engine = createResonanceEngine({
      contextFactory: () => context,
      onTransition: (transition) => {
        transitions(transition);
        if (transition.state === 'stopping') {
          disposal = engineHolder.current!.dispose();
        }
      },
    });
    engineHolder.current = engine;
    const playing = engine.play(SCORE);

    const stopping = engine.stop('user');

    expect(disposal).toBeDefined();
    context.resolveResume();
    await Promise.all([playing, stopping, disposal!]);

    expect(engine.state).toBe('disposed');
    expect(transitions).toHaveBeenLastCalledWith({ state: 'disposed' });
    expect(context.lifecycleCalls.map(({ operation }) => operation)).toEqual([
      'resume',
      'close',
    ]);
    expect(context.stateListenerRemovals).toHaveLength(1);
    expect(context.errorListenerRemovals).toHaveLength(1);
    expect(context.oscillators).toHaveLength(0);
  });

  it('emits field-change idle without constructing audio from idle', async () => {
    const contextFactory = vi.fn(() => new FakeAudioContext());
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory,
      onTransition: transitions,
    });

    await engine.stop('field-change');

    expect(contextFactory).not.toHaveBeenCalled();
    expect(engine.state).toBe('idle');
    expect(transitions.mock.calls.map(([transition]) => transition)).toEqual([
      { state: 'idle', reason: 'initial' },
      { state: 'idle', reason: 'field-change' },
    ]);
  });

  it('stops playing immediately when hidden and never resumes when visible', async () => {
    const context = new FakeAudioContext(0, 'running');
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory: () => context,
      onTransition: transitions,
    });
    await engine.play(SCORE);
    context.currentTime = 2;

    await engine.setDocumentHidden(true);

    expect(
      context.oscillators.every(({ stopCalls }) => stopCalls.at(-1) === 2),
    ).toBe(true);
    expect(
      context.createdNodes.every(
        ({ disconnectCalls }) => disconnectCalls.length === 1,
      ),
    ).toBe(true);
    expect(context.lifecycleCalls.map(({ operation }) => operation)).toEqual([
      'suspend',
    ]);
    expect(engine.state).toBe('idle');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'idle',
      reason: 'hidden',
    });

    const transitionCount = transitions.mock.calls.length;
    await engine.setDocumentHidden(false);

    expect(transitions).toHaveBeenCalledTimes(transitionCount);
    expect(context.lifecycleCalls.map(({ operation }) => operation)).toEqual([
      'suspend',
    ]);
  });

  it('keeps an abandoned hidden start silent after its resume resolves', async () => {
    const context = new DeferredResumeAudioContext();
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory: () => context,
      onTransition: transitions,
    });
    const playing = engine.play(SCORE);

    const hiding = engine.setDocumentHidden(true);
    await hiding;

    expect(context.oscillators).toHaveLength(0);
    expect(context.state).toBe('closed');
    expect(transitions.mock.calls.map(([transition]) => transition)).toEqual([
      { state: 'idle', reason: 'initial' },
      { state: 'starting' },
      { state: 'idle', reason: 'hidden' },
    ]);

    const transitionCount = transitions.mock.calls.length;
    context.resolveResume();
    await playing;
    await engine.setDocumentHidden(false);

    expect(context.oscillators).toHaveLength(0);
    expect(transitions).toHaveBeenCalledTimes(transitionCount);
  });

  it('distinguishes delayed self-suspension from later external suspension', async () => {
    const context = new QueuedSuspendEventAudioContext(0, 'running');
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory: () => context,
      onTransition: transitions,
    });
    await engine.play(SCORE);
    await engine.setDocumentHidden(true);
    await engine.setDocumentHidden(false);
    context.deferNextResume();

    const replay = engine.play(SCORE);
    context.emitStateChange('suspended');

    expect(engine.state).toBe('starting');
    expect(
      transitions.mock.calls.some(
        ([transition]) =>
          transition.state === 'idle' && transition.reason === 'interrupted',
      ),
    ).toBe(false);

    context.resolveResume();
    await replay;
    expect(engine.state).toBe('playing');

    await engine.setDocumentHidden(true);
    await engine.setDocumentHidden(false);
    await engine.play(SCORE);
    context.emitStateChange('running');
    context.emitStateChange('suspended');

    expect(engine.state).toBe('idle');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'idle',
      reason: 'interrupted',
    });
  });

  it('retains and explicitly reuses a context after persisted pagehide', async () => {
    const context = new FakeAudioContext(0, 'suspended');
    const contextFactory = vi.fn(() => context);
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory,
      onTransition: transitions,
    });
    await engine.play(SCORE);

    await engine.pageHide(true);

    expect(engine.state).toBe('idle');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'idle',
      reason: 'pagehide-persisted',
    });
    expect(context.lifecycleCalls.map(({ operation }) => operation)).toEqual([
      'resume',
      'suspend',
    ]);

    await engine.play(SCORE);

    expect(contextFactory).toHaveBeenCalledOnce();
    expect(context.lifecycleCalls.map(({ operation }) => operation)).toEqual([
      'resume',
      'suspend',
      'resume',
    ]);
    expect(context.oscillators).toHaveLength(10);
    expect(engine.state).toBe('playing');
  });

  it('closes on non-persisted pagehide and disposes idempotently', async () => {
    const context = new FakeAudioContext(0, 'running');
    const contextFactory = vi.fn(() => context);
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory,
      onTransition: transitions,
    });
    await engine.play(SCORE);

    await engine.pageHide(false);
    await engine.dispose();
    await engine.dispose();
    await engine.play(SCORE);
    await engine.stop('field-change');

    expect(context.lifecycleCalls.map(({ operation }) => operation)).toEqual([
      'close',
    ]);
    expect(
      context.createdNodes.every(
        ({ disconnectCalls }) => disconnectCalls.length === 1,
      ),
    ).toBe(true);
    expect(context.stateListenerRemovals).toHaveLength(1);
    expect(contextFactory).toHaveBeenCalledOnce();
    expect(engine.state).toBe('disposed');
    expect(
      transitions.mock.calls.filter(
        ([transition]) => transition.state === 'disposed',
      ),
    ).toHaveLength(1);
  });

  it('contains constructor failures and allows field-change recovery', async () => {
    const error = new Error('Audio construction failed.');
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory: () => {
        throw error;
      },
      onTransition: transitions,
    });

    await expect(engine.play(SCORE)).resolves.toBeUndefined();

    expect(engine.state).toBe('failed');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'failed',
      phase: 'construct',
      error,
    });

    await engine.stop('field-change');

    expect(engine.state).toBe('idle');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'idle',
      reason: 'field-change',
    });
  });

  it('discards a context whose state listener cannot be registered', async () => {
    const failedContext = new ListenerRegistrationFailureContext(
      0,
      'suspended',
    );
    const freshContext = new FakeAudioContext(0, 'running');
    const contexts = [failedContext, freshContext];
    const contextFactory = vi.fn(() => contexts.shift()!);
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory,
      onTransition: transitions,
    });

    await expect(engine.play(SCORE)).resolves.toBeUndefined();

    expect(engine.state).toBe('failed');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'failed',
      phase: 'construct',
      error: failedContext.registrationError,
    });
    expect(
      failedContext.lifecycleCalls.map(({ operation }) => operation),
    ).toEqual(['close']);

    await engine.play(SCORE);

    expect(contextFactory).toHaveBeenCalledTimes(2);
    expect(freshContext.oscillators).toHaveLength(5);
    expect(engine.state).toBe('playing');
  });

  it('rolls back a state listener when error-listener registration fails', async () => {
    const failedContext = new ErrorListenerRegistrationFailureContext(
      0,
      'suspended',
    );
    const freshContext = new FakeAudioContext(0, 'running');
    const contexts = [failedContext, freshContext];
    const contextFactory = vi.fn(() => contexts.shift()!);
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory,
      onTransition: transitions,
    });

    await expect(engine.play(SCORE)).resolves.toBeUndefined();

    expect(engine.state).toBe('failed');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'failed',
      phase: 'construct',
      error: failedContext.registrationError,
    });
    expect(failedContext.stateListenerRemovals).toHaveLength(1);
    expect(failedContext.errorListenerRemovals).toHaveLength(0);
    expect(
      failedContext.lifecycleCalls.map(({ operation }) => operation),
    ).toEqual(['close']);

    await engine.play(SCORE);

    expect(contextFactory).toHaveBeenCalledTimes(2);
    expect(freshContext.oscillators).toHaveLength(5);
    expect(engine.state).toBe('playing');
  });

  it('contains resume rejection, discards that context, and retries fresh', async () => {
    const error = new Error('Resume was denied.');
    const rejectedContext = new DeferredResumeAudioContext();
    const retryContext = new FakeAudioContext(0, 'running');
    const contexts = [rejectedContext, retryContext];
    const contextFactory = vi.fn(() => contexts.shift()!);
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory,
      onTransition: transitions,
    });

    const rejectedPlay = engine.play(SCORE);
    rejectedContext.rejectResume(error);
    await expect(rejectedPlay).resolves.toBeUndefined();

    expect(engine.state).toBe('failed');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'failed',
      phase: 'resume',
      error,
    });
    expect(
      rejectedContext.lifecycleCalls.map(({ operation }) => operation),
    ).toEqual(['resume', 'close']);
    expect(rejectedContext.stateListenerRemovals).toHaveLength(1);

    await engine.play(SCORE);

    expect(contextFactory).toHaveBeenCalledTimes(2);
    expect(retryContext.oscillators).toHaveLength(5);
    expect(engine.state).toBe('playing');
  });

  it('contains partial scheduling failure after cleaning every created node', async () => {
    const context = new PartialScheduleFailureContext(3, 'running');
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory: () => context,
      onTransition: transitions,
    });

    await expect(engine.play(SCORE)).resolves.toBeUndefined();

    expect(context.createdNodes.length).toBeGreaterThan(0);
    expect(
      context.createdNodes.every(
        ({ disconnectCalls }) => disconnectCalls.length === 1,
      ),
    ).toBe(true);
    expect(
      context.oscillators.every(({ stopCalls }) => stopCalls.includes(3)),
    ).toBe(true);
    expect(context.lifecycleCalls.map(({ operation }) => operation)).toEqual([
      'close',
    ]);
    expect(engine.state).toBe('failed');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'failed',
      phase: 'schedule',
      error: context.scheduleError,
    });
  });

  it('deduplicates external suspension and interruption until explicit replay', async () => {
    const context = new FakeAudioContext(0, 'running');
    const contextFactory = vi.fn(() => context);
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory,
      onTransition: transitions,
    });
    await engine.play(SCORE);
    context.currentTime = 2;

    context.emitStateChange('suspended');
    context.emitStateChange('suspended');
    context.emitStateChange('interrupted');

    expect(engine.state).toBe('idle');
    expect(
      context.createdNodes.every(
        ({ disconnectCalls }) => disconnectCalls.length === 1,
      ),
    ).toBe(true);
    expect(
      transitions.mock.calls.filter(
        ([transition]) =>
          transition.state === 'idle' && transition.reason === 'interrupted',
      ),
    ).toHaveLength(1);

    await engine.play(SCORE);

    expect(contextFactory).toHaveBeenCalledOnce();
    expect(context.oscillators).toHaveLength(10);
    expect(engine.state).toBe('playing');
  });

  it('discards an externally closed context and recreates on replay', async () => {
    const closedContext = new FakeAudioContext(0, 'running');
    const freshContext = new FakeAudioContext(0, 'running');
    const contexts = [closedContext, freshContext];
    const contextFactory = vi.fn(() => contexts.shift()!);
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory,
      onTransition: transitions,
    });
    await engine.play(SCORE);

    closedContext.emitStateChange('closed');

    expect(engine.state).toBe('idle');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'idle',
      reason: 'interrupted',
    });
    expect(closedContext.stateListenerRemovals).toHaveLength(1);

    await engine.play(SCORE);

    expect(contextFactory).toHaveBeenCalledTimes(2);
    expect(freshContext.oscillators).toHaveLength(5);
    expect(engine.state).toBe('playing');

    const transitionCount = transitions.mock.calls.length;
    closedContext.emitStateChange('interrupted');
    expect(transitions).toHaveBeenCalledTimes(transitionCount);
  });

  it('reports an unexpected retained-context close after completion', async () => {
    vi.useFakeTimers();
    const closedContext = new FakeAudioContext(0, 'running');
    const freshContext = new FakeAudioContext(0, 'running');
    const contexts = [closedContext, freshContext];
    const contextFactory = vi.fn(() => contexts.shift()!);
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory,
      onTransition: transitions,
    });
    await engine.play(SCORE);
    await vi.advanceTimersByTimeAsync(7_000);

    closedContext.emitStateChange('closed');

    expect(engine.state).toBe('idle');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'idle',
      reason: 'interrupted',
    });
    expect(closedContext.stateListenerRemovals).toHaveLength(1);
    const transitionCount = transitions.mock.calls.length;
    closedContext.emitStateChange('closed');
    expect(transitions).toHaveBeenCalledTimes(transitionCount);

    await engine.play(SCORE);

    expect(contextFactory).toHaveBeenCalledTimes(2);
    expect(freshContext.oscillators).toHaveLength(5);
    expect(engine.state).toBe('playing');
  });

  it('does not mistake its own emitted suspension or close for interruption', async () => {
    vi.useFakeTimers();
    const context = new EmittingLifecycleAudioContext(0, 'running');
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory: () => context,
      onTransition: transitions,
    });
    await engine.play(SCORE);

    await vi.advanceTimersByTimeAsync(7_000);

    expect(engine.state).toBe('idle');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'idle',
      reason: 'completed',
    });
    expect(
      transitions.mock.calls.some(
        ([transition]) =>
          transition.state === 'idle' && transition.reason === 'interrupted',
      ),
    ).toBe(false);

    await engine.dispose();

    expect(engine.state).toBe('disposed');
    expect(transitions).toHaveBeenLastCalledWith({ state: 'disposed' });
  });

  it('reports field-change after fading active playback', async () => {
    vi.useFakeTimers();
    const context = new FakeAudioContext(0, 'running');
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory: () => context,
      onTransition: transitions,
    });
    await engine.play(SCORE);

    const stopping = engine.stop('field-change');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'stopping',
      reason: 'field-change',
    });

    await vi.advanceTimersByTimeAsync(120);
    await stopping;

    expect(engine.state).toBe('idle');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'idle',
      reason: 'field-change',
    });
  });

  it('reuses a suspended context with fresh nodes after natural completion', async () => {
    vi.useFakeTimers();
    const context = new FakeAudioContext(0, 'suspended');
    const contextFactory = vi.fn(() => context);
    const engine = createResonanceEngine({
      contextFactory,
      onTransition: vi.fn(),
    });
    await engine.play(SCORE);
    await vi.advanceTimersByTimeAsync(7_000);

    await engine.play(SCORE);

    expect(contextFactory).toHaveBeenCalledOnce();
    expect(context.lifecycleCalls.map(({ operation }) => operation)).toEqual([
      'resume',
      'suspend',
      'resume',
    ]);
    expect(context.oscillators).toHaveLength(10);
    expect(
      context.createdNodes
        .slice(0, 21)
        .every(({ disconnectCalls }) => disconnectCalls.length === 1),
    ).toBe(true);
    expect(
      context.createdNodes
        .slice(21)
        .every(({ disconnectCalls }) => disconnectCalls.length === 0),
    ).toBe(true);
  });

  it('settles completion suspension before accepting a newer generation', async () => {
    vi.useFakeTimers();
    const context = new DeferredSuspendAudioContext();
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory: () => context,
      onTransition: transitions,
    });
    await engine.play(SCORE);

    vi.advanceTimersByTime(7_000);
    await Promise.resolve();
    const fieldChange = engine.stop('field-change');
    await engine.play(SCORE);

    expect(context.oscillators).toHaveLength(5);

    context.resolveSuspend();
    await fieldChange;
    await engine.play(SCORE);

    expect(engine.state).toBe('playing');
    expect(context.oscillators).toHaveLength(10);
    expect(
      context.createdNodes
        .slice(21)
        .every(({ disconnectCalls }) => disconnectCalls.length === 0),
    ).toBe(true);
    expect(
      transitions.mock.calls.some(
        ([transition]) =>
          transition.state === 'idle' && transition.reason === 'completed',
      ),
    ).toBe(false);
  });

  it('lets user stop own a natural completion whose suspension is pending', async () => {
    vi.useFakeTimers();
    const context = new DeferredEffectAudioContext(0, 'running');
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory: () => context,
      onTransition: transitions,
    });
    await engine.play(SCORE);

    vi.advanceTimersByTime(7_000);
    await Promise.resolve();

    expect(context.lifecycleCalls.map(({ operation }) => operation)).toEqual([
      'suspend',
    ]);
    expect(context.state).toBe('running');

    const stopping = engine.stop('user');
    let stopSettled = false;
    void stopping.then(() => {
      stopSettled = true;
    });
    await Promise.resolve();

    expect(engine.state).toBe('stopping');
    expect(stopSettled).toBe(false);

    context.resolveSuspend();
    await stopping;

    expect(context.state).toBe('suspended');
    expect(engine.state).toBe('idle');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'idle',
      reason: 'user',
    });
  });

  it('blocks replay while field change joins natural-completion suspension', async () => {
    vi.useFakeTimers();
    const context = new DeferredEffectAudioContext(0, 'running');
    const contextFactory = vi.fn(() => context);
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory,
      onTransition: transitions,
    });
    await engine.play(SCORE);

    vi.advanceTimersByTime(7_000);
    await Promise.resolve();
    const fieldChange = engine.stop('field-change');
    const prematureReplay = engine.play(SCORE);
    await prematureReplay;

    expect(engine.state).toBe('stopping');
    expect(context.oscillators).toHaveLength(5);

    context.resolveSuspend();
    await fieldChange;

    expect(engine.state).toBe('idle');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'idle',
      reason: 'field-change',
    });

    await engine.play(SCORE);

    expect(contextFactory).toHaveBeenCalledOnce();
    expect(context.oscillators).toHaveLength(10);
    expect(context.state).toBe('running');
    expect(engine.state).toBe('playing');
  });

  it('blocks visible replay while hidden or persisted cancellation owns suspension', async () => {
    for (const cancellation of ['hidden', 'pagehide-persisted'] as const) {
      const context = new DeferredEffectAudioContext(0, 'running');
      const transitions = vi.fn();
      const engine = createResonanceEngine({
        contextFactory: () => context,
        onTransition: transitions,
      });
      await engine.play(SCORE);

      const cancelling =
        cancellation === 'hidden'
          ? engine.setDocumentHidden(true)
          : engine.pageHide(true);
      await Promise.resolve();

      if (cancellation === 'hidden') {
        await engine.setDocumentHidden(false);
      }

      const fieldChange = engine.stop('field-change');
      await engine.play(SCORE);

      expect(engine.state).not.toBe('idle');
      expect(context.oscillators).toHaveLength(5);

      context.resolveSuspend();
      await Promise.all([cancelling, fieldChange]);

      expect(engine.state).toBe('idle');
      expect(transitions).toHaveBeenLastCalledWith({
        state: 'idle',
        reason: cancellation,
      });
    }
  });

  it('does not await an abandoned resume or its pending close before retry', async () => {
    const abandonedContext = new DeferredResumeAndEffectsAudioContext();
    const freshContext = new FakeAudioContext(0, 'running');
    const contexts = [abandonedContext, freshContext];
    const contextFactory = vi.fn(() => contexts.shift()!);
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory,
      onTransition: transitions,
    });

    const playing = engine.play(SCORE);
    const stopping = engine.stop('user');

    expect(
      abandonedContext.lifecycleCalls.map(({ operation }) => operation),
    ).toEqual(['resume', 'close']);
    await stopping;
    await engine.play(SCORE);

    expect(contextFactory).toHaveBeenCalledTimes(2);
    expect(freshContext.oscillators).toHaveLength(5);
    expect(engine.state).toBe('playing');
    const transitionCount = transitions.mock.calls.length;

    abandonedContext.resolveResume();
    abandonedContext.resolveClose();
    await playing;
    await Promise.resolve();
    await Promise.resolve();

    expect(engine.state).toBe('playing');
    expect(transitions).toHaveBeenCalledTimes(transitionCount);
  });

  it('ignores stale state changes after pending-start cancellation detaches', async () => {
    for (const interruption of ['interrupted', 'suspended'] as const) {
      const staleContext = new DeferredResumeAndEffectsAudioContext();
      const freshContext = new FakeAudioContext(0, 'running');
      const contexts = [staleContext, freshContext];
      const contextFactory = vi.fn(() => contexts.shift()!);
      const transitions = vi.fn();
      const engine = createResonanceEngine({
        contextFactory,
        onTransition: transitions,
      });
      const pendingPlay = engine.play(SCORE);
      const cancelling =
        interruption === 'interrupted'
          ? engine.stop('user')
          : engine.setDocumentHidden(true);

      staleContext.emitStateChange(interruption);
      await cancelling;

      expect(engine.state).toBe('idle');
      expect(transitions).toHaveBeenLastCalledWith({
        state: 'idle',
        reason: interruption === 'interrupted' ? 'user' : 'hidden',
      });
      expect(
        staleContext.lifecycleCalls.map(({ operation }) => operation),
      ).toEqual(['resume', 'close']);

      staleContext.resolveResume();
      await pendingPlay;
      await engine.play(SCORE);
      const transitionCount = transitions.mock.calls.length;

      expect(contextFactory).toHaveBeenCalledTimes(2);
      expect(freshContext.oscillators).toHaveLength(5);
      expect(engine.state).toBe('playing');

      staleContext.resolveClose();
      await Promise.resolve();
      await Promise.resolve();

      expect(engine.state).toBe('playing');
      expect(transitions).toHaveBeenCalledTimes(transitionCount);
    }
  });

  it('does not start a second suspend when hidden joins an in-flight stop', async () => {
    vi.useFakeTimers();
    const context = new DeferredEffectAudioContext(0, 'running');
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory: () => context,
      onTransition: transitions,
    });
    await engine.play(SCORE);

    const stopping = engine.stop('user');
    vi.advanceTimersByTime(120);
    await Promise.resolve();
    const hiding = engine.setDocumentHidden(true);
    await Promise.resolve();

    expect(
      context.lifecycleCalls.filter(({ operation }) => operation === 'suspend'),
    ).toHaveLength(1);

    context.resolveSuspend();
    await Promise.all([stopping, hiding]);

    expect(engine.state).toBe('idle');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'idle',
      reason: 'hidden',
    });
  });

  it('lets an audio-system error claim an expected suspension as interruption', async () => {
    vi.useFakeTimers();
    const interruptedContext = new DeferredEffectAudioContext(0, 'running');
    const freshContext = new FakeAudioContext(0, 'running');
    const contexts = [interruptedContext, freshContext];
    const contextFactory = vi.fn(() => contexts.shift()!);
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory,
      onTransition: transitions,
    });
    await engine.play(SCORE);

    const stopping = engine.stop('user');
    vi.advanceTimersByTime(120);
    await Promise.resolve();

    expect(
      interruptedContext.lifecycleCalls.filter(
        ({ operation }) => operation === 'suspend',
      ),
    ).toHaveLength(1);

    interruptedContext.emitError();
    await Promise.resolve();

    expect(engine.state).toBe('idle');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'idle',
      reason: 'interrupted',
    });
    expect(
      interruptedContext.lifecycleCalls.map(({ operation }) => operation),
    ).toEqual(['suspend', 'close']);
    expect(interruptedContext.stateListenerRemovals).toHaveLength(1);
    expect(interruptedContext.errorListenerRemovals).toHaveLength(1);
    await stopping;

    await engine.play(SCORE);
    const transitionCount = transitions.mock.calls.length;

    expect(contextFactory).toHaveBeenCalledTimes(2);
    expect(freshContext.oscillators).toHaveLength(5);
    expect(engine.state).toBe('playing');

    interruptedContext.resolveSuspend();
    interruptedContext.resolveClose();
    await Promise.resolve();
    await Promise.resolve();

    expect(engine.state).toBe('playing');
    expect(transitions).toHaveBeenCalledTimes(transitionCount);
  });

  it('detaches after suspend rejection so deferred close cannot block retry', async () => {
    vi.useFakeTimers();
    const suspendError = new Error('Deferred suspension failed.');
    const failedContext = new DeferredEffectAudioContext(0, 'running');
    const retryContext = new FakeAudioContext(0, 'running');
    const contexts = [failedContext, retryContext];
    const contextFactory = vi.fn(() => contexts.shift()!);
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory,
      onTransition: transitions,
    });
    await engine.play(SCORE);

    const stopping = engine.stop('user');
    vi.advanceTimersByTime(120);
    await Promise.resolve();
    failedContext.rejectSuspend(suspendError);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(engine.state).toBe('failed');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'failed',
      phase: 'cleanup',
      error: suspendError,
    });
    expect(
      failedContext.lifecycleCalls.map(({ operation }) => operation),
    ).toEqual(['suspend', 'close']);
    await stopping;

    await engine.play(SCORE);
    const transitionCount = transitions.mock.calls.length;

    expect(contextFactory).toHaveBeenCalledTimes(2);
    expect(engine.state).toBe('playing');

    failedContext.resolveClose();
    await Promise.resolve();
    await Promise.resolve();

    expect(engine.state).toBe('playing');
    expect(transitions).toHaveBeenCalledTimes(transitionCount);
  });

  it('cannot be stranded by stop or field change during deferred failure close', async () => {
    for (const reason of ['user', 'field-change'] as const) {
      const resumeError = new Error(`Resume failed before ${reason}.`);
      const failedContext = new DeferredResumeAndEffectsAudioContext();
      const retryContext = new FakeAudioContext(0, 'running');
      const contexts = [failedContext, retryContext];
      const contextFactory = vi.fn(() => contexts.shift()!);
      const transitions = vi.fn();
      const engine = createResonanceEngine({
        contextFactory,
        onTransition: transitions,
      });
      const failedPlay = engine.play(SCORE);

      failedContext.rejectResume(resumeError);
      await failedPlay;

      expect(engine.state).toBe('failed');
      expect(
        failedContext.lifecycleCalls.map(({ operation }) => operation),
      ).toEqual(['resume', 'close']);

      await engine.stop(reason);

      expect(engine.state).toBe(reason === 'user' ? 'failed' : 'idle');
      await engine.play(SCORE);
      const transitionCount = transitions.mock.calls.length;

      expect(contextFactory).toHaveBeenCalledTimes(2);
      expect(engine.state).toBe('playing');

      failedContext.resolveClose();
      await failedPlay;
      await Promise.resolve();

      expect(engine.state).toBe('playing');
      expect(transitions).toHaveBeenCalledTimes(transitionCount);
    }
  });

  it('keeps disposal terminal across pending resume and suspend rejection', async () => {
    vi.useFakeTimers();

    const resumeContext = new DeferredResumeAndEffectsAudioContext();
    const resumeTransitions = vi.fn();
    const resumeEngine = createResonanceEngine({
      contextFactory: () => resumeContext,
      onTransition: resumeTransitions,
    });
    const pendingPlay = resumeEngine.play(SCORE);
    const resumeDisposal = resumeEngine.dispose();
    const resumeTransitionCount = resumeTransitions.mock.calls.length;

    resumeContext.rejectResume(new Error('Late resume rejection.'));
    await Promise.resolve();
    await Promise.resolve();

    expect(resumeEngine.state).toBe('disposed');
    expect(resumeTransitions).toHaveBeenCalledTimes(resumeTransitionCount);

    resumeContext.rejectClose(new Error('Late close rejection.'));
    await Promise.all([pendingPlay, resumeDisposal]);

    expect(resumeEngine.state).toBe('disposed');
    expect(resumeTransitions).toHaveBeenCalledTimes(resumeTransitionCount);

    const suspendContext = new DeferredEffectAudioContext(0, 'running');
    const suspendTransitions = vi.fn();
    const suspendEngine = createResonanceEngine({
      contextFactory: () => suspendContext,
      onTransition: suspendTransitions,
    });
    await suspendEngine.play(SCORE);
    const stopping = suspendEngine.stop('user');
    vi.advanceTimersByTime(120);
    await Promise.resolve();
    const suspendDisposal = suspendEngine.dispose();
    const suspendTransitionCount = suspendTransitions.mock.calls.length;

    suspendContext.rejectSuspend(new Error('Late suspend rejection.'));
    await Promise.resolve();
    await Promise.resolve();

    expect(suspendEngine.state).toBe('disposed');
    expect(suspendTransitions).toHaveBeenCalledTimes(suspendTransitionCount);

    suspendContext.resolveClose();
    await Promise.all([stopping, suspendDisposal]);

    expect(suspendEngine.state).toBe('disposed');
    expect(suspendTransitions).toHaveBeenCalledTimes(suspendTransitionCount);
  });

  it('contains cleanup rejection and reports the cleanup phase', async () => {
    vi.useFakeTimers();
    const failedContext = new RejectingSuspendAudioContext(0, 'running');
    const retryContext = new FakeAudioContext(0, 'running');
    const contexts = [failedContext, retryContext];
    const contextFactory = vi.fn(() => contexts.shift()!);
    const transitions = vi.fn();
    const engine = createResonanceEngine({
      contextFactory,
      onTransition: transitions,
    });
    await engine.play(SCORE);

    const stopping = engine.stop('user');
    await vi.advanceTimersByTimeAsync(120);
    await expect(stopping).resolves.toBeUndefined();

    expect(engine.state).toBe('failed');
    expect(transitions).toHaveBeenLastCalledWith({
      state: 'failed',
      phase: 'cleanup',
      error: failedContext.suspendError,
    });
    expect(
      failedContext.lifecycleCalls.map(({ operation }) => operation),
    ).toEqual(['suspend', 'close']);

    await engine.play(SCORE);

    expect(contextFactory).toHaveBeenCalledTimes(2);
    expect(engine.state).toBe('playing');
  });
});
