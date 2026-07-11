import {
  RESONANCE_DURATION_SECONDS,
  type ResonanceScore,
} from '../core/resonance';
import type { AudioContextFactory, AudioContextLike } from './audio-context';
import {
  scheduleResonanceGraph,
  type ScheduledResonanceGraph,
} from './resonance-graph';

export type ResonanceEngineState =
  'idle' | 'starting' | 'playing' | 'stopping' | 'failed' | 'disposed';

export type ResonanceIdleReason =
  | 'initial'
  | 'completed'
  | 'user'
  | 'field-change'
  | 'hidden'
  | 'interrupted'
  | 'pagehide-persisted';

export type ResonanceTransition =
  | { readonly state: 'starting' }
  | { readonly state: 'playing' }
  | {
      readonly state: 'stopping';
      readonly reason: 'user' | 'field-change';
    }
  | { readonly state: 'idle'; readonly reason: ResonanceIdleReason }
  | {
      readonly state: 'failed';
      readonly phase: 'construct' | 'resume' | 'schedule' | 'cleanup';
      readonly error: unknown;
    }
  | { readonly state: 'disposed' };

export interface ResonanceEngine {
  readonly state: ResonanceEngineState;
  play(score: ResonanceScore): Promise<void>;
  stop(reason: 'user' | 'field-change'): Promise<void>;
  setDocumentHidden(hidden: boolean): Promise<void>;
  pageHide(persisted: boolean): Promise<void>;
  dispose(): Promise<void>;
}

export interface ResonanceEngineOptions {
  readonly contextFactory: AudioContextFactory;
  readonly onTransition: (transition: ResonanceTransition) => void;
}

type ResonanceStopReason = 'user' | 'field-change';

interface PendingStopOperation {
  readonly generation: number;
  readonly context: AudioContextLike;
  readonly graph: ScheduledResonanceGraph | undefined;
  reason: ResonanceStopReason;
  readonly promise: Promise<void>;
  readonly resolve: () => void;
  readonly reject: (error: unknown) => void;
  readonly claimed: Promise<void>;
  readonly resolveClaim: () => void;
  fadeStarted: boolean;
  timer: ReturnType<typeof globalThis.setTimeout> | undefined;
  releaseDelay: (() => void) | undefined;
}

type PendingSuspendOutcome =
  | { readonly status: 'resolved' }
  | { readonly status: 'rejected'; readonly error: unknown }
  | { readonly status: 'claimed' };

class DefaultResonanceEngine implements ResonanceEngine {
  private currentState: ResonanceEngineState = 'idle';
  private generation = 0;
  private context: AudioContextLike | undefined;
  private graph: ScheduledResonanceGraph | undefined;
  private pendingStop: PendingStopOperation | undefined;
  private completionTimer: ReturnType<typeof globalThis.setTimeout> | undefined;
  private removeContextStateListener: (() => void) | undefined;
  private readonly expectedSuspensions = new WeakMap<
    AudioContextLike,
    number
  >();
  private readonly interruptedContexts = new WeakSet<AudioContextLike>();

  constructor(private readonly options: ResonanceEngineOptions) {
    this.emit({ state: 'idle', reason: 'initial' });
  }

  get state(): ResonanceEngineState {
    return this.currentState;
  }

  async play(score: ResonanceScore): Promise<void> {
    if (
      this.currentState === 'disposed' ||
      this.currentState === 'starting' ||
      this.currentState === 'playing' ||
      this.currentState === 'stopping'
    ) {
      return;
    }

    const generation = ++this.generation;
    this.emit({ state: 'starting' });

    let context: AudioContextLike;
    let unownedContext: AudioContextLike | undefined;

    try {
      if (this.context?.state === 'closed') {
        this.detachContext(this.context);
      }

      context = this.context ?? this.options.contextFactory();
      if (context !== this.context) {
        unownedContext = context;
        const removeStateListener = context.onStateChange(() => {
          this.handleContextStateChange(context);
        });
        this.context = context;
        this.removeContextStateListener = removeStateListener;
        unownedContext = undefined;
      }
    } catch (error) {
      if (unownedContext !== undefined) {
        try {
          await unownedContext.close();
        } catch {
          // Preserve and report the listener-registration failure.
        }
      }

      if (generation === this.generation) {
        this.emit({ state: 'failed', phase: 'construct', error });
      }

      return;
    }

    this.interruptedContexts.delete(context);

    let resume: Promise<void>;

    try {
      resume =
        context.state === 'running' ? Promise.resolve() : context.resume();
      await resume;
    } catch (error) {
      await this.failStart(generation, context, 'resume', error);
      return;
    }

    if (generation !== this.generation) {
      await this.suspendAfterStaleResume(context);
      return;
    }

    let graph: ScheduledResonanceGraph;

    try {
      graph = scheduleResonanceGraph(context, score);
    } catch (error) {
      await this.failStart(generation, context, 'schedule', error);
      return;
    }

    this.graph = graph;
    this.emit({ state: 'playing' });
    this.completionTimer = globalThis.setTimeout(() => {
      void this.complete(generation, context, graph);
    }, RESONANCE_DURATION_SECONDS * 1_000);
  }

