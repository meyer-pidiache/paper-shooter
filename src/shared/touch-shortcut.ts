export const TOUCH_SHORTCUTS = ['melee', 'grenade', 'grapple'] as const;
export type TouchShortcut = (typeof TOUCH_SHORTCUTS)[number];
export const DEFAULT_TOUCH_SHORTCUT: TouchShortcut = 'grapple';

export function isTouchShortcut(value: unknown): value is TouchShortcut {
  return TOUCH_SHORTCUTS.some((action) => action === value);
}

export function normalizeTouchShortcut(value: unknown): TouchShortcut {
  return isTouchShortcut(value) ? value : DEFAULT_TOUCH_SHORTCUT;
}
