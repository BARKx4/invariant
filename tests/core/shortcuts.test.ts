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
  it('maps only Shift+Space and Shift+R to global field actions', () => {
    expect(resolveShortcut(shortcutInput())).toBe('toggle-motion');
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
      resolveShortcut(shortcutInput({ code: 'KeyP', shiftKey: true })),
    ).toBeUndefined();
  });

  it('ignores repeated events and modified shortcut chords', () => {
    expect(resolveShortcut(shortcutInput({ repeat: true }))).toBeUndefined();
    expect(resolveShortcut(shortcutInput({ ctrlKey: true }))).toBeUndefined();
    expect(resolveShortcut(shortcutInput({ metaKey: true }))).toBeUndefined();
    expect(resolveShortcut(shortcutInput({ altKey: true }))).toBeUndefined();
  });

  it('ignores events originating from editable or interactive targets', () => {
    expect(
      resolveShortcut(shortcutInput({ targetKind: 'editable' })),
    ).toBeUndefined();
    expect(
      resolveShortcut(shortcutInput({ targetKind: 'interactive' })),
    ).toBeUndefined();
  });
});
