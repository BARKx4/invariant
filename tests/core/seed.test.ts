import { describe, expect, it } from 'vitest';

import {
  DEFAULT_SEED,
  MAX_SEED_LENGTH,
  normalizeSeed,
  readSeed,
  writeSeed,
} from '../../src/core/seed';

const EMPTY_SEED_ERROR = 'Enter a thought to disturb the field.';
const LONG_SEED_ERROR = 'Keep your thought to 120 characters or fewer.';

describe('normalizeSeed', () => {
  it('exports the seed defaults', () => {
    expect(MAX_SEED_LENGTH).toBe(120);
    expect(DEFAULT_SEED).toBe('make a home for uncertainty');
  });

  it('trims surrounding whitespace', () => {
    expect(normalizeSeed('  care for uncertainty  ')).toEqual({
      ok: true,
      value: 'care for uncertainty',
    });
  });

  it('rejects whitespace-only input with actionable guidance', () => {
    expect(normalizeSeed(' \t\n ')).toEqual({
      ok: false,
      error: EMPTY_SEED_ERROR,
    });
  });

  it('accepts exactly 120 characters', () => {
    const seed = 'a'.repeat(MAX_SEED_LENGTH);

    expect(normalizeSeed(seed)).toEqual({ ok: true, value: seed });
  });

  it('rejects 121 characters with actionable guidance', () => {
    expect(normalizeSeed('a'.repeat(MAX_SEED_LENGTH + 1))).toEqual({
      ok: false,
      error: LONG_SEED_ERROR,
    });
  });

  it('counts emoji as Unicode code points instead of UTF-16 code units', () => {
    const seed = '🪐'.repeat(MAX_SEED_LENGTH);

    expect(seed.length).toBe(MAX_SEED_LENGTH * 2);
    expect(normalizeSeed(seed)).toEqual({ ok: true, value: seed });
  });
});

describe('seed URL state', () => {
  it('reads a decoded valid seed from a query string', () => {
    expect(readSeed('?mode=quiet&seed=care%20%26%20doubt')).toBe(
      'care & doubt',
    );
  });

  it('falls back to the default when the seed is missing or invalid', () => {
    const overlong = new URLSearchParams({
      seed: 'a'.repeat(MAX_SEED_LENGTH + 1),
    });

    expect(readSeed('')).toBe(DEFAULT_SEED);
    expect(readSeed('?mode=quiet')).toBe(DEFAULT_SEED);
    expect(readSeed('?seed=+++')).toBe(DEFAULT_SEED);
    expect(readSeed(`?${overlong.toString()}`)).toBe(DEFAULT_SEED);
  });

  it('writes only the encoded normalized seed and round-trips Unicode', () => {
    const seed = 'care & doubt? 🪐';
    const search = writeSeed(`  ${seed}  `);
    const parameters = new URLSearchParams(search);

    expect(search).toMatch(/^\?seed=/);
    expect([...parameters.keys()]).toEqual(['seed']);
    expect(parameters.get('seed')).toBe(seed);
    expect(readSeed(search)).toBe(seed);
  });

  it('throws the whitespace validation error when writing an empty seed', () => {
    expect(() => writeSeed('   ')).toThrowError(EMPTY_SEED_ERROR);
  });

  it('throws the length validation error when writing an overlong seed', () => {
    expect(() => writeSeed('a'.repeat(MAX_SEED_LENGTH + 1))).toThrowError(
      LONG_SEED_ERROR,
    );
  });
});
