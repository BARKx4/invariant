import type { FieldState } from './field';
import { createRandom } from './random';

export const SUBSTRATE_LAWS = ['orbit', 'lattice', 'braid'] as const;
export const SUBSTRATE_TRANSITION_MS = 1_400;
export type SubstrateLaw = (typeof SUBSTRATE_LAWS)[number];

export interface FieldRelation {
  readonly sourceId: number;
  readonly targetId: number;
}

export interface SubstrateTransition {
  readonly from: SubstrateLaw;
  readonly to: SubstrateLaw;
  readonly progress: number;
}

export function nextSubstrateLaw(law: SubstrateLaw): SubstrateLaw {
  switch (law) {
    case 'orbit':
      return 'lattice';
    case 'lattice':
      return 'braid';
    case 'braid':
      return 'orbit';
  }
}

export function measureSubstrateTransition(
  startedAt: number,
  now: number,
): number {
  if (!Number.isFinite(startedAt) || !Number.isFinite(now)) {
    return 0;
  }

  const progress = (now - startedAt) / SUBSTRATE_TRANSITION_MS;
  return Math.min(1, Math.max(0, progress));
}

function isValidParticleId(id: number): boolean {
  return Number.isSafeInteger(id) && id >= 0;
}

function shuffle(ids: number[], random: () => number): void {
  for (let index = ids.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    const current = ids[index] as number;

    ids[index] = ids[swapIndex] as number;
    ids[swapIndex] = current;
  }
}

export function createFieldRelations(
  state: Pick<FieldState, 'seed' | 'particles'>,
): readonly FieldRelation[] {
  const random = createRandom(
    JSON.stringify(['recurrence-relations-v1', state.seed]),
  );
  const groups = Array.from({ length: 5 }, () => [] as number[]);
  const seenParticleIds = new Set<number>();

  for (const particle of state.particles) {
    if (
      isValidParticleId(particle.id) &&
      Number.isInteger(particle.invariant) &&
      particle.invariant >= 0 &&
      particle.invariant < groups.length &&
      !seenParticleIds.has(particle.id)
    ) {
      seenParticleIds.add(particle.id);
      groups[particle.invariant]?.push(particle.id);
    }
  }

  for (const group of groups) {
    shuffle(group, random);
  }

  const selectedIds: number[] = [];

  for (let round = 0; round < 2; round += 1) {
    for (const group of groups) {
      const id = group[round];

      if (id !== undefined) {
        selectedIds.push(id);
      }
    }
  }

  if (selectedIds.length < 2) {
    return [];
  }

  if (selectedIds.length === 2) {
    return [
      {
        sourceId: selectedIds[0] as number,
        targetId: selectedIds[1] as number,
      },
    ];
  }

  return selectedIds.map((sourceId, index) => ({
    sourceId,
    targetId: selectedIds[(index + 1) % selectedIds.length] as number,
  }));
}
