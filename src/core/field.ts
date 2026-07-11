import { createRandom } from './random';

const DEFAULT_PARTICLE_COUNT = 160;
const INVARIANT_COUNT = 5;
const MAX_DELTA_TIME = 1 / 30;
const MAX_POINTER_STRENGTH = 1;
const MAX_POSITION = 2;
const MAX_SPEED = 1.5;
const ORBIT_DRIVE = 0.18;
const POINTER_ACCELERATION = 1.2;
const POINTER_RANGE_SQUARED = 0.36;
const RADIAL_SPRING = 2.4;
const VELOCITY_DAMPING = 0.7;
const TAU = Math.PI * 2;

export interface FieldParticle {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly orbitRadius: number;
  readonly phase: number;
  readonly invariant: number;
}

export interface FieldState {
  readonly seed: string;
  readonly elapsed: number;
  readonly particles: readonly FieldParticle[];
}

export interface FieldPointer {
  readonly x: number;
  readonly y: number;
  readonly strength: number;
}

export interface FieldInput {
  readonly deltaTime: number;
  readonly pointer?: FieldPointer;
}

export interface FieldMetrics {
  readonly particleCount: number;
  readonly kineticEnergy: number;
  readonly meanRadius: number;
  readonly coherence: number;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function finiteDeltaTime(deltaTime: number): number {
  return Number.isFinite(deltaTime) ? clamp(deltaTime, 0, MAX_DELTA_TIME) : 0;
}

function finitePointer(
  pointer: FieldPointer | undefined,
): FieldPointer | undefined {
  if (
    pointer === undefined ||
    !Number.isFinite(pointer.x) ||
    !Number.isFinite(pointer.y)
  ) {
    return undefined;
  }

  return {
    x: pointer.x,
    y: pointer.y,
    strength: Number.isFinite(pointer.strength)
      ? clamp(pointer.strength, -MAX_POINTER_STRENGTH, MAX_POINTER_STRENGTH)
      : 0,
  };
}

function normalizedParticleCount(count: number): number {
  return Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
}

export function createField(
  seed: string,
  count = DEFAULT_PARTICLE_COUNT,
): FieldState {
  const random = createRandom(seed);
  const particleCount = normalizedParticleCount(count);
  const particles = Array.from({ length: particleCount }, (_, id) => {
    const phase = random() * TAU;
    const orbitRadius = 0.2 + random() * 0.7;
    const speed = 0.08 + random() * 0.12;
    const direction = id % 2 === 0 ? 1 : -1;

    return {
      id,
      x: Math.cos(phase) * orbitRadius,
      y: Math.sin(phase) * orbitRadius,
      vx: -Math.sin(phase) * speed * direction,
      vy: Math.cos(phase) * speed * direction,
      orbitRadius,
      phase,
      invariant: id % INVARIANT_COUNT,
    };
  });

  return {
    seed,
    elapsed: 0,
    particles,
  };
}

export function stepField(state: FieldState, input: FieldInput): FieldState {
  const deltaTime = finiteDeltaTime(input.deltaTime);
  const pointer = finitePointer(input.pointer);
  const damping = Math.exp(-VELOCITY_DAMPING * deltaTime);

  const particles = state.particles.map((particle) => {
    const radius = Math.hypot(particle.x, particle.y);
    const radialX =
      radius > Number.EPSILON ? particle.x / radius : Math.cos(particle.phase);
    const radialY =
      radius > Number.EPSILON ? particle.y / radius : Math.sin(particle.phase);
    const radialError = radius - particle.orbitRadius;
    const direction = particle.id % 2 === 0 ? 1 : -1;

    let accelerationX = -radialX * radialError * RADIAL_SPRING;
    let accelerationY = -radialY * radialError * RADIAL_SPRING;

    accelerationX += -radialY * ORBIT_DRIVE * direction;
    accelerationY += radialX * ORBIT_DRIVE * direction;

    if (pointer !== undefined && pointer.strength !== 0) {
      const offsetX = particle.x - pointer.x;
      const offsetY = particle.y - pointer.y;
      const distanceSquared = offsetX * offsetX + offsetY * offsetY;
      const distance = Math.sqrt(distanceSquared);
      const pointerX = distance > Number.EPSILON ? offsetX / distance : radialX;
      const pointerY = distance > Number.EPSILON ? offsetY / distance : radialY;
      const influence = Math.exp(-distanceSquared / POINTER_RANGE_SQUARED);
      const force = pointer.strength * POINTER_ACCELERATION * influence;

      accelerationX += pointerX * force;
      accelerationY += pointerY * force;
    }

    let vx = (particle.vx + accelerationX * deltaTime) * damping;
    let vy = (particle.vy + accelerationY * deltaTime) * damping;
    const speed = Math.hypot(vx, vy);
    const speedScale = speed > MAX_SPEED ? MAX_SPEED / speed : 1;

    vx *= speedScale;
    vy *= speedScale;

    return {
      ...particle,
      x: clamp(particle.x + vx * deltaTime, -MAX_POSITION, MAX_POSITION),
      y: clamp(particle.y + vy * deltaTime, -MAX_POSITION, MAX_POSITION),
      vx,
      vy,
      phase: (particle.phase + direction * deltaTime) % TAU,
    };
  });

  return {
    seed: state.seed,
    elapsed: state.elapsed + deltaTime,
    particles,
  };
}

export function measureField(state: FieldState): FieldMetrics {
  if (state.particles.length === 0) {
    return {
      particleCount: 0,
      kineticEnergy: 0,
      meanRadius: 0,
      coherence: 1,
    };
  }

  let kineticEnergy = 0;
  let radiusTotal = 0;
  let relativeErrorTotal = 0;

  for (const particle of state.particles) {
    const radius = Math.hypot(particle.x, particle.y);

    kineticEnergy +=
      (particle.vx * particle.vx + particle.vy * particle.vy) / 2;
    radiusTotal += radius;
    relativeErrorTotal +=
      Math.abs(radius - particle.orbitRadius) / particle.orbitRadius;
  }

  const particleCount = state.particles.length;

  return {
    particleCount,
    kineticEnergy: kineticEnergy / particleCount,
    meanRadius: radiusTotal / particleCount,
    coherence: clamp(1 - relativeErrorTotal / particleCount, 0, 1),
  };
}
