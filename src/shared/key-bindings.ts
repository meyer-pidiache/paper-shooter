export const KEY_BINDING_ACTIONS = [
  'forward',
  'back',
  'left',
  'right',
  'jump',
  'sprint',
  'crouch',
  'dash',
  'fire',
  'aim',
  'grapple',
  'melee',
  'reload',
  'grenade',
  'slot1',
  'slot2',
  'slot3',
  'slot4',
  'pause',
  'confirm',
  'score',
  'music',
  'emote',
  'equipShield',
] as const;

export type KeyBindingAction = (typeof KEY_BINDING_ACTIONS)[number];
export type BindingDevice = 'key' | 'mouse';
export interface ActionBindings {
  keys: string[];
  mouse: number[];
}
export type KeyBindings = Record<KeyBindingAction, ActionBindings>;

export const KEY_BINDING_LABELS: Record<KeyBindingAction, string> = {
  forward: 'Move forward',
  back: 'Move backward',
  left: 'Move left',
  right: 'Move right',
  jump: 'Jump',
  sprint: 'Sprint',
  crouch: 'Crouch / slide / air dash',
  dash: 'Air dash / dash slash',
  fire: 'Fire / slash / raise shield',
  aim: 'Aim / block',
  grapple: 'Grapple',
  melee: 'Quick katana slash',
  reload: 'Reload',
  grenade: 'Grenade',
  slot1: 'Rifle',
  slot2: 'Shotgun',
  slot3: 'Sniper',
  slot4: 'Katana',
  pause: 'Pause / menu',
  confirm: 'Confirm',
  score: 'Scoreboard',
  music: 'Music',
  emote: 'Emote wheel',
  equipShield: 'Equip shield',
};

export const DEFAULT_KEY_BINDINGS: Readonly<KeyBindings> = {
  forward: { keys: ['KeyW', 'ArrowUp'], mouse: [] },
  back: { keys: ['KeyS', 'ArrowDown'], mouse: [] },
  left: { keys: ['KeyA', 'ArrowLeft'], mouse: [] },
  right: { keys: ['KeyD', 'ArrowRight'], mouse: [] },
  jump: { keys: ['Space'], mouse: [] },
  sprint: { keys: ['ShiftLeft', 'ShiftRight'], mouse: [] },
  crouch: { keys: ['ControlLeft', 'KeyC'], mouse: [] },
  dash: { keys: ['KeyX', 'AltLeft'], mouse: [] },
  fire: { keys: [], mouse: [0] },
  aim: { keys: [], mouse: [2] },
  grapple: { keys: ['KeyQ'], mouse: [1, 3] },
  melee: { keys: ['KeyF', 'KeyV'], mouse: [4] },
  reload: { keys: ['KeyR'], mouse: [] },
  grenade: { keys: ['KeyG'], mouse: [] },
  slot1: { keys: ['Digit1'], mouse: [] },
  slot2: { keys: ['Digit2'], mouse: [] },
  slot3: { keys: ['Digit3'], mouse: [] },
  slot4: { keys: ['Digit4'], mouse: [] },
  pause: { keys: ['Escape', 'KeyP'], mouse: [] },
  confirm: { keys: ['Enter'], mouse: [] },
  score: { keys: ['Tab'], mouse: [] },
  music: { keys: ['KeyM'], mouse: [] },
  emote: { keys: ['KeyE'], mouse: [] },
  equipShield: { keys: ['Digit5'], mouse: [] },
};

export function cloneKeyBindings(
  bindings: Readonly<KeyBindings> = DEFAULT_KEY_BINDINGS,
): KeyBindings {
  return Object.fromEntries(
    KEY_BINDING_ACTIONS.map((action) => [
      action,
      { keys: [...bindings[action].keys], mouse: [...bindings[action].mouse] },
    ]),
  ) as KeyBindings;
}

function validKeyCode(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z][A-Za-z0-9]{0,23}$/.test(value);
}

function validList<T>(
  value: unknown,
  isValid: (item: unknown) => item is T,
  limit: number,
): T[] | null {
  if (!Array.isArray(value) || value.length > limit || !value.every(isValid)) return null;
  return [...new Set(value)];
}

const KEY_LIMIT = 4;
// A migrated Katana binding can contain both legacy slots' full key lists.
const KATANA_KEY_LIMIT = 2 * KEY_LIMIT;
const MOUSE_LIMIT = 5;
const LEGACY_EMOTE_KEYS = ['KeyH'];

