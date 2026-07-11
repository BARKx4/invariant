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

type TeardownReason =
  | 'completed'
  | ResonanceStopReason
  | 'hidden'
  | 'pagehide-persisted'
  | 'interrupted';

type SettledOutcome =
  | { readonly status: 'resolved' }
  | { readonly status: 'rejected'; readonly error: unknown };

type StartOutcome = SettledOutcome | { readonly status: 'cancelled' };

interface PendingStartOperation {
  readonly context: AudioContextLike;
  readonly cancel: () => void;
}

interface PendingTeardownOperation {
  readonly context: AudioContextLike;
  readonly graph: ScheduledResonanceGraph | undefined;
  readonly start: PendingStartOperation | undefined;
  reason: TeardownReason;
  mode: 'complete' | 'fade' | 'immediate';
  readonly promise: Promise<void>;
  readonly resolve: () => void;
  fadeStarted: boolean;
  graphDisconnected: boolean;
  suspendStarted: boolean;
  timer: ReturnType<typeof globalThis.setTimeout> | undefined;
  releaseDelay: (() => void) | undefined;
}

const TEARDOWN_PRECEDENCE: Readonly<Record<TeardownReason, number>> = {
  completed: 0,
  user: 1,
  'field-change': 2,
  hidden: 3,
  'pagehide-persisted': 4,
  interrupted: 5,
};

function settleNativeOperation(
  operation: Promise<void>,
): Promise<SettledOutcome> {
  return operation.then(
    (): SettledOutcome => ({ status: 'resolved' }),
    (error: unknown): SettledOutcome => ({ status: 'rejected', error }),
  );
}

class DefaultResonanceEngine implements ResonanceEngine {
  private currentState: ResonanceEngineState = 'idle';
  private generation = 0;
  private context: AudioContextLike | undefined;
  private graph: ScheduledResonanceGraph | undefined;
  private pendingStart: PendingStartOperation | undefined;
  private pendingTeardown: PendingTeardownOperation | undefined;
  private completionTimer: ReturnType<typeof globalThis.setTimeout> | undefined;
  private removeContextStateListener: (() => void) | undefined;
  private removeContextErrorListener: (() => void) | undefined;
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
      this.currentState === 'stopping' ||
      this.pendingTeardown !== undefined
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

