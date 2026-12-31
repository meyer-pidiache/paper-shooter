import { normalizeTouchShortcut, type TouchShortcut } from '../shared/touch-shortcut.js';
import { browserPreferences, TOUCH_SHORTCUT_KEY } from './preferences.js';

/** Reads the saved shortcut, which may differ from the current session setting. */
export function readTouchShortcut(): TouchShortcut {
  return normalizeTouchShortcut(browserPreferences().read(TOUCH_SHORTCUT_KEY));
}
