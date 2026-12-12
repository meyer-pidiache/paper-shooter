import { describe, expect, it, vi } from 'vitest';
import { browserPreferences, Preferences } from '../../../src/platform/preferences';
import { DEFAULT_KEY_BINDINGS, normalizeKeyBindings } from '../../../src/shared/key-bindings';

describe('browser preferences', () => {
  it('preserves old Doodle saves and gives Paper values precedence', () => {
    const values = new Map([
      ['doodle_map', 'mexico'],
      ['doodle_best', '1200'],
      ['paper_name', 'paper'],
      ['doodle_name', 'doodle'],
    ]);
    const prefs = new Preferences({
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => {
        values.set(key, value);
      },
    });
    expect(prefs.load()).toMatchObject({ mapKey: 'mexico', best: 1200, myName: 'paper' });
    expect(values.get('paper_map')).toBe('mexico');
    prefs.write('best', 2000);
    expect(values.get('doodle_best')).toBe('1200');
    expect(values.get('paper_best')).toBe('2000');
  });
  it('bounds corrupt settings and supports disabled storage', () => {
    const values: Record<string, string> = {
      paper_sens: 'Infinity',
      paper_checkpoint: '12',
      paper_best: '-1',
      paper_music: '0',
      paper_invert: '1',
    };
    const prefs = new Preferences({ getItem: (key) => values[key] ?? null, setItem: vi.fn() });
    expect(prefs.load(() => 0)).toMatchObject({
      best: 0,
      checkpoint: 10,
      myName: 'paper10',
      musicWanted: false,
      settings: { sens: 100, invert: true },
    });
    values.paper_sens = '999';
    expect(prefs.load().settings.sens).toBe(250);
    values.paper_sens = '';
    expect(prefs.load().settings.sens).toBe(100);
    const unavailable = new Preferences({
      getItem() {
        throw new Error();
      },
      setItem() {
        throw new Error();
      },
    });
    expect(unavailable.read('map')).toBeNull();
    expect(() => unavailable.write('map', 'mexico')).not.toThrow();
    expect(new Preferences(null).load(() => 0).mapKey).toBe('district');
    expect(browserPreferences().load().settings.sens).toBe(100);
  });
  it.each([
    [
      { keys: ['Digit4'], mouse: [] },
      { keys: ['Digit5'], mouse: [] },
      { keys: ['Digit4'], mouse: [] },
    ],
    [
      { keys: ['KeyK'], mouse: [2] },
      { keys: ['KeyJ', 'Digit2', 'KeyK'], mouse: [1, 2, 4] },
      { keys: ['KeyK', 'KeyJ'], mouse: [2, 1] },
    ],
    [
      { keys: [], mouse: [] },
      { keys: ['Digit5'], mouse: [] },
      { keys: [], mouse: [] },
    ],
    [
      { keys: [], mouse: [] },
      { keys: ['KeyB'], mouse: [] },
      { keys: ['KeyB'], mouse: [] },
    ],
    [
      { keys: ['Digit4'], mouse: [] },
      { keys: [], mouse: [1] },
      { keys: ['Digit4'], mouse: [1] },
    ],
    [
      { keys: ['KeyK', 'KeyZ', 'KeyL', 'KeyU'], mouse: [] },
      { keys: ['KeyJ', 'KeyB', 'KeyN', 'KeyY'], mouse: [] },
      { keys: ['KeyK', 'KeyZ', 'KeyL', 'KeyU', 'KeyJ', 'KeyB', 'KeyN', 'KeyY'], mouse: [] },
    ],
  ])(
    'loads legacy Katana controls without overwriting current bindings (%j, %j)',
    (slot4, slot5, expected) => {
      const saved = JSON.stringify({
        ...DEFAULT_KEY_BINDINGS,
        slot4,
        slot5,
        equipShield: undefined,
        talk: { keys: ['KeyT'], mouse: [] },
        jump: { keys: ['KeyT'], mouse: [] },
        aim: { keys: [], mouse: [] },
        grapple: { keys: ['KeyQ'], mouse: [] },
      });
      const setItem = vi.fn();
      const prefs = new Preferences({
        getItem: (key) => (key === 'paper_keyBindings' ? saved : null),
        setItem,
      });
      const { keyBindings } = prefs.load();
      expect(keyBindings).not.toHaveProperty('talk');
      expect(keyBindings).not.toHaveProperty('slot5');
      expect(keyBindings.slot4).toEqual(expected);
      expect(keyBindings.equipShield.keys).toEqual(['Digit5']);
      expect(keyBindings.jump).toEqual({ keys: ['KeyT'], mouse: [] });
      expect(keyBindings.aim).toEqual({ keys: [], mouse: [] });
      expect(setItem).not.toHaveBeenCalled();
    },
  );
  it('migrates the previous default 4/5 + 6 layout but preserves explicit custom keys', () => {
    const old = {
      ...DEFAULT_KEY_BINDINGS,
      slot4: { keys: ['Digit4', 'Digit5'], mouse: [] },
      equipShield: { keys: ['Digit6'], mouse: [] },
    };
    expect(normalizeKeyBindings(old)).toEqual(DEFAULT_KEY_BINDINGS);

    const customShield = { ...old, equipShield: { keys: ['KeyB'], mouse: [] } };
    expect(normalizeKeyBindings(customShield)).toEqual(customShield);

    const customKatana = {
      ...old,
      slot4: { keys: ['Digit5'], mouse: [] },
      equipShield: undefined,
    };
    expect(normalizeKeyBindings(customKatana)).toMatchObject({
      slot4: customKatana.slot4,
      equipShield: { keys: ['Digit6'], mouse: [] },
    });
    expect(
      normalizeKeyBindings({
        ...customKatana,
        jump: { keys: ['Digit6'], mouse: [] },
      }).equipShield.keys,
    ).toEqual([]);
  });
  it('loads theme, stats, and validated keyboard bindings with safe defaults', () => {
    const values = new Map<string, string>([
      ['paper_appearance', 'dark'],
      ['paper_nerdStats', '1'],
      ['paper_minimap', '0'],
      ['paper_minimapStyle', 'radar'],
      ['paper_playerColor', 'graphite'],
      [
        'paper_keyBindings',
        JSON.stringify({ ...DEFAULT_KEY_BINDINGS, jump: { keys: ['KeyJ'], mouse: [] } }),
      ],
    ]);
    const prefs = new Preferences({
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
    });
    expect(prefs.load()).toMatchObject({
      appearance: 'dark',
      playerColor: 'graphite',
      nerdStats: true,
      minimap: false,
      minimapStyle: 'radar',
      keyBindings: { jump: { keys: ['KeyJ'], mouse: [] } },
    });
    values.set('paper_appearance', 'sepia');
    values.set('paper_minimapStyle', 'hex');
    values.set('paper_playerColor', '__proto__');
    values.set(
      'paper_keyBindings',
      JSON.stringify({ ...DEFAULT_KEY_BINDINGS, jump: { keys: ['KeyS'], mouse: [] } }),
    );
    const safe = prefs.load();
    expect(safe.appearance).toBe('light');
    expect(safe.minimapStyle).toBe('map');
    expect(safe.playerColor).toBe('original');
    expect(safe.keyBindings.jump).toEqual(DEFAULT_KEY_BINDINGS.jump);
    values.set('paper_keyBindings', '{invalid json');
    expect(prefs.load().keyBindings.jump).toEqual(DEFAULT_KEY_BINDINGS.jump);
    expect(new Preferences(null).load().nerdStats).toBe(false);
    expect(new Preferences(null).load().minimap).toBe(true);
    expect(new Preferences(null).load().minimapStyle).toBe('map');
  });
});
