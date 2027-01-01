export const TOUCH_SHORTCUTS = ['melee', 'grenade', 'grapple'] as const;
export type TouchShortcut = (typeof TOUCH_SHORTCUTS)[number];

export function isTouchShortcut(value: unknown): value is TouchShortcut {
  return TOUCH_SHORTCUTS.some((action) => action === value);
}

export function normalizeTouchShortcut(value: unknown): TouchShortcut {
  return isTouchShortcut(value) ? value : 'grenade';
}