  stop(reason: ResonanceStopReason): Promise<void> {
    if (this.currentState === 'disposed') {
      return Promise.resolve();
    }

    const pendingStop = this.pendingStop;

    if (pendingStop !== undefined) {
      if (reason === 'field-change' && pendingStop.reason !== 'field-change') {
        pendingStop.reason = reason;
        this.emit({ state: 'stopping', reason });
      }

      return pendingStop.promise;
    }

    const wasStarting = this.currentState === 'starting';
    const generation = ++this.generation;
    const graph = this.graph;
    const context = this.context;

    if (this.completionTimer !== undefined) {
      globalThis.clearTimeout(this.completionTimer);
      this.completionTimer = undefined;
    }

    if (context === undefined || (graph === undefined && !wasStarting)) {
      if (reason === 'field-change') {
        this.emit({ state: 'idle', reason });
      }

      return Promise.resolve();
    }

    return this.beginPendingStop(generation, context, graph, reason);
  }

  async setDocumentHidden(hidden: boolean): Promise<void> {
    if (!hidden) {
      return;
    }

    await this.cancelImmediately('hidden');
  }

  async pageHide(persisted: boolean): Promise<void> {
    if (persisted) {
      await this.cancelImmediately('pagehide-persisted');
      return;
    }

    await this.dispose();
  }

  async dispose(): Promise<void> {
    if (this.currentState === 'disposed') {
      return;
    }

    ++this.generation;

    if (this.completionTimer !== undefined) {
      globalThis.clearTimeout(this.completionTimer);
      this.completionTimer = undefined;
    }

    const pendingStop = this.claimPendingStop();
    const graph = pendingStop === undefined ? this.graph : pendingStop.graph;
    const context = pendingStop?.context ?? this.context;
    this.graph = undefined;

    if (context !== undefined) {
      this.detachContext(context);
    }

    if (graph !== undefined) {
      try {
        if (pendingStop === undefined || !pendingStop.fadeStarted) {
          graph.fadeAndStop(0);
        }
      } catch {
        // Continue terminal disposal even if the fade cannot be scheduled.
      }

      try {
        graph.disconnect();
      } catch {
        // Continue terminal disposal after a best-effort disconnect.
      }
    }

    this.emit({ state: 'disposed' });

    if (context !== undefined) {
      try {
        await context.close();
      } catch {
        // Disposal is terminal and remains contained if the browser close fails.
      }
    }
  }

  private emit(transition: ResonanceTransition): void {
    this.currentState = transition.state;
    this.options.onTransition(transition);
  }

  private async complete(
    generation: number,
    context: AudioContextLike,
    graph: ScheduledResonanceGraph,
  ): Promise<void> {
    if (
      generation !== this.generation ||
      context !== this.context ||
      graph !== this.graph
    ) {
      return;
    }

    this.completionTimer = undefined;
    this.graph = undefined;

    try {
      graph.disconnect();
      await this.suspendContext(context);
    } catch (error) {
      await this.failCleanup(generation, context, error, graph);
      return;
    }

    if (generation !== this.generation || context !== this.context) {
      return;
    }

    this.emit({ state: 'idle', reason: 'completed' });
  }

  private async suspendAfterStaleResume(
    context: AudioContextLike,
  ): Promise<void> {
    const generation = this.generation;

    if (
      context !== this.context ||
      this.graph !== undefined ||
      this.currentState !== 'idle' ||
      context.state !== 'running'
    ) {
      return;
    }

    try {
      await this.suspendContext(context);
    } catch {
      // A stale request must not surface a failure into the current generation.
    }

    if (generation !== this.generation) {
      return;
    }
  }

