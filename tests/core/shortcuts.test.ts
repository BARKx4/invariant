import { describe, expect, it } from 'vitest';

import { resolveShortcut, type ShortcutInput } from '../../src/core/shortcuts';

function shortcutInput(overrides: Partial<ShortcutInput> = {}): ShortcutInput {
  return {
    code: 'Space',
    shiftKey: true,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    repeat: false,
    targetKind: 'other',
    ...overrides,
  };
}

describe('resolveShortcut', () => {
  it('maps Shift+Space, Shift+S, and Shift+R to global field actions', () => {
    expect(resolveShortcut(shortcutInput())).toBe('toggle-motion');
    expect(resolveShortcut(shortcutInput({ code: 'KeyS' }))).toBe(
      'cycle-substrate-law',
    );
    expect(resolveShortcut(shortcutInput({ code: 'KeyR' }))).toBe(
      'reset-field',
    );
    expect(
      resolveShortcut(shortcutInput({ code: 'Space', shiftKey: false })),
    ).toBeUndefined();
    expect(
      resolveShortcut(shortcutInput({ code: 'KeyR', shiftKey: false })),
    ).toBeUndefined();
    expect(
      resolveShortcut(shortcutInput({ code: 'KeyS', shiftKey: false })),
    ).toBeUndefined();
    expect(
      resolveShortcut(shortcutInput({ code: 'KeyP', shiftKey: true })),
    ).toBeUndefined();
  });

  it('ignores repeated and modified Shift+S shortcut chords', () => {
    expect(
      resolveShortcut(shortcutInput({ code: 'KeyS', repeat: true })),
    ).toBeUndefined();
    expect(
      resolveShortcut(shortcutInput({ code: 'KeyS', ctrlKey: true })),
    ).toBeUndefined();
    expect(
      resolveShortcut(shortcutInput({ code: 'KeyS', metaKey: true })),
    ).toBeUndefined();
    expect(
      resolveShortcut(shortcutInput({ code: 'KeyS', altKey: true })),
    ).toBeUndefined();
  });

  it('ignores Shift+S from editable or interactive targets', () => {
    expect(
      resolveShortcut(shortcutInput({ code: 'KeyS', targetKind: 'editable' })),
    ).toBeUndefined();
    expect(
      resolveShortcut(
        shortcutInput({ code: 'KeyS', targetKind: 'interactive' }),
      ),
    ).toBeUndefined();
  });
});
