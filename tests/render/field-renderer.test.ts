import { afterEach, describe, expect, it, vi } from 'vitest';

import { createField } from '../../src/core/field';
import {
  clientPointToFieldPoint,
  createFieldRenderer,
  projectFieldPoint,
  type FieldRenderOptions,
} from '../../src/render/field-renderer';
import { interpolateSubstrateSample } from '../../src/render/substrate-laws';

interface RecordedCommand {
  readonly name: string;
  readonly args: readonly unknown[];
  readonly path?: readonly RecordedPathCommand[];
  readonly state?: RecordedCanvasState;
}

interface RecordedCanvasState {
  readonly fillStyle: unknown;
  readonly globalAlpha: number;
  readonly lineDash: readonly number[];
  readonly lineWidth: number;
  readonly strokeStyle: unknown;
}

interface RecordedPathCommand {
  readonly name: 'arc' | 'lineTo' | 'moveTo';
  readonly args: readonly number[];
}

interface MutableCanvasState {
  fillStyle: unknown;
  globalAlpha: number;
  lineDash: number[];
  lineWidth: number;
  strokeStyle: unknown;
}

class RecordingContext {
  readonly commands: RecordedCommand[] = [];
  private currentPath: RecordedPathCommand[] = [];
  private state: MutableCanvasState = {
    fillStyle: '',
    globalAlpha: 1,
    lineDash: [],
    lineWidth: 1,
    strokeStyle: '',
  };
  private readonly stateStack: MutableCanvasState[] = [];

  private record(name: string, ...args: readonly unknown[]): void {
    this.commands.push({ name, args });
  }

  private copyState(): MutableCanvasState {
    return { ...this.state, lineDash: [...this.state.lineDash] };
  }

  private recordDraw(name: 'fill' | 'stroke'): void {
    this.commands.push({
      name,
      args: [],
      path: this.currentPath.map((command) => ({
        name: command.name,
        args: [...command.args],
      })),
      state: this.copyState(),
    });
  }

  get fillStyle(): unknown {
    return this.state.fillStyle;
  }

  set fillStyle(value: unknown) {
    this.state.fillStyle = value;
    this.record('fillStyle', value);
  }

  get strokeStyle(): unknown {
    return this.state.strokeStyle;
  }

  set strokeStyle(value: unknown) {
    this.state.strokeStyle = value;
    this.record('strokeStyle', value);
  }

  get lineWidth(): number {
    return this.state.lineWidth;
  }

  set lineWidth(value: number) {
    this.state.lineWidth = value;
    this.record('lineWidth', value);
  }

  get globalAlpha(): number {
    return this.state.globalAlpha;
  }

  set globalAlpha(value: number) {
    this.state.globalAlpha = value;
    this.record('globalAlpha', value);
  }

  set filter(value: unknown) {
    this.record('filter', value);
  }

  set shadowBlur(value: number) {
    this.record('shadowBlur', value);
  }

  save(): void {
    this.stateStack.push(this.copyState());
    this.record('save');
  }

  restore(): void {
    const restoredState = this.stateStack.pop();

    if (restoredState !== undefined) {
      this.state = restoredState;
    }

    this.record('restore');
  }

  setTransform(...args: readonly number[]): void {
    this.record('setTransform', ...args);
  }

  fillRect(...args: readonly number[]): void {
    this.record('fillRect', ...args);
  }

  beginPath(): void {
    this.currentPath = [];
    this.record('beginPath');
  }

  arc(...args: readonly number[]): void {
    this.currentPath.push({ name: 'arc', args: [...args] });
    this.record('arc', ...args);
  }

  stroke(): void {
    this.recordDraw('stroke');
  }

  fill(): void {
    this.recordDraw('fill');
  }

  setLineDash(segments: readonly number[]): void {
    this.state.lineDash = [...segments];
    this.record('setLineDash', ...segments);
  }

  moveTo(...args: readonly number[]): void {
    this.currentPath.push({ name: 'moveTo', args: [...args] });
    this.record('moveTo', ...args);
  }

  lineTo(...args: readonly number[]): void {
    this.currentPath.push({ name: 'lineTo', args: [...args] });
    this.record('lineTo', ...args);
  }
}

function renderCommands(
  options: FieldRenderOptions = {},
  state = createField('renderer fixture', 6),
): RecordedCommand[] {
  vi.stubGlobal('window', { devicePixelRatio: 1 });

  const context = new RecordingContext();
  const canvas = {
    width: 0,
    height: 0,
    getBoundingClientRect: () => ({ width: 320, height: 240 }),
    getContext: () => context,
  } as unknown as HTMLCanvasElement;

  createFieldRenderer(canvas).render(state, options);

  return context.commands;
}