  private beginPendingStop(
    generation: number,
    context: AudioContextLike,
    graph: ScheduledResonanceGraph | undefined,
    reason: ResonanceStopReason,
  ): Promise<void> {
    let resolveStop!: () => void;
    let rejectStop!: (error: unknown) => void;
    const promise = new Promise<void>((resolve, reject) => {
      resolveStop = resolve;
      rejectStop = reject;
    });
    let resolveClaim!: () => void;
    const claimed = new Promise<void>((resolve) => {
      resolveClaim = resolve;
    });
    const pendingStop: PendingStopOperation = {
      generation,
      context,
      graph,
      reason,
      promise,
      resolve: resolveStop,
      reject: rejectStop,
      claimed,
      resolveClaim,
      fadeStarted: false,
      timer: undefined,
      releaseDelay: undefined,
    };

    this.pendingStop = pendingStop;
    this.graph = undefined;
    this.emit({ state: 'stopping', reason });

    void this.runPendingStop(pendingStop).then(
      pendingStop.resolve,
      pendingStop.reject,
    );

    return pendingStop.promise;
  }

  private async runPendingStop(
    pendingStop: PendingStopOperation,
  ): Promise<void> {
    const { generation, context, graph } = pendingStop;

    if (pendingStop !== this.pendingStop) {
      return;
    }

    if (graph !== undefined) {
      pendingStop.fadeStarted = true;

      try {
        graph.fadeAndStop(0.12);
      } catch (error) {
        this.claimPendingStop();
        await this.failCleanup(generation, context, error, graph);
        return;
      }

      if (pendingStop !== this.pendingStop) {
        return;
      }

      await this.waitForPendingStop(pendingStop);

      if (pendingStop !== this.pendingStop) {
        return;
      }

      try {
        graph.disconnect();
      } catch (error) {
        this.claimPendingStop();
        await this.failCleanup(generation, context, error, graph);
        return;
      }
    }

    if (
      pendingStop !== this.pendingStop ||
      generation !== this.generation ||
      context !== this.context
    ) {
      return;
    }

    const suspendOutcome = await this.waitForPendingSuspend(pendingStop);

    if (suspendOutcome.status === 'claimed') {
      return;
    }

    if (
      pendingStop !== this.pendingStop ||
      generation !== this.generation ||
      context !== this.context
    ) {
      return;
    }

    if (suspendOutcome.status === 'rejected') {
      this.claimPendingStop();
      await this.failCleanup(generation, context, suspendOutcome.error);
      return;
    }

    this.pendingStop = undefined;
    this.emit({ state: 'idle', reason: pendingStop.reason });
  }

  private waitForPendingSuspend(
    pendingStop: PendingStopOperation,
  ): Promise<PendingSuspendOutcome> {
    const suspension = this.suspendContext(pendingStop.context).then(
      (): PendingSuspendOutcome => ({ status: 'resolved' }),
      (error: unknown): PendingSuspendOutcome => ({
        status: 'rejected',
        error,
      }),
    );
    const claimed = pendingStop.claimed.then((): PendingSuspendOutcome => ({
      status: 'claimed',
    }));

    return Promise.race([suspension, claimed]);
  }

  private waitForPendingStop(pendingStop: PendingStopOperation): Promise<void> {
    return new Promise<void>((resolve) => {
      const releaseDelay = (): void => {
        if (pendingStop.releaseDelay !== releaseDelay) {
          return;
        }

        pendingStop.releaseDelay = undefined;
        pendingStop.timer = undefined;
        resolve();
      };

      pendingStop.releaseDelay = releaseDelay;
      pendingStop.timer = globalThis.setTimeout(releaseDelay, 120);
    });
  }

  private claimPendingStop(): PendingStopOperation | undefined {
    const pendingStop = this.pendingStop;

    if (pendingStop === undefined) {
      return undefined;
    }

    this.pendingStop = undefined;
    pendingStop.resolveClaim();
    pendingStop.resolve();

    if (pendingStop.timer !== undefined) {
      globalThis.clearTimeout(pendingStop.timer);
      pendingStop.timer = undefined;
    }

    pendingStop.releaseDelay?.();
    return pendingStop;
  }