        try {
          const removeErrorListener = context.onError(() => {
            this.handleContextError(context);
          });
          this.context = context;
          this.removeContextStateListener = removeStateListener;
          this.removeContextErrorListener = removeErrorListener;
          unownedContext = undefined;
        } catch (error) {
          removeStateListener();
          throw error;
        }
      }
    } catch (error) {
      if (unownedContext !== undefined) {
        void this.containClose(unownedContext);
      }

      if (
        generation === this.generation &&
        this.state !== 'disposed' &&
        this.pendingTeardown === undefined
      ) {
        this.emit({ state: 'failed', phase: 'construct', error });
      }

      return;
    }

    this.interruptedContexts.delete(context);

    let resume: Promise<void>;

    try {
      resume =
        context.state === 'running' ? Promise.resolve() : context.resume();
    } catch (error) {
      this.failStart(generation, context, 'resume', error);
      return;
    }

    let cancelStart!: () => void;
    const cancellation = new Promise<StartOutcome>((resolve) => {
      cancelStart = () => resolve({ status: 'cancelled' });
    });
    const start: PendingStartOperation = { context, cancel: cancelStart };
    this.pendingStart = start;

    const outcome = await Promise.race([
      settleNativeOperation(resume),
      cancellation,
    ]);

    if (outcome.status === 'cancelled') {
      return;
    }

    if (outcome.status === 'rejected') {
      if (this.pendingStart === start) {
        this.pendingStart = undefined;
        this.failStart(generation, context, 'resume', outcome.error);
      }

      return;
    }

    if (this.pendingStart !== start) {
      return;
    }

    this.pendingStart = undefined;

    if (
      generation !== this.generation ||
      context !== this.context ||
      this.pendingTeardown !== undefined ||
      this.state === 'disposed'
    ) {
      return;
    }

    let graph: ScheduledResonanceGraph;

    try {
      graph = scheduleResonanceGraph(context, score);
    } catch (error) {
      this.failStart(generation, context, 'schedule', error);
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

    if (this.pendingTeardown !== undefined) {
      return this.promoteTeardown(this.pendingTeardown, reason, 'fade');
    }

    const start = this.pendingStart;
    const graph = this.graph;
    const context = this.context;

    if (this.completionTimer !== undefined) {
      globalThis.clearTimeout(this.completionTimer);
      this.completionTimer = undefined;
    }

    if (context === undefined || (graph === undefined && start === undefined)) {
      if (reason === 'field-change') {
        this.emit({ state: 'idle', reason });
      }

      return Promise.resolve();
    }

    return this.beginTeardown(context, graph, start, reason, 'fade');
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

    const teardown = this.pendingTeardown;
    const start = this.pendingStart;
    this.pendingTeardown = undefined;
    this.pendingStart = undefined;
    start?.cancel();

    if (teardown !== undefined) {
      this.releaseTeardownDelay(teardown);
    }

    const graph = teardown?.graph ?? this.graph;
    const context = teardown?.context ?? this.context;
    this.graph = undefined;

    if (context !== undefined) {
      this.detachContext(context);
    }

    if (graph !== undefined) {
      try {
        if (teardown === undefined || !teardown.fadeStarted) {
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

    teardown?.resolve();
    this.emit({ state: 'disposed' });

    if (context !== undefined) {
      await this.containClose(context);
    }
  }

  private emit(transition: ResonanceTransition): void {
    this.currentState = transition.state;
    this.options.onTransition(transition);
  }

  private complete(
    generation: number,
    context: AudioContextLike,
    graph: ScheduledResonanceGraph,
  ): void {
    if (
      generation !== this.generation ||
      context !== this.context ||
      graph !== this.graph ||
      this.pendingTeardown !== undefined
    ) {
      return;
    }

    this.completionTimer = undefined;
    void this.beginTeardown(context, graph, undefined, 'completed', 'complete');
  }

  private beginTeardown(
    context: AudioContextLike,
    graph: ScheduledResonanceGraph | undefined,
    start: PendingStartOperation | undefined,
    reason: TeardownReason,
    mode: PendingTeardownOperation['mode'],
  ): Promise<void> {
    const current = this.pendingTeardown;

    if (current !== undefined) {
      return this.promoteTeardown(current, reason, mode);
    }

    let resolveTeardown!: () => void;
    const promise = new Promise<void>((resolve) => {
      resolveTeardown = resolve;
    });
    ++this.generation;
    const teardown: PendingTeardownOperation = {
      context,
      graph,
      start,
      reason,
      mode,
      promise,
      resolve: resolveTeardown,
      fadeStarted: false,
      graphDisconnected: false,
      suspendStarted: false,
      timer: undefined,
      releaseDelay: undefined,
    };

    if (this.pendingStart === start) {
      this.pendingStart = undefined;
      start?.cancel();
    }

    if (this.graph === graph) {
      this.graph = undefined;
    }

    this.pendingTeardown = teardown;

    if (reason === 'user' || reason === 'field-change') {
      this.emit({ state: 'stopping', reason });
    }

    void this.runTeardown(teardown).catch((error: unknown) => {
      this.failTeardown(teardown, error);
    });
    return promise;
  }

  private promoteTeardown(
    teardown: PendingTeardownOperation,
    reason: TeardownReason,
    mode: PendingTeardownOperation['mode'],
  ): Promise<void> {
    if (teardown !== this.pendingTeardown) {
      return teardown.promise;
    }

    const previousReason = teardown.reason;

    if (TEARDOWN_PRECEDENCE[reason] > TEARDOWN_PRECEDENCE[previousReason]) {
      teardown.reason = reason;
    }

    if (mode === 'immediate' && teardown.mode !== 'immediate') {
      teardown.mode = mode;
      this.releaseTeardownDelay(teardown);
    }

    if (
      (reason === 'user' || reason === 'field-change') &&
      (previousReason === 'completed' ||
        (previousReason === 'user' && reason === 'field-change'))
    ) {
      this.emit({ state: 'stopping', reason });
    }

    return teardown.promise;
  }

  private async runTeardown(teardown: PendingTeardownOperation): Promise<void> {
    const { context, start } = teardown;

    if (teardown !== this.pendingTeardown) {
      return;
    }

    if (start !== undefined) {
      this.detachContext(context);
      void this.containClose(context);
      this.finishTeardown(teardown);
      return;
    }

    await this.continueTeardown(teardown);
  }

  private async continueTeardown(
    teardown: PendingTeardownOperation,
  ): Promise<void> {
    const { context, graph } = teardown;

    if (teardown !== this.pendingTeardown) {
      return;
    }

    if (graph !== undefined) {
      if (teardown.mode === 'fade') {
        teardown.fadeStarted = true;
        graph.fadeAndStop(0.12);
        await this.waitForTeardownFade(teardown);

        if (teardown !== this.pendingTeardown) {
          return;
        }
      } else if (teardown.mode === 'immediate' && !teardown.fadeStarted) {
        teardown.fadeStarted = true;
        graph.fadeAndStop(0);
      }

      graph.disconnect();
      teardown.graphDisconnected = true;
    }

    if (teardown !== this.pendingTeardown || context !== this.context) {
      return;
    }

    teardown.suspendStarted = true;
    let suspension: Promise<void>;

    try {
      suspension = this.beginSuspend(context);
    } catch (error) {
      this.consumeExpectedSuspension(context);
      this.failTeardown(teardown, error);
      return;
    }

    return suspension.then(
      () => {
        this.finishTeardown(teardown);
      },
      (error: unknown) => {
        this.consumeExpectedSuspension(context);
        this.failTeardown(teardown, error);
      },
    );
  }

  private waitForTeardownFade(
    teardown: PendingTeardownOperation,
  ): Promise<void> {
    return new Promise<void>((resolve) => {
      const releaseDelay = (): void => {
        if (teardown.releaseDelay !== releaseDelay) {
          return;
        }

        teardown.releaseDelay = undefined;
        teardown.timer = undefined;
        resolve();
      };

      teardown.releaseDelay = releaseDelay;
      teardown.timer = globalThis.setTimeout(releaseDelay, 120);
    });
  }

  private releaseTeardownDelay(teardown: PendingTeardownOperation): void {
    if (teardown.timer !== undefined) {
      globalThis.clearTimeout(teardown.timer);
      teardown.timer = undefined;
    }

    teardown.releaseDelay?.();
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

    const teardown = this.pendingTeardown;

    if (teardown !== undefined) {
      await this.promoteTeardown(teardown, reason, 'immediate');
      return;
    }

    const context = this.context;

    if (context === undefined) {
      return;
    }

    if (this.completionTimer !== undefined) {
      globalThis.clearTimeout(this.completionTimer);
      this.completionTimer = undefined;
    }

    await this.beginTeardown(
      context,
      this.graph,
      this.pendingStart,
      reason,
      'immediate',
    );
  }

  private failStart(
    generation: number,
    context: AudioContextLike,
    phase: 'resume' | 'schedule',
    error: unknown,
  ): void {
    if (
      generation !== this.generation ||
      context !== this.context ||
      this.pendingTeardown !== undefined
    ) {
      return;
    }

    this.detachContext(context);
    void this.containClose(context);

    if (this.currentState !== 'disposed') {
      this.emit({ state: 'failed', phase, error });
    }
  }

  private failTeardown(
    teardown: PendingTeardownOperation,
    error: unknown,
  ): void {
    if (teardown !== this.pendingTeardown) {
      return;
    }

    this.pendingTeardown = undefined;
    this.releaseTeardownDelay(teardown);
    const { context, graph } = teardown;

    if (graph !== undefined && !teardown.graphDisconnected) {
      try {
        graph.disconnect();
      } catch {
        // Preserve the original cleanup failure.
      }
    }

    this.detachContext(context);
    void this.containClose(context);
    teardown.resolve();

    if (this.currentState !== 'disposed') {
      this.emit({ state: 'failed', phase: 'cleanup', error });
    }
  }

  private finishTeardown(teardown: PendingTeardownOperation): void {
    if (teardown !== this.pendingTeardown) {
      return;
    }

    this.pendingTeardown = undefined;
    teardown.resolve();
    this.emit({ state: 'idle', reason: teardown.reason });
  }

  private containClose(context: AudioContextLike): Promise<void> {
    let close: Promise<void>;

    try {
      close = context.close();
    } catch {
      return Promise.resolve();
    }

    return settleNativeOperation(close).then(() => undefined);
  }

  private beginSuspend(context: AudioContextLike): Promise<void> {
    const expectedCount = this.expectedSuspensions.get(context) ?? 0;
    this.expectedSuspensions.set(context, expectedCount + 1);
    return context.suspend();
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
    this.removeContextErrorListener?.();
    this.removeContextErrorListener = undefined;
    this.expectedSuspensions.delete(context);
  }

  private handleContextError(context: AudioContextLike): void {
    this.interruptContext(context, context.state);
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

    this.interruptContext(context, contextState);
  }

  private interruptContext(
    context: AudioContextLike,
    contextState: AudioContextLike['state'],
  ): void {
    if (context !== this.context || this.currentState === 'disposed') {
      return;
    }

    if (this.interruptedContexts.has(context)) {
      return;
    }

    this.interruptedContexts.add(context);
    ++this.generation;
    const teardown =
      this.pendingTeardown?.context === context
        ? this.pendingTeardown
        : undefined;
    const start = this.pendingStart;
    const graph = teardown?.graph ?? this.graph;

    if (this.completionTimer !== undefined) {
      globalThis.clearTimeout(this.completionTimer);
      this.completionTimer = undefined;
    }

    this.pendingStart = undefined;
    start?.cancel();
    this.graph = undefined;

    if (teardown !== undefined) {
      this.pendingTeardown = undefined;
      this.releaseTeardownDelay(teardown);
    }

    if (graph !== undefined && !teardown?.graphDisconnected) {
      try {
        if (teardown === undefined || !teardown.fadeStarted) {
          graph.fadeAndStop(0);
        }
      } catch {
        // Continue disconnecting and surface the interruption transition once.
      }

      try {
        graph.disconnect();
        if (teardown !== undefined) {
          teardown.graphDisconnected = true;
        }
      } catch {
        // State interruption remains the user-relevant failure.
      }
    }

    if (
      contextState === 'closed' ||
      teardown?.suspendStarted === true ||
      teardown?.start?.context === context ||
      start?.context === context
    ) {
      this.detachContext(context);

      if (contextState !== 'closed') {
        void this.containClose(context);
      }
    }

    teardown?.resolve();
    this.emit({ state: 'idle', reason: 'interrupted' });
  }
}

export function createResonanceEngine(
  options: ResonanceEngineOptions,
): ResonanceEngine {
  return new DefaultResonanceEngine(options);
}