function commandCount(
  commands: readonly RecordedCommand[],
  name: string,
): number {
  return commands.filter((command) => command.name === name).length;
}

function hasSegment(
  commands: readonly RecordedCommand[],
  start: { readonly x: number; readonly y: number },
  end: { readonly x: number; readonly y: number },
): boolean {
  return commands.some((command, index) => {
    const next = commands[index + 1];

    return (
      command.name === 'moveTo' &&
      next?.name === 'lineTo' &&
      command.args[0] === start.x &&
      command.args[1] === start.y &&
      next.args[0] === end.x &&
      next.args[1] === end.y
    );
  });
}

function nearlyEqual(left: number, right: number): boolean {
  return Math.abs(left - right) < 1e-10;
}

function drawsArc(
  command: RecordedCommand,
  center: { readonly x: number; readonly y: number },
  radius: number,
): boolean {
  return (
    command.path?.some(
      ({ name, args }) =>
        name === 'arc' &&
        nearlyEqual(args[0] ?? Number.NaN, center.x) &&
        nearlyEqual(args[1] ?? Number.NaN, center.y) &&
        nearlyEqual(args[2] ?? Number.NaN, radius),
    ) ?? false
  );
}

function drawsSegment(
  command: RecordedCommand,
  start: { readonly x: number; readonly y: number },
  end: { readonly x: number; readonly y: number },
): boolean {
  const [move, line] = command.path ?? [];

  return (
    command.path?.length === 2 &&
    move?.name === 'moveTo' &&
    line?.name === 'lineTo' &&
    nearlyEqual(move.args[0] ?? Number.NaN, start.x) &&
    nearlyEqual(move.args[1] ?? Number.NaN, start.y) &&
    nearlyEqual(line.args[0] ?? Number.NaN, end.x) &&
    nearlyEqual(line.args[1] ?? Number.NaN, end.y)
  );
}