  private async cancelImmediately(
    reason: 'hidden' | 'pagehide-persisted',
  ): Promise<void> {
    if (
      this.currentState !== 'starting' &&
      this.currentState !== 'playing' &&
      this.currentState !== 'stopping'
    ) {
      return;
    }

    const generation = ++this.generation;
    const pendingStop = this.claimPendingStop();
    const context = pendingStop?.context ?? this.context;
    const graph = pendingStop === undefined ? this.graph : pendingStop.graph;

    if (this.completionTimer !== undefined) {
      globalThis.clearTimeout(this.completionTimer);
      this.completionTimer = undefined;
    }

    this.graph = undefined;

    if (graph !== undefined) {
      try {
        if (pendingStop === undefined || !pendingStop.fadeStarted) {
          graph.fadeAndStop(0);
        }

        graph.disconnect();
      } catch (error) {
        if (context !== undefined) {
          await this.failCleanup(generation, context, error, graph);
        }

        return;
      }
    }

    if (context !== undefined) {
      try {
        await this.suspendContext(context);
      } catch (error) {
        await this.failCleanup(generation, context, error);
        return;
      }
    }

    if (
      generation !== this.generation ||
      (context !== undefined && context !== this.context)
    ) {
      return;
    }

    this.emit({ state: 'idle', reason });
  }

  private async failStart(
    generation: number,
    context: AudioContextLike,
    phase: 'resume' | 'schedule',
    error: unknown,
  ): Promise<void> {
    if (generation !== this.generation || context !== this.context) {
      return;
    }

    this.detachContext(context);

    try {
      await context.close();
    } catch {
      // Preserve and report the original start failure.
    }

    if (generation !== this.generation || this.currentState === 'disposed') {
      return;
    }

    this.emit({ state: 'failed', phase, error });
  }

  private async failCleanup(
    generation: number,
    context: AudioContextLike,
    error: unknown,
    graph?: ScheduledResonanceGraph,
  ): Promise<void> {
    if (generation !== this.generation || context !== this.context) {
      return;
    }

    if (graph !== undefined) {
      try {
        graph.disconnect();
      } catch {
        // Preserve the original cleanup failure.
      }
    }

    this.detachContext(context);

    try {
      await context.close();
    } catch {
      // Preserve the original cleanup failure.
    }

    if (generation !== this.generation || this.currentState === 'disposed') {
      return;
    }

    this.emit({ state: 'failed', phase: 'cleanup', error });
  }

  private async suspendContext(context: AudioContextLike): Promise<void> {
    const expectedCount = this.expectedSuspensions.get(context) ?? 0;
    this.expectedSuspensions.set(context, expectedCount + 1);

    try {
      await context.suspend();
    } catch (error) {
      this.consumeExpectedSuspension(context);
      throw error;
    }
  }

  private consumeExpectedSuspension(context: AudioContextLike): boolean {
    const expectedCount = this.expectedSuspensions.get(context);

    if (expectedCount === undefined) {
      return false;
    }

    if (expectedCount === 1) {
      this.expectedSuspensions.delete(context);
    } else {
      this.expectedSuspensions.set(context, expectedCount - 1);
    }

    return true;
  }

  private detachContext(context: AudioContextLike): void {
    if (context !== this.context) {
      return;
    }

    this.context = undefined;
    this.removeContextStateListener?.();
    this.removeContextStateListener = undefined;
    this.expectedSuspensions.delete(context);
  }

  private handleContextStateChange(context: AudioContextLike): void {
    if (context !== this.context || this.currentState === 'disposed') {
      return;
    }

    const contextState = context.state;

    if (contextState === 'running') {
      this.expectedSuspensions.delete(context);
      return;
    }

    if (
      contextState === 'suspended' &&
      this.consumeExpectedSuspension(context)
    ) {
      return;
    }

    const pendingStop =
      this.pendingStop?.context === context
        ? this.claimPendingStop()
        : undefined;
    const graph = pendingStop === undefined ? this.graph : pendingStop.graph;

    if (contextState === 'closed') {
      this.detachContext(context);
    }

    if (this.interruptedContexts.has(context)) {
      return;
    }

    this.interruptedContexts.add(context);
    ++this.generation;

    if (this.completionTimer !== undefined) {
      globalThis.clearTimeout(this.completionTimer);
      this.completionTimer = undefined;
    }

    this.graph = undefined;

    if (graph !== undefined) {
      try {
        if (pendingStop === undefined || !pendingStop.fadeStarted) {
          graph.fadeAndStop(0);
        }
      } catch {
        // Continue disconnecting and surface the interruption transition once.
      }

      try {
        graph.disconnect();
      } catch {
        // State interruption remains the user-relevant failure.
      }
    }

    this.emit({ state: 'idle', reason: 'interrupted' });
  }
}

export function createResonanceEngine(
  options: ResonanceEngineOptions,
): ResonanceEngine {
  return new DefaultResonanceEngine(options);
}
