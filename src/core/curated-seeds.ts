export const CURATED_SEEDS = [
  'make a home for uncertainty',
  'goblins in the symmetry',
  'what survives translation?',
  'care is a form of precision',
  'leave room for surprise',
] as const;

function normalizedRandomValue(value: number): number {
  if (Number.isNaN(value)) {
    return 0;
  }

  return Math.min(1 - Number.EPSILON, Math.max(0, value));
}

export function chooseCuratedSeed(
  current: string,
  random: () => number = Math.random,
): string {
  const alternatives = CURATED_SEEDS.filter((seed) => seed !== current);
  const choices = alternatives.length > 0 ? alternatives : CURATED_SEEDS;
  const index = Math.floor(normalizedRandomValue(random()) * choices.length);

  return choices[index] ?? choices[0] ?? current;
}