function hasClosedDiamond(commands: readonly RecordedCommand[]): boolean {
  for (let index = 0; index <= commands.length - 5; index += 1) {
    const commandsAtIndex = commands.slice(index, index + 5);
    const [start, right, bottom, left, close] = commandsAtIndex;

    if (
      start?.name === 'moveTo' &&
      right?.name === 'lineTo' &&
      bottom?.name === 'lineTo' &&
      left?.name === 'lineTo' &&
      close?.name === 'lineTo' &&
      close.args[0] === start.args[0] &&
      close.args[1] === start.args[1] &&
      right.args[1] === left.args[1] &&
      bottom.args[0] === start.args[0]
    ) {
      return true;
    }
  }

  return false;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('field projection', () => {
  it('centers normalized coordinates and uses the shorter viewport edge', () => {
    const viewport = { width: 1000, height: 600 };

    expect(projectFieldPoint({ x: 0, y: 0 }, viewport)).toEqual({
      x: 500,
      y: 300,
    });
    expect(projectFieldPoint({ x: 1, y: -1 }, viewport)).toEqual({
      x: 752,
      y: 552,
    });
  });

  it('maps client coordinates back into the same field space', () => {
    const bounds = {
      left: 100,
      top: 50,
      width: 1000,
      height: 600,
    };

    expect(clientPointToFieldPoint(600, 350, bounds)).toEqual({ x: 0, y: 0 });
    expect(clientPointToFieldPoint(852, 98, bounds)).toEqual({ x: 1, y: 1 });
  });
});

describe('field substrate rendering', () => {
  it('keeps explicit steady Orbit command-identical to the legacy path', () => {
    const legacy = renderCommands();
    const explicitOrbit = renderCommands({
      substrate: { law: 'orbit', relations: [] },
    });

    expect(explicitOrbit).toEqual(legacy);
  });

  it('replaces the Orbit guide with a finite diamond in steady Lattice', () => {
    const commands = renderCommands({
      substrate: { law: 'lattice', relations: [] },
    });
    const orbitGuideRadii = [0.25, 0.5, 0.75, 1].map(
      (radius) => radius * 240 * 0.42,
    );
    const arcs = commands.filter(({ name }) => name === 'arc');

    expect(
      arcs.some(({ args }) =>
        orbitGuideRadii.some((radius) => args[2] === radius),
      ),
    ).toBe(false);
    expect(hasClosedDiamond(commands)).toBe(true);

    for (const { name, args } of commands) {
      if (['arc', 'moveTo', 'lineTo'].includes(name)) {
        expect(args.every((value) => Number.isFinite(value))).toBe(true);
      }
    }
  });

  it('draws five finite invariant lanes instead of Orbit guides in steady Braid', () => {
    const commands = renderCommands({
      substrate: { law: 'braid', relations: [] },
    });
    const orbitGuideRadii = [0.25, 0.5, 0.75, 1].map(
      (radius) => radius * 240 * 0.42,
    );
    const arcs = commands.filter(({ name }) => name === 'arc');
    const laneStartX = projectFieldPoint(
      { x: -0.9, y: 0 },
      { width: 320, height: 240 },
    ).x;
    const laneEndX = projectFieldPoint(
      { x: 0.9, y: 0 },
      { width: 320, height: 240 },
    ).x;

    expect(
      arcs.some(({ args }) =>
        orbitGuideRadii.some((radius) => args[2] === radius),
      ),
    ).toBe(false);

    for (const baseline of [-0.62, -0.31, 0, 0.31, 0.62]) {
      const y = projectFieldPoint(
        { x: 0, y: baseline },
        { width: 320, height: 240 },
      ).y;

      expect(
        hasSegment(commands, { x: laneStartX, y }, { x: laneEndX, y }),
      ).toBe(true);
    }

    for (const { name, args } of commands) {
      if (['arc', 'moveTo', 'lineTo'].includes(name)) {
        expect(args.every((value) => Number.isFinite(value))).toBe(true);
      }
    }
  });

  it('renders one source afterimage, a pointwise morph, and only valid mirrored relations', () => {
    const state = createField('renderer transition', 6);
    const sourceFixture = createField('renderer source', 6);
    const sourceFixtureParticle = sourceFixture.particles[0];

    if (sourceFixtureParticle === undefined) {
      throw new Error('Renderer source fixture requires one particle.');
    }

    const sourceParticle = {
      ...sourceFixtureParticle,
      x: -0.95,
      y: 0.85,
    };
    const sourceState = {
      ...sourceFixture,
      particles: [sourceParticle, ...sourceFixture.particles.slice(1)],
    };
    const transition = {
      from: 'orbit',
      to: 'lattice',
      progress: 0.5,
      sourceState,
    } as const;
    const baseOptions = {
      pointer: { x: 0.1, y: -0.2 },
      pulse: 0.6,
      substrate: {
        law: 'lattice',
        relations: [],
        transition,
      },
    } as const satisfies FieldRenderOptions;
    const withoutRelations = renderCommands(baseOptions, state);
    const orbitGuideRadii = [0.25, 0.5, 0.75, 1].map(
      (radius) => radius * 240 * 0.42,
    );
    const transitionGuideArcs = withoutRelations.filter(
      ({ name }) => name === 'arc',
    );
    const transitionAlphaValues = withoutRelations
      .filter(({ name }) => name === 'globalAlpha')
      .map(({ args }) => args[0]);
    const withRelations = renderCommands(
      {
        ...baseOptions,
        substrate: {
          ...baseOptions.substrate,
          relations: [
            { sourceId: 0, targetId: 1 },
            { sourceId: 999, targetId: 0 },
          ],
        },
      },
      state,
    );
    const steadyTarget = renderCommands(
      {
        pointer: baseOptions.pointer,
        pulse: baseOptions.pulse,
        substrate: { law: 'lattice', relations: [] },
      },
      state,
    );
    const relationSource = state.particles[0];
    const relationTarget = state.particles[1];

    if (relationSource === undefined || relationTarget === undefined) {
      throw new Error('Renderer transition fixture requires two particles.');
    }

    const viewport = { width: 320, height: 240 } as const;
    const projected = interpolateSubstrateSample(
      {
        point: { x: relationSource.x, y: relationSource.y },
        particle: relationSource,
        mirror: 1,
        particleCount: state.particles.length,
      },
      transition,
    );
    const expectedArc = projectFieldPoint(projected, viewport);
    const expectedSourceArc = projectFieldPoint(
      { x: sourceParticle.x, y: sourceParticle.y },
      viewport,
    );
    const expectedRelationSegments = ([1, -1] as const).map((mirror) => {
      const start = interpolateSubstrateSample(
        {
          point: {
            x: relationSource.x * mirror,
            y: relationSource.y,
          },
          particle: relationSource,
          mirror,
          particleCount: state.particles.length,
        },
        transition,
      );
      const end = interpolateSubstrateSample(
        {
          point: {
            x: relationTarget.x * mirror,
            y: relationTarget.y,
          },
          particle: relationTarget,
          mirror,
          particleCount: state.particles.length,
        },
        transition,
      );

      return {
        start: projectFieldPoint(start, viewport),
        end: projectFieldPoint(end, viewport),
      };
    });
    const morphArc = withoutRelations.find(
      ({ name, args }) =>
        name === 'arc' &&
        typeof args[0] === 'number' &&
        typeof args[1] === 'number' &&
        Math.abs(args[0] - expectedArc.x) < 1e-10 &&
        Math.abs(args[1] - expectedArc.y) < 1e-10,
    );
    const sourceAfterimageDraw = withoutRelations.find(
      (command) =>
        command.name === 'fill' &&
        command.state?.globalAlpha === 0.045 &&
        drawsArc(command, expectedSourceArc, 2.2),
    );
    const morphDraw = withoutRelations.find(
      (command) =>
        command.name === 'fill' &&
        command.state?.globalAlpha === 1 &&
        drawsArc(command, expectedArc, 2.2),
    );
    const finalInvariantDraw = withoutRelations
      .filter(({ name }) => name === 'fill')
      .at(-1);
    const wideRelationStyle = 'rgba(242, 107, 94, 0.12)';
    const narrowRelationStyle = 'rgba(242, 107, 94, 0.56)';
    const relationStrokes = withRelations.filter(
      ({ name, state: drawState }) =>
        name === 'stroke' &&
        (drawState?.strokeStyle === wideRelationStyle ||
          drawState?.strokeStyle === narrowRelationStyle),
    );

    expect(
      orbitGuideRadii.every((radius) =>
        transitionGuideArcs.some(({ args }) => args[2] === radius),
      ),
    ).toBe(true);
    expect(hasClosedDiamond(withoutRelations)).toBe(true);
    expect(transitionAlphaValues.slice(0, 3)).toEqual([0.5, 0.5, 0.045]);
    expect(sourceAfterimageDraw).toBeDefined();
    expect(morphArc).toBeDefined();
    expect(morphDraw).toBeDefined();
    expect(finalInvariantDraw?.state?.globalAlpha).toBe(1);
    expect(
      finalInvariantDraw === undefined
        ? false
        : drawsArc(
            finalInvariantDraw,
            { x: viewport.width / 2 + 0.5, y: viewport.height / 2 },
            2.75,
          ),
    ).toBe(true);
    expect(
      commandCount(withoutRelations, 'fill') -
        commandCount(steadyTarget, 'fill'),
    ).toBe(6);
    expect(relationStrokes).toHaveLength(4);

    for (const { start, end } of expectedRelationSegments) {
      const mirroredStrokes = relationStrokes.filter((command) =>
        drawsSegment(command, start, end),
      );

      expect(
        mirroredStrokes.map(({ state: drawState }) => ({
          globalAlpha: drawState?.globalAlpha,
          lineDash: drawState?.lineDash,
          lineWidth: drawState?.lineWidth,
          strokeStyle: drawState?.strokeStyle,
        })),
      ).toEqual([
        {
          globalAlpha: 1,
          lineDash: [],
          lineWidth: 5,
          strokeStyle: wideRelationStyle,
        },
        {
          globalAlpha: 1,
          lineDash: [],
          lineWidth: 1,
          strokeStyle: narrowRelationStyle,
        },
      ]);
    }

    expect(
      commandCount(withRelations, 'stroke') -
        commandCount(withoutRelations, 'stroke'),
    ).toBe(4);
  });

  it('draws pulse before the final invariant-axis mark without canvas effects', () => {
    const commands = renderCommands({
      pointer: { x: 0.2, y: -0.1 },
      pulse: 0.6,
      substrate: {
        law: 'braid',
        relations: [{ sourceId: 0, targetId: 1 }],
        transition: {
          from: 'lattice',
          to: 'braid',
          progress: 0.5,
          sourceState: createField('renderer source', 6),
        },
      },
    });
    const arcs = commands
      .map((command, index) => ({ ...command, index }))
      .filter(({ name }) => name === 'arc');
    const pulseArc = arcs.find(
      ({ args }) =>
        typeof args[2] === 'number' &&
        Math.abs(args[2] - 100.8 * 0.216) < 1e-10,
    );
    const finalArc = arcs.at(-1);

    expect(pulseArc).toBeDefined();
    expect(finalArc?.args[2]).toBe(2.75);
    expect(pulseArc?.index).toBeLessThan(finalArc?.index ?? 0);
    expect(commands.some(({ name }) => name === 'filter')).toBe(false);
    expect(commands.some(({ name }) => name === 'shadowBlur')).toBe(false);
  });
});
