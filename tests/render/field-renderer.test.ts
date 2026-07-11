import { describe, expect, it } from 'vitest';

import {
  clientPointToFieldPoint,
  projectFieldPoint,
} from '../../src/render/field-renderer';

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
