export type EmoteId = 'wave' | 'floss' | 'take-the-l' | 'default-dance' | 'orange-justice' | 'dab';

export interface EmoteDefinition {
  readonly code: number;
  readonly id: EmoteId;
  readonly label: string;
  readonly subtitle: string;
  readonly loop: boolean;
  readonly duration: number;
}

export const EMOTES: readonly EmoteDefinition[] = [
  { code: 1, id: 'wave', label: 'WAVE', subtitle: 'Say hello', loop: false, duration: 2.4 },
  { code: 2, id: 'floss', label: 'FLOSS', subtitle: 'Classic swing', loop: true, duration: 0 },
  {
    code: 3,
    id: 'take-the-l',
    label: 'TAKE THE L',
    subtitle: 'Hop & taunt',
    loop: true,
    duration: 0,
  },
  {
    code: 4,
    id: 'default-dance',
    label: 'DEFAULT',
    subtitle: 'Dance moves',
    loop: true,
    duration: 0,
  },
  {
    code: 5,
    id: 'orange-justice',
    label: 'GROOVE',
    subtitle: 'High energy',
    loop: true,
    duration: 0,
  },
  { code: 6, id: 'dab', label: 'DAB', subtitle: 'Victory pose', loop: false, duration: 1.8 },
] as const;

export type EmotePreference = EmoteId | 'wheel';

export function normalizeEmote(value: string | null): EmotePreference {
  return value === 'wheel' ? value : (EMOTES.find(({ id }) => id === value)?.id ?? 'wave');
}

export const EMOTE_FLAG_SHIFT = 13;
export const EMOTE_FLAG_MASK = 0x7 << EMOTE_FLAG_SHIFT;

const BY_ID = new Map<EmoteId, EmoteDefinition>(EMOTES.map((emote) => [emote.id, emote]));
const BY_CODE = new Map<number, EmoteDefinition>(EMOTES.map((emote) => [emote.code, emote]));

export function emoteById(id: EmoteId | null | undefined): EmoteDefinition | null {
  return id ? (BY_ID.get(id) ?? null) : null;
}

export function emoteByCode(code: number): EmoteDefinition | null {
  return BY_CODE.get(code) ?? null;
}

export function emoteCode(id: EmoteId | null | undefined): number {
  return emoteById(id)?.code ?? 0;
}

export function decodeEmoteFlags(flags: number): EmoteId | null {
  const code = (flags & EMOTE_FLAG_MASK) >>> EMOTE_FLAG_SHIFT;
  return emoteByCode(code)?.id ?? null;
}

/** Pick a wheel slice (0..EMOTES.length-1) from a 2D offset vector, or -1 inside the deadzone. */
export function pickEmoteSlice(dx: number, dy: number, deadzone = 18): number {
  if (Math.hypot(dx, dy) < deadzone) return -1;
  // Angle 0 at top (negative Y), increasing clockwise.
  const count = EMOTES.length;
  const slice = (Math.PI * 2) / count;
  const angle = Math.atan2(dx, -dy);
  const normalized = (angle + Math.PI * 2 + slice * 0.5) % (Math.PI * 2);
  return Math.floor(normalized / slice) % count;
}
