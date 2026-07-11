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
}

class RecordingContext {
  readonly commands: RecordedCommand[] = [];
  private fillStyleValue: unknown = '';
  private globalAlphaValue = 1;
  private lineWidthValue = 1;
  private strokeStyleValue: unknown = '';

  private record(name: string, ...args: readonly unknown[]): void {
    this.commands.push({ name, args });
  }

  get fillStyle(): unknown {
    return this.fillStyleValue;
  }

  set fillStyle(value: unknown) {
    this.fillStyleValue = value;
    this.record('fillStyle', value);
  }

  get strokeStyle(): unknown {
    return this.strokeStyleValue;
  }

  set strokeStyle(value: unknown) {
    this.strokeStyleValue = value;
    this.record('strokeStyle', value);
  }

  get lineWidth(): number {
    return this.lineWidthValue;
  }

  set lineWidth(value: number) {
    this.lineWidthValue = value;
    this.record('lineWidth', value);
  }

  get globalAlpha(): number {
    return this.globalAlphaValue;
  }

  set globalAlpha(value: number) {
    this.globalAlphaValue = value;
    this.record('globalAlpha', value);
  }

  set filter(value: unknown) {
    this.record('filter', value);
  }

  set shadowBlur(value: number) {
    this.record('shadowBlur', value);
  }

  save(): void {
    this.record('save');
  }

  restore(): void {
    this.record('restore');
  }

  setTransform(...args: readonly number[]): void {
    this.record('setTransform', ...args);
  }

  fillRect(...args: readonly number[]): void {
    this.record('fillRect', ...args);
  }

  beginPath(): void {
    this.record('beginPath');
  }

  arc(...args: readonly number[]): void {
    this.record('arc', ...args);
  }

  stroke(): void {
    this.record('stroke');
  }

  fill(): void {
    this.record('fill');
  }

  setLineDash(segments: readonly number[]): void {
    this.record('setLineDash', ...segments);
  }

  moveTo(...args: readonly number[]): void {
    this.record('moveTo', ...args);
  }

  lineTo(...args: readonly number[]): void {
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
    const sourceState = createField('renderer source', 6);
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
    const particle = state.particles[0];

    if (particle === undefined) {
      throw new Error('Renderer transition fixture requires one particle.');
    }

    const projected = interpolateSubstrateSample(
      {
        point: { x: particle.x, y: particle.y },
        particle,
        mirror: 1,
        particleCount: state.particles.length,
      },
      transition,
    );
    const expectedArc = projectFieldPoint(projected, {
      width: 320,
      height: 240,
    });
    const morphArc = withoutRelations.find(
      ({ name, args }) =>
        name === 'arc' &&
        typeof args[0] === 'number' &&
        typeof args[1] === 'number' &&
        Math.abs(args[0] - expectedArc.x) < 1e-10 &&
        Math.abs(args[1] - expectedArc.y) < 1e-10,
    );

    expect(
      orbitGuideRadii.every((radius) =>
        transitionGuideArcs.some(({ args }) => args[2] === radius),
      ),
    ).toBe(true);
    expect(hasClosedDiamond(withoutRelations)).toBe(true);
    expect(transitionAlphaValues.slice(0, 3)).toEqual([0.5, 0.5, 0.045]);
    expect(morphArc).toBeDefined();
    expect(
      commandCount(withoutRelations, 'fill') -
        commandCount(steadyTarget, 'fill'),
    ).toBe(6);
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
