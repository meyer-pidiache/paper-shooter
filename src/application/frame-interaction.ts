import type { GamePhase } from '../domain/match.js';
import { EMOTES, pickEmoteSlice, type EmoteId, type EmotePreference } from '../domain/emotes.js';
export interface EmoteInteractionPort {
  preference(): EmotePreference;
  alive(): boolean;
  active(): boolean;
  start(id: EmoteId): void;
  stop(): void;
  setWheelOpen(open: boolean): void;
}
export interface InteractionPorts {
  input: {
    readonly usingGamepad: boolean;
    readonly pointerLocked: boolean;
    readonly touchActive?: boolean;
    readonly look?: { x: number; y: number };
    pressed(action: string): boolean;
    down(action: string): boolean;
    exitLock(): void;
  };
  hud: {
    tip(message: string, duration: number): void;
    setBoard(html: string | null): void;
    setEmoteWheel?(open: boolean, selected?: number, cursorX?: number, cursorY?: number): void;
  };
  emote?: EmoteInteractionPort;
  online(): boolean;
  menuOpen(): boolean;
  settingsOpen(): boolean;
  screenClick(): void;
  resume(): void;
  pause(): void;
  toggleMusic(): boolean;
  boardVisible(): boolean;
  boardHTML(): string;
}
/** Owns frame-level interaction toggles/hints; session commands own resulting phase changes. */
export class FrameInteraction {
  private boardToggle = false;
  private lockTipT = 0.5;
  private wheelOpen = false;
  private wheelX = 0;
  private wheelY = 0;
  private wheelSelected = -1;
  constructor(private readonly ports: InteractionPorts) {}
  update(phase: GamePhase, playing: boolean, dt: number) {
    if (!this.ports.settingsOpen()) {
      this.menuInput(phase);
      if (this.ports.input.pressed('music')) {
        const wanted = this.ports.toggleMusic();
        this.ports.hud.tip(wanted ? 'music on' : 'music off', 1.5);
      }
    }
    this.handleEmote(phase);
    this.board(playing);
    this.cursorHint(phase, dt);
  }
  private handleEmote(phase: GamePhase) {
    const { input, emote, menuOpen, settingsOpen } = this.ports;
    if (!emote) return;
    const allowed = phase === 'play' && !menuOpen() && !settingsOpen() && emote.alive();
    if (!allowed) {
      if (this.wheelOpen) this.closeWheel();
      if (emote.active()) emote.stop();
      return;
    }
    const choice = emote.preference();
    if (choice !== 'wheel') {
      if (this.wheelOpen) this.closeWheel();
      if (input.pressed('emote')) {
        if (emote.active()) emote.stop();
        else emote.start(choice);
      }
      return;
    }
    this.updateEmoteWheel(emote);
  }
  private updateEmoteWheel(emote: EmoteInteractionPort) {
    const { input, hud } = this.ports;
    if (input.down('emote')) {
      if (!this.wheelOpen) {
        this.wheelOpen = true;
        this.wheelX = 0;
        this.wheelY = 0;
        this.wheelSelected = -1;
        emote.setWheelOpen(true);
      }
      this.updateWheelCursor(input.look);
      this.wheelSelected = pickEmoteSlice(this.wheelX, this.wheelY, 18);
      hud.setEmoteWheel?.(true, this.wheelSelected, this.wheelX, this.wheelY);
      return;
    }
    if (this.wheelOpen) {
      this.updateWheelCursor(input.look);
      this.wheelSelected = pickEmoteSlice(this.wheelX, this.wheelY, 18);
      const picked = this.wheelSelected >= 0 ? EMOTES[this.wheelSelected] : null;
      this.closeWheel();
      if (picked) {
        emote.start(picked.id);
      } else if (emote.active()) {
        emote.stop();
      }
    }
  }
  private updateWheelCursor(look?: { x: number; y: number }) {
    if (!look) return;
    this.wheelX -= look.x * 240;
    this.wheelY -= look.y * 240;
    const r = Math.hypot(this.wheelX, this.wheelY);
    if (r > 92) {
      this.wheelX = (this.wheelX / r) * 92;
      this.wheelY = (this.wheelY / r) * 92;
    }
  }
  private closeWheel() {
    this.wheelOpen = false;
    this.wheelX = 0;
    this.wheelY = 0;
    this.wheelSelected = -1;
    this.ports.emote?.setWheelOpen(false);
    this.ports.hud.setEmoteWheel?.(false, -1, 0, 0);
  }
  private menuInput(phase: GamePhase) {
    const { input, online, menuOpen, screenClick, resume, pause } = this.ports;
    if (['start', 'pause', 'dead'].includes(phase)) {
      if (this.confirmed(phase)) screenClick();
      return;
    }
    if ((phase === 'play' || (phase === 'dying' && online())) && input.pressed('pause')) {
      if (menuOpen()) resume();
      else {
        pause();
        input.exitLock();
      }
      return;
    }
    if (
      (phase === 'play' || phase === 'dying') &&
      menuOpen() &&
      (input.pressed('jump') || input.pressed('confirm'))
    )
      resume();
  }
  private confirmed(phase: GamePhase) {
    const { input } = this.ports;
    return (
      input.pressed('jump') ||
      input.pressed('confirm') ||
      (phase === 'pause' && input.pressed('pause'))
    );
  }
  private board(playing: boolean) {
    const { input, online, menuOpen, boardVisible, boardHTML, hud } = this.ports;
    if (!online() || !playing) {
      this.boardToggle = false;
      return;
    }
    if (input.usingGamepad && input.pressed('score')) this.boardToggle = !this.boardToggle;
    const wanted =
      ((input.down('score') && !input.usingGamepad) || this.boardToggle) && !menuOpen();
    if (wanted !== boardVisible()) hud.setBoard(wanted ? boardHTML() : null);
  }
  private cursorHint(phase: GamePhase, dt: number) {
    const { input, menuOpen, hud } = this.ports;
    if (
      phase !== 'play' ||
      menuOpen() ||
      input.pointerLocked ||
      input.usingGamepad ||
      input.touchActive
    )
      return;
    this.lockTipT -= dt;
    if (this.lockTipT <= 0) {
      this.lockTipT = 2.5;
      hud.tip('click the page to grab the mouse', 2);
    }
  }
}
