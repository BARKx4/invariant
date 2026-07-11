import type { ResonanceScore } from '../core/resonance';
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

class DefaultResonanceEngine implements ResonanceEngine {
  private currentState: ResonanceEngineState = 'idle';
  private generation = 0;
  private context: AudioContextLike | undefined;
  private graph: ScheduledResonanceGraph | undefined;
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
    }, score.durationSeconds * 1_000);
  }

  async stop(reason: 'user' | 'field-change'): Promise<void> {
    if (this.currentState === 'disposed') {
      return;
    }

    const wasStarting = this.currentState === 'starting';
    const generation = ++this.generation;
    const graph = this.graph;
    const context = this.context;

    if (this.completionTimer !== undefined) {
      globalThis.clearTimeout(this.completionTimer);
      this.completionTimer = undefined;
    }

    if (graph === undefined || context === undefined) {
      if (wasStarting && context !== undefined) {
        this.emit({ state: 'stopping', reason });

        try {
          await this.suspendContext(context);
        } catch (error) {
          await this.failCleanup(generation, context, error);
          return;
        }

        if (generation === this.generation && context === this.context) {
          this.emit({ state: 'idle', reason });
        }
      } else if (reason === 'field-change') {
        this.emit({ state: 'idle', reason });
      }

      return;
    }

    this.graph = undefined;
    this.emit({ state: 'stopping', reason });

    try {
      graph.fadeAndStop(0.12);
    } catch (error) {
      await this.failCleanup(generation, context, error, graph);
      return;
    }

    await new Promise<void>((resolve) => {
      globalThis.setTimeout(resolve, 120);
    });

    try {
      graph.disconnect();
    } catch (error) {
      await this.failCleanup(generation, context, error, graph);
      return;
    }

    if (generation !== this.generation || context !== this.context) {
      return;
    }

    try {
      await this.suspendContext(context);
    } catch (error) {
      await this.failCleanup(generation, context, error);
      return;
    }

    if (generation !== this.generation || context !== this.context) {
      return;
    }

    this.emit({ state: 'idle', reason });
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

    const graph = this.graph;
    const context = this.context;
    this.graph = undefined;

    if (context !== undefined) {
      this.detachContext(context);
    }

    if (graph !== undefined) {
      try {
        graph.fadeAndStop(0);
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
    const context = this.context;
    const graph = this.graph;

    if (this.completionTimer !== undefined) {
      globalThis.clearTimeout(this.completionTimer);
      this.completionTimer = undefined;
    }

    this.graph = undefined;

    if (graph !== undefined) {
      try {
        graph.fadeAndStop(0);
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

    const wasActive =
      this.currentState === 'starting' ||
      this.currentState === 'playing' ||
      this.currentState === 'stopping';
    const graph = this.graph;

    if (contextState === 'closed') {
      this.detachContext(context);
    }

    if (!wasActive || this.interruptedContexts.has(context)) {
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
        graph.fadeAndStop(0);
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
