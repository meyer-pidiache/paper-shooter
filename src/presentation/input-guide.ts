import {
  bindingLabel,
  DEFAULT_KEY_BINDINGS,
  focusBindingLabel,
  KEY_BINDING_ACTIONS,
  type KeyBindingAction,
} from '../shared/key-bindings.js';

const defaultLabel = (action: KeyBindingAction) => bindingLabel(action, DEFAULT_KEY_BINDINGS);
export const KB_KEYS: Readonly<Record<string, string>> = {
  ...Object.fromEntries(KEY_BINDING_ACTIONS.map((action) => [action, defaultLabel(action)])),
  block: defaultLabel('aim'),
  slide: defaultLabel('crouch'),
  focus: focusBindingLabel(defaultLabel),
};
export const PAD_KEYS: Readonly<Record<string, string>> = {
  fire: 'R2',
  aim: 'L2',
  block: 'L2',
  jump: '✕',
  sprint: 'L3',
  slide: '○',
  dash: '○',
  grapple: 'L1',
  melee: 'R1',
  reload: '□',
  grenade: 'R3 / D-pad Up',
  focus: 'L2 + R2',
  slot4: 'D-pad Down',
  nextWeapon: '△ / D-pad Right',
  prevWeapon: 'D-pad Left',
  pause: 'Options',
  confirm: '✕',
  score: 'Create',
};
export function controlsHTML(
  key: (action: string) => string = (action) => KB_KEYS[action] || action,
) {
  return `
<div class="cols">
  <div><div class="colhead">MOUSE + KEYBOARD</div>
    <div><b>${key('forward')} / ${key('back')} / ${key('left')} / ${key('right')}</b> move &nbsp; <b>Mouse</b> look &nbsp; <b>${key('sprint')}</b> sprint</div>
    <div><b>${key('fire')}</b> fire / slash / raise equipped shield &nbsp; <b>${key('aim')}</b> aim down sights / block</div>
    <div><b>${key('jump')}</b> jump (again on a wall = wall jump)</div>
    <div><b>${key('jump')}</b> again in the air = double jump</div>
    <div><b>${key('crouch')}</b> crouch / slide on the ground · also air dash while airborne</div>
    <div><b>${key('grapple')}</b> grapple: tap to swing, hold to reel, jump to launch</div>
    <div><b>${key('melee')}</b> quick katana slash &nbsp; <b>${key('reload')}</b> reload &nbsp; <b>${key('music')}</b> music &nbsp; <b>${key('emote')}</b> emotes (hold)</div>
    <div><b>${key('grenade')}</b> grenade · hold it to throw further</div>
    <div><b>${key('score')}</b> scoreboard (online) &nbsp; <b>${key('pause')}</b> pause</div>
    <div><b>${key('dash')}</b> air dash</div>
    <div><b>${focusBindingLabel(key)}</b> charged katana dash when the gauge is lit (solo only)</div>
    <div><b>${key('slot1')}</b> rifle · <b>${key('slot2')}</b> shotgun · <b>${key('slot3')}</b> sniper · <b>${key('slot4')}</b> katana</div>
    <div><b>${key('equipShield')}</b> equip a collected shield (online) · <b>Mouse wheel</b> cycle weapons</div>
  </div>
  <div><div class="colhead">PS5 CONTROLLER</div>
    <div><b>L stick</b> move &nbsp; <b>R stick</b> look &nbsp; <b>L3</b> sprint</div>
    <div><b>R2</b> fire / slash / raise equipped shield &nbsp; <b>L2</b> aim / block</div>
    <div><b>✕</b> jump &nbsp; <b>○</b> slide · air dash</div>
    <div><b>L1</b> grapple (hold to reel, ✕ to launch)</div>
    <div><b>${PAD_KEYS.focus}</b> charged katana dash when the gauge is lit (solo only)</div>
    <div><b>R1</b> quick katana slash, then back to your gun</div>
    <div><b>□</b> reload &nbsp; <b>${PAD_KEYS.slot4}</b> katana</div>
    <div><b>${PAD_KEYS.nextWeapon}</b> next weapon · <b>${PAD_KEYS.prevWeapon}</b> previous weapon</div>
    <div><b>${PAD_KEYS.grenade}</b> grenade · hold to throw further</div>
    <div><b>Create</b> scoreboard (online) &nbsp; <b>Options</b> pause</div>
  </div>
</div>`;
}

export const CONTROLS_HTML = controlsHTML();
