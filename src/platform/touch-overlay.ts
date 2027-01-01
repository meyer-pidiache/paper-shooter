import './touch-overlay.css';

const buttons = [
  ['pause', 'Pause', 'Pause'],
  ['score', 'Score', 'Scoreboard (hold)'],
  ['nextWeapon', 'Weapon', 'Next weapon'],
  ['reload', 'Reload', 'Reload'],
  ['grapple', 'Hook', 'Grapple'],
  ['grenade', 'Nade', 'Grenade'],
  ['sprint', 'Sprint', 'Sprint'],
  ['crouch', 'Slide', 'Crouch / slide'],
  ['dash', 'Dash', 'Dash'],
  ['melee', 'Melee', 'Melee'],
  ['aim', 'Aim', 'Aim / block'],
  ['fire', 'Fire', 'Fire'],
  ['jump', 'Jump', 'Jump'],
] as const;

/** Renders only the gameplay surface; hides itself without touching menus or the HUD. */
export function createTouchOverlay() {
  const root = document.createElement('div');
  root.id = 'touch-controls';
  root.hidden = true;
  root.innerHTML = `
    <div class="touch-stick" data-touch-move aria-hidden="true"><span></span></div>
    <div class="touch-actions" role="group" aria-label="Touch controls">
      ${buttons.map(([action, caption, label]) => `<button type="button" tabindex="-1" data-touch-action="${action}" aria-label="${label}">${caption}</button>`).join('')}
    </div>`;
  const stick = root.querySelector<HTMLElement>('[data-touch-move]')!;
  document.body.append(root);

  function setActive(active: boolean) {
    root.hidden = !active;
    document.body.classList.toggle('touch-playing', active);
  }
  return {
    root,
    identify(target: EventTarget) {
      if (target instanceof Element) {
        if (stick.contains(target)) return 'move';
        const button = target.closest<HTMLButtonElement>('button[data-touch-action]');
        if (button?.dataset.touchAction) return button.dataset.touchAction;
      }
      return 'look';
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
