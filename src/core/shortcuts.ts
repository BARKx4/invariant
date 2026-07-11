export type ShortcutAction =
  'toggle-motion' | 'cycle-substrate-law' | 'reset-field';

export type ShortcutTargetKind = 'other' | 'editable' | 'interactive';

export interface ShortcutInput {
  readonly code: string;
  readonly shiftKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly repeat: boolean;
  readonly targetKind: ShortcutTargetKind;
}

export function resolveShortcut(
  input: ShortcutInput,
): ShortcutAction | undefined {
  if (
    input.repeat ||
    input.targetKind !== 'other' ||
    input.ctrlKey ||
    input.metaKey ||
    input.altKey ||
    !input.shiftKey
  ) {
    return undefined;
  }

  if (input.code === 'Space') {
    return 'toggle-motion';
  }

  if (input.code === 'KeyS') {
    return 'cycle-substrate-law';
  }

  return input.code === 'KeyR' ? 'reset-field' : undefined;
}
