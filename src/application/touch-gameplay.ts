import { TouchInput } from '../platform/touch-input.js';
import { createTouchOverlay } from '../platform/touch-overlay.js';
import type { TouchShortcut } from '../shared/touch-shortcut.js';
import type { ApplicationInput } from './adapter-ports.js';

/** Binds an optional browser touch source; the session decides when gameplay can take touch input. */
export function createTouchGameplay(
  input: Pick<ApplicationInput, 'setTouchInput'>,
  onCancel: () => void,
  onMousePress: () => void,
  getShortcut: () => TouchShortcut,
  isOnline: () => boolean,
) {
  if (!input.setTouchInput) return;
  const overlay = createTouchOverlay(getShortcut);
  const adapter = new TouchInput({ ...overlay, onCancel });
  const listeners = new AbortController();
  let pointer: 'touch' | 'mouse' | 'pen' | undefined;
  window.addEventListener(
    'pointerdown',
    (event) => {
      if (adapter.active) return;
      const { pointerType } = event;
      if (pointerType === 'touch' || pointerType === 'mouse' || pointerType === 'pen')
        pointer = pointerType;
    },
    { capture: true, passive: true, signal: listeners.signal },
  );
  overlay.root.addEventListener(
    'pointerdown',
    (event) => {
      // Touch compatibility mouse events can fire clicks, but don't send a mouse pointerdown.
      if (!adapter.active || event.pointerType !== 'mouse' || event.button !== 0) return;
      onMousePress();
      if (!adapter.active) pointer = 'mouse';
    },
    { passive: true, signal: listeners.signal },
  );
  input.setTouchInput(adapter);

  function setActive(wanted: boolean) {
    const preferred = pointer
      ? pointer === 'touch'
      : !!window.matchMedia?.('(pointer: coarse)').matches;
    const active = wanted && (adapter.active || preferred);
    adapter.setActive(active);
    overlay.setActive(active, isOnline());
  }
  return {
    get active() {
      return adapter.active;
    },
    setActive,
    cancel: adapter.cancel,
    dispose() {
      listeners.abort();
      adapter.dispose();
      input.setTouchInput?.(null);
      overlay.dispose();
    },
  };
}
