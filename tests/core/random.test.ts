import { describe, expect, it } from 'vitest';

import { createRandom } from '../../src/core/random';

function take(random: () => number, count: number): number[] {
  return Array.from({ length: count }, () => random());
}

describe('createRandom', () => {
  it('produces identical sequences for identical seeds', () => {
    expect(take(createRandom('curiosity'), 12)).toEqual(
      take(createRandom('curiosity'), 12),
    );
  });

  it('produces divergent sequences for distinct seeds', () => {
    expect(take(createRandom('curiosity'), 12)).not.toEqual(
      take(createRandom('care'), 12),
    );
  });

  it('pins the public golden vector for the default phrase', () => {
    expect(take(createRandom('make a home for uncertainty'), 8)).toEqual([
      0.27221327438019216, 0.21042537549510598, 0.7473341992590576,
      0.006346801295876503, 0.043933683540672064, 0.947253979742527,
      0.19326235074549913, 0.2621549672912806,
    ]);
  });
});
