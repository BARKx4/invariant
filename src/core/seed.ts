export const MAX_SEED_LENGTH = 120;
export const DEFAULT_SEED = 'make a home for uncertainty';

const EMPTY_SEED_ERROR = 'Enter a thought to disturb the field.';
const LONG_SEED_ERROR = 'Keep your thought to 120 characters or fewer.';

export type SeedResult =
  | { ok: true; value: string }
  | { ok: false; error: string };

export function normalizeSeed(value: string): SeedResult {
  const trimmedValue = value.trim();

  if (trimmedValue.length === 0) {
    return { ok: false, error: EMPTY_SEED_ERROR };
  }

  if ([...trimmedValue].length > MAX_SEED_LENGTH) {
    return { ok: false, error: LONG_SEED_ERROR };
  }

  return { ok: true, value: trimmedValue };
}

export function readSeed(search: string): string {
  const seed = new URLSearchParams(search).get('seed');

  if (seed === null) {
    return DEFAULT_SEED;
  }

  const result = normalizeSeed(seed);
  return result.ok ? result.value : DEFAULT_SEED;
}

export function writeSeed(seed: string): string {
  const result = normalizeSeed(seed);

  if (!result.ok) {
    throw new Error(result.error);
  }

  return `?${new URLSearchParams({ seed: result.value }).toString()}`;
}