function bindingLists(raw: unknown, keyLimit = KEY_LIMIT) {
  const entry =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  return {
    keys: validList(entry?.keys, validKeyCode, keyLimit),
    mouse: validList(
      entry?.mouse,
      (button): button is number =>
        Number.isInteger(button) && Number(button) >= 0 && Number(button) <= 4,
      MOUSE_LIMIT,
    ),
  };
}

/** Validate stored bindings as a whole so corrupted/conflicting data falls back safely. */
export function normalizeKeyBindings(value: unknown): KeyBindings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return cloneKeyBindings();
  const source = value as Record<string, unknown>;
  const result = {} as KeyBindings;
  const occupiedKeys = new Set<string>();
  const occupiedMouse = new Set<number>();
  for (const action of KEY_BINDING_ACTIONS) {
    if (action === 'emote' && source[action] === undefined) {
      const fallback = [...DEFAULT_KEY_BINDINGS.emote.keys, ...LEGACY_EMOTE_KEYS].find(
        (code) => !occupiedKeys.has(code),
      );
      result.emote = { keys: fallback ? [fallback] : [], mouse: [] };
      if (fallback) occupiedKeys.add(fallback);
      continue;
    }
    if (action === 'equipShield' && source[action] === undefined) continue;
    const { keys, mouse } = bindingLists(
      source[action],
      action === 'slot4' ? KATANA_KEY_LIMIT : KEY_LIMIT,
    );
    if (!keys || !mouse) return cloneKeyBindings();
    if (
      keys.some((code) => occupiedKeys.has(code)) ||
      mouse.some((button) => occupiedMouse.has(button))
    )
      return cloneKeyBindings();
    result[action] = { keys, mouse };
    for (const code of keys) occupiedKeys.add(code);
    for (const button of mouse) occupiedMouse.add(button);
  }
  // Old slot 5 selected the katana. Keep compatible aliases after validating all live actions.
  const legacy = bindingLists(source.slot5);
  const katana = result.slot4;
  // A cleared fourth slot should not pick up the old default, but keep custom aliases.
  const keyboardWasCleared = katana.keys.length === 0;
  if (legacy.keys)
    katana.keys.push(
      ...legacy.keys
        .filter((code) => !occupiedKeys.has(code) && !(keyboardWasCleared && code === 'Digit5'))
        .slice(0, KATANA_KEY_LIMIT - katana.keys.length),
    );
  if (legacy.mouse)
    katana.mouse.push(...legacy.mouse.filter((button) => !occupiedMouse.has(button)));
  const shield = result.equipShield;
  // Move only the old default pair. A custom assignment keeps priority over slot numbers.
  if (
    katana.keys.length === 2 &&
    katana.keys.includes('Digit4') &&
    katana.keys.includes('Digit5') &&
    !katana.mouse.length &&
    (!shield || (shield.keys.length === 1 && shield.keys[0] === 'Digit6' && !shield.mouse.length))
  ) {
    katana.keys = ['Digit4'];
    result.equipShield = { keys: ['Digit5'], mouse: [] };
  } else if (!shield) {
    const key = [...DEFAULT_KEY_BINDINGS.equipShield.keys, 'Digit6'].find(
      (code) => !occupiedKeys.has(code) && !katana.keys.includes(code),
    );
    result.equipShield = { keys: key ? [key] : [], mouse: [] };
  }
  return result;
}

export function bindingLabel(action: KeyBindingAction, bindings: Readonly<KeyBindings>): string {
  const entry = bindings[action];
  const labels = [...entry.keys.map(keyCodeLabel), ...entry.mouse.map(mouseButtonLabel)];
  return labels.length ? labels.join(' / ') : 'unassigned';
}

export function focusBindingLabel(key: (action: 'aim' | 'fire' | 'dash') => string): string {
  const aim = key('aim');
  const fire = key('fire');
  const dash = key('dash');
  const combo = aim !== 'unassigned' && fire !== 'unassigned' ? `${aim} + ${fire}` : '';
  return [combo, dash === 'unassigned' ? '' : dash].filter(Boolean).join(' or ') || 'unassigned';
}

export function keyCodeLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Arrow'))
    return { Up: '↑', Down: '↓', Left: '←', Right: '→' }[code.slice(5)] ?? code;
  if (code === 'Space') return 'Space';
  if (code.startsWith('Shift')) return 'Shift';
  if (code.startsWith('Control')) return 'Ctrl';
  if (code.startsWith('Alt')) return 'Alt';
  if (code === 'Escape') return 'Esc';
  if (code === 'Enter') return 'Enter';
  return code;
}

export function mouseButtonLabel(button: number): string {
  return ['LMB', 'MMB', 'RMB', 'Mouse 4', 'Mouse 5'][button] ?? `Mouse ${button + 1}`;
}
