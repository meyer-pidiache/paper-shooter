import { touchIcon, touchLabels } from './touch-icons.js';
import type { readTouchShortcut } from './touch-shortcut.js';

type Shortcut = ReturnType<typeof readTouchShortcut>;
type RadialAction = Shortcut | 'nextWeapon' | 'reload' | 'dash';
const actions: readonly RadialAction[] = [
  'dash',
  'melee',
  'grenade',
  'grapple',
  'reload',
  'nextWeapon',
];
const FIRST_ANGLE = -150;
const ANGLE_STEP = 30;
const RADIUS = 94;
// Larger than the launcher's half-diagonal, so a tap anywhere on it cannot select.
const DEAD_ZONE = 38;
const HOLD_DISTANCE = 80;
const isHold = (action: RadialAction) => action === 'grenade' || action === 'grapple';

/** A five-slot upward fan. Grenade and grapple latch at the outer ring to allow a real hold. */
export function createTouchRadial(wheel: HTMLElement, launcher: HTMLButtonElement) {
  let options: RadialAction[] = [];
  let origin = { x: 0, y: 0 };
  let selected: Element | undefined;
  let held: RadialAction | undefined;

  function showChoice(action?: RadialAction) {
    const next = action ? wheel.querySelector(`[data-touch-option="${action}"]`) : null;
    if ((next ?? undefined) === selected) return;
    selected?.removeAttribute('data-selected');
    next?.setAttribute('data-selected', '');
    selected = next ?? undefined;
  }

  function close() {
    held = undefined;
    showChoice();
    wheel.hidden = true;
    launcher.setAttribute('aria-expanded', 'false');
    launcher.classList.remove('touch-radial-holding');
  }

  function choiceAt(x: number, y: number) {
    const dx = x - origin.x;
    const dy = y - origin.y;
    const distance = Math.hypot(dx, dy);
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const slot = Math.round((angle - FIRST_ANGLE) / ANGLE_STEP);
    const action =
      distance >= DEAD_ZONE && slot >= 0 && slot < options.length ? options[slot] : undefined;
    return { action, distance };
  }

  return {
    setShortcut(shortcut: Shortcut) {
      options = actions.filter((action) => action !== shortcut);
      wheel.innerHTML = options
        .map((action, index) => {
          const angle = ((FIRST_ANGLE + ANGLE_STEP * index) * Math.PI) / 180;
          const x = Math.cos(angle) * RADIUS;
          const y = Math.sin(angle) * RADIUS;
          return `<span role="img" aria-label="${touchLabels[action]}" data-touch-option="${action}" style="--radial-x:${x}px;--radial-y:${y}px">${touchIcon(action)}</span>`;
        })
        .join('');
    },
    open() {
      const { left, top, width, height } = launcher.getBoundingClientRect();
      origin = { x: left + width / 2, y: top + height / 2 };
      wheel.hidden = false;
      launcher.setAttribute('aria-expanded', 'true');
    },
    drag(x: number, y: number) {
      if (held) return;
      const { action, distance } = choiceAt(x, y);
      showChoice(action);
      if (action && isHold(action) && distance >= HOLD_DISTANCE) {
        held = action;
        launcher.classList.add('touch-radial-holding');
        return action;
      }
    },
    finish(x: number, y: number) {
      const { action, distance } = choiceAt(x, y);
      const pulse =
        !held && action && (!isHold(action) || distance >= HOLD_DISTANCE) ? action : undefined;
      close();
      return pulse;
    },
    close,
  };
}
