import { touchIcon, touchLabels, type TouchIcon } from './touch-icons.js';
import { createTouchRadial } from './touch-radial.js';
import { DEFAULT_TOUCH_SHORTCUT, type TouchShortcut } from '../shared/touch-shortcut.js';
import './touch-overlay.css';

const MOVE_ZONE = 0.4;

function button(icon: TouchIcon, action: string = icon, attributes = '') {
  return `<button type="button" tabindex="-1" data-touch-action="${action}" aria-label="${touchLabels[icon]}" ${attributes}>${touchIcon(icon)}</button>`;
}

/** Renders only the gameplay surface; hides itself without touching menus or the HUD. */
export function createTouchOverlay(getShortcut: () => TouchShortcut) {
  let shortcut: TouchShortcut = DEFAULT_TOUCH_SHORTCUT;
  const root = document.createElement('div');
  root.id = 'touch-controls';
  root.hidden = true;
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'Touch controls');
  root.innerHTML = `
    <div class="touch-utility">
      ${button('pause')}${button('score', 'score', 'hidden')}
    </div>
    <div class="touch-movement">
      ${button('crouch')}
    </div>
    <div class="touch-stick" data-touch-move aria-hidden="true"><span></span></div>
    <div class="touch-actions">
      <div class="touch-radial-cell">
        ${button('radial', 'radial', 'aria-expanded="false" aria-controls="touch-radial"')}
        <div class="touch-radial" id="touch-radial" role="group" aria-label="More actions" hidden></div>
      </div>
      ${button('aim', 'aim', 'aria-pressed="false"')}${button('fire')}${button(shortcut, 'shortcut')}${button('jump')}
    </div>`;
  const stick = root.querySelector<HTMLElement>('[data-touch-move]')!;
  const aim = root.querySelector<HTMLButtonElement>('[data-touch-action="aim"]')!;
  const score = root.querySelector<HTMLButtonElement>('[data-touch-action="score"]')!;
  const shortcutButton = root.querySelector<HTMLButtonElement>('[data-touch-action="shortcut"]')!;
  const radial = createTouchRadial(
    root.querySelector<HTMLElement>('#touch-radial')!,
    root.querySelector<HTMLButtonElement>('[data-touch-action="radial"]')!,
  );
  document.body.append(root);

  function setActive(active: boolean, online = false) {
    if (active && root.hidden) {
      shortcut = getShortcut();
      shortcutButton.setAttribute('aria-label', `${touchLabels[shortcut]} (shortcut)`);
      shortcutButton.innerHTML = touchIcon(shortcut);
      radial.setShortcut(shortcut);
    }
    if (!active) radial.close();
    score.hidden = !active || !online;
    root.hidden = !active;
    document.body.classList.toggle('touch-playing', active);
  }

  return {
    root,
    radial,
    identify(target: EventTarget, clientX: number) {
      const action =
        target instanceof Element
          ? target.closest<HTMLButtonElement>('button[data-touch-action]:not([hidden])')?.dataset
              .touchAction
          : undefined;
      if (action) return action === 'shortcut' ? shortcut : action;
      const { left, width } = root.getBoundingClientRect();
      return clientX - left < width * MOVE_ZONE ? 'move' : 'look';
    },
    showStick(origin?: { x: number; y: number }) {
      if (!origin) {
        delete stick.dataset.active;
        return;
      }
      const { left, top } = root.getBoundingClientRect();
      stick.style.setProperty('--stick-origin-x', `${origin.x - left}px`);
      stick.style.setProperty('--stick-origin-y', `${origin.y - top}px`);
      stick.dataset.active = 'true';
    },
    showAim(active: boolean) {
      aim.setAttribute('aria-pressed', String(active));
    },
    showMovement(move: { x: number; y: number }) {
      stick.style.setProperty('--stick-x', `${move.x * 24}px`);
      stick.style.setProperty('--stick-y', `${-move.y * 24}px`);
    },
    setActive,
    dispose() {
      setActive(false);
      root.remove();
    },
  };
}
