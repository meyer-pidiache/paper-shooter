import {
  facingAngle,
  normalizeMinimapStyle,
  worldToMinimap,
  type MinimapBlip,
  type MinimapLayout,
  type MinimapPose,
  type MinimapStyle,
} from '../domain/minimap.js';

interface MinimapPalette {
  paper: string;
  ink: string;
  player: string;
  enemy: string;
  ally: string;
}

const BAKE_SIZE = 256;
const BAKE_PAD = 10;
const RADAR_ZOOM = 1.65;
const CONE_HALF_ANGLE = Math.PI * 0.2;

function readPalette(): MinimapPalette {
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') {
    return {
      paper: '#f6f3e6',
      ink: '#1d2027',
      player: '#1a30c0',
      enemy: '#d02030',
      ally: '#146338',
    };
  }
  const style = getComputedStyle(document.documentElement);
  return {
    paper: style.getPropertyValue('--paper').trim() || '#f6f3e6',
    ink: style.getPropertyValue('--ink').trim() || '#1d2027',
    player: style.getPropertyValue('--settings-accent').trim() || '#1a30c0',
    enemy: style.getPropertyValue('--red').trim() || '#d02030',
    ally: style.getPropertyValue('--killfeed-green').trim() || '#146338',
  };
}

function get2dContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return null;
  try {
    return canvas.getContext('2d');
  } catch {
    return null;
  }
}

/** 2D canvas minimap renderer supporting fixed square map and player-rotating circular radar. */
export class MinimapView {
  private visible = true;
  private style: MinimapStyle = 'map';
  private layout: MinimapLayout | null = null;
  private baked: HTMLCanvasElement | null = null;
  private palette: MinimapPalette = readPalette();
  private lastPose: MinimapPose | null = null;
  private size = 0;

  constructor(
    private readonly container: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
  ) {
    this.container.dataset.style = this.style;
    this.container.hidden = !this.visible;
  }

  setVisible(visible: boolean) {
    this.visible = !!visible;
    this.container.hidden = !this.visible;
    if (this.visible && this.lastPose) this.update(this.lastPose);
  }

  setStyle(style: MinimapStyle) {
    const next = normalizeMinimapStyle(style);
    if (next === this.style) return;
    this.style = next;
    this.container.dataset.style = next;
    if (this.visible && this.lastPose) this.update(this.lastPose);
  }

  refreshTheme() {
    this.palette = readPalette();
    if (this.layout) this.bakeLayout(this.layout);
    if (this.visible && this.lastPose) this.update(this.lastPose);
  }

  setLayout(layout: MinimapLayout) {
    this.layout = layout;
    this.palette = readPalette();
    this.bakeLayout(layout);
    if (this.visible && this.lastPose) this.update(this.lastPose);
  }

  update(pose: MinimapPose) {
    this.lastPose = pose;
    if (!this.visible || !this.layout) return;
    const ctx = get2dContext(this.canvas);
    if (!ctx) return;

    const cssSize = this.measureSize();
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const pixelSize = Math.max(64, Math.round(cssSize * dpr));
    if (this.canvas.width !== pixelSize || this.canvas.height !== pixelSize) {
      this.canvas.width = pixelSize;
      this.canvas.height = pixelSize;
    }

    ctx.save();
    ctx.setTransform(pixelSize / cssSize, 0, 0, pixelSize / cssSize, 0, 0);
    ctx.clearRect(0, 0, cssSize, cssSize);

    if (this.style === 'radar') this.drawRadar(ctx, cssSize, pose);
    else this.drawMap(ctx, cssSize, pose);

    ctx.restore();
  }

  private measureSize(): number {
    const measured = this.canvas.clientWidth || this.container.clientWidth || 140;
    if (measured > 0) this.size = measured;
    return this.size || 140;
  }

  private bakeLayout(layout: MinimapLayout) {
    if (typeof document === 'undefined') return;
    const offscreen = this.baked ?? document.createElement('canvas');
    offscreen.width = BAKE_SIZE;
    offscreen.height = BAKE_SIZE;
    const ctx = get2dContext(offscreen);
    if (!ctx) return;
    this.baked = offscreen;

    const { ink } = this.palette;
    const inner = BAKE_SIZE - BAKE_PAD * 2;
    const scaleX = inner / layout.width;
    const scaleZ = inner / layout.depth;

    ctx.clearRect(0, 0, BAKE_SIZE, BAKE_SIZE);

    // Subtle notebook grid
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.09;
    ctx.lineWidth = 1;
    const step = inner / 8;
    for (let i = 0; i <= 8; i++) {
      const p = BAKE_PAD + i * step;
      ctx.beginPath();
      ctx.moveTo(p, BAKE_PAD);
      ctx.lineTo(p, BAKE_SIZE - BAKE_PAD);
      ctx.moveTo(BAKE_PAD, p);
      ctx.lineTo(BAKE_SIZE - BAKE_PAD, p);
      ctx.stroke();
    }
    ctx.restore();

    // Map geometry by layer (platform -> cover -> wall)
    for (const rect of layout.rects) {
      const x = BAKE_PAD + (rect.x - layout.bounds.minX) * scaleX;
      const y = BAKE_PAD + (rect.z - layout.bounds.minZ) * scaleZ;
      const w = Math.max(1.5, rect.w * scaleX);
      const h = Math.max(1.5, rect.d * scaleZ);

      ctx.save();
      ctx.fillStyle = ink;
      ctx.strokeStyle = ink;
      if (rect.layer === 'platform') {
        ctx.globalAlpha = 0.1;
        ctx.fillRect(x, y, w, h);
        ctx.globalAlpha = 0.32;
        ctx.lineWidth = 0.9;
        ctx.strokeRect(x, y, w, h);
      } else if (rect.layer === 'cover') {
        ctx.globalAlpha = 0.22;
        ctx.fillRect(x, y, w, h);
        ctx.globalAlpha = 0.62;
        ctx.lineWidth = 1.1;
        ctx.strokeRect(x, y, w, h);
      } else {
        ctx.globalAlpha = 0.36;
        ctx.fillRect(x, y, w, h);
        ctx.globalAlpha = 0.92;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x, y, w, h);
      }
      ctx.restore();
    }

    // Arena perimeter outline
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(BAKE_PAD, BAKE_PAD, inner, inner);
    ctx.restore();
  }

  private drawMap(ctx: CanvasRenderingContext2D, size: number, pose: MinimapPose) {
    const layout = this.layout;
    if (!layout) return;
    const { paper } = this.palette;

    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, size, size);

    if (this.baked) ctx.drawImage(this.baked, 0, 0, size, size);

    const { u, v } = worldToMinimap(pose.x, pose.z, layout.bounds);
    const pad = (BAKE_PAD / BAKE_SIZE) * size;
    const inner = size - pad * 2;
    const px = pad + u * inner;
    const py = pad + v * inner;
    const angle = facingAngle(pose.forwardX, pose.forwardZ);

    this.drawCompass(ctx, size, size / 2 - Math.max(10, pad + 6), 0);

    if (pose.blips?.length) {
      for (const blip of pose.blips) {
        const pos = worldToMinimap(blip.x, blip.z, layout.bounds);
        this.drawBlip(ctx, pad + pos.u * inner, pad + pos.v * inner, blip, size, false);
      }
    }

    this.drawPlayerMarker(ctx, px, py, angle, Math.max(4.5, size * 0.042), size * 0.19);
  }

  private drawRadar(ctx: CanvasRenderingContext2D, size: number, pose: MinimapPose) {
    const layout = this.layout;
    if (!layout) return;
    const { paper, ink } = this.palette;
    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 2;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, size, size);

    const { u, v } = worldToMinimap(pose.x, pose.z, layout.bounds);
    const angle = facingAngle(pose.forwardX, pose.forwardZ);
    const rotation = -Math.PI / 2 - angle;

    const drawSize = size * RADAR_ZOOM;
    const pad = (BAKE_PAD / BAKE_SIZE) * drawSize;
    const inner = drawSize - pad * 2;
    const playerOnMapX = pad + u * inner;
    const playerOnMapY = pad + v * inner;

    if (this.baked) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rotation);
      ctx.drawImage(this.baked, -playerOnMapX, -playerOnMapY, drawSize, drawSize);
      ctx.restore();
    }

    // Radar range rings
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.2;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.82, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    this.drawCompass(ctx, size, Math.max(12, radius - 10), rotation);

    // Enemy / ally blips in rotated radar space (clamped to rim if beyond radar range)
    if (pose.blips?.length) {
      const cosR = Math.cos(rotation);
      const sinR = Math.sin(rotation);
      const maxDist = Math.max(8, radius - 4.5);
      for (const blip of pose.blips) {
        const pos = worldToMinimap(blip.x, blip.z, layout.bounds);
        const dx = pad + pos.u * inner - playerOnMapX;
        const dy = pad + pos.v * inner - playerOnMapY;
        let rx = dx * cosR - dy * sinR;
        let ry = dx * sinR + dy * cosR;
        const dist = Math.hypot(rx, ry);
        const clamped = dist > maxDist;
        if (clamped) {
          const scale = maxDist / dist;
          rx *= scale;
          ry *= scale;
        }
        this.drawBlip(ctx, cx + rx, cy + ry, blip, size, clamped);
      }
    }

    // Player always centered facing up on radar
    this.drawPlayerMarker(ctx, cx, cy, -Math.PI / 2, Math.max(4.5, size * 0.045), size * 0.24);

    ctx.restore();
  }

  private drawBlip(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    blip: MinimapBlip,
    size: number,
    clamped: boolean,
  ) {
    const { paper, enemy, ally } = this.palette;
    const baseR = Math.max(2.6, size * 0.025);
    const radius = blip.kind === 'boss' ? baseR * 1.45 : clamped ? baseR * 0.82 : baseR;
    const fill = blip.kind === 'ally' ? ally : enemy;

    ctx.save();
    ctx.globalAlpha = clamped ? 0.78 : 1;
    if (blip.kind === 'boss') {
      ctx.beginPath();
      ctx.arc(x, y, radius + 2.2, 0, Math.PI * 2);
      ctx.strokeStyle = fill;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = paper;
    ctx.stroke();
    ctx.restore();
  }

  private drawPlayerMarker(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    markerSize: number,
    coneLength: number,
  ) {
    const { player, paper } = this.palette;

    // Facing FOV cone
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = player;
    ctx.globalAlpha = 0.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, coneLength, -CONE_HALF_ANGLE, CONE_HALF_ANGLE);
    ctx.closePath();
    ctx.fill();

    // Directional arrow
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(markerSize * 1.45, 0);
    ctx.lineTo(-markerSize * 0.95, -markerSize * 0.9);
    ctx.lineTo(-markerSize * 0.45, 0);
    ctx.lineTo(-markerSize * 0.95, markerSize * 0.9);
    ctx.closePath();
    ctx.fillStyle = player;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = paper;
    ctx.stroke();
    ctx.restore();
  }

  private drawCompass(
    ctx: CanvasRenderingContext2D,
    size: number,
    radius: number,
    rotation: number,
  ) {
    for (const [index, label] of ['N', 'E', 'S', 'W'].entries()) {
      const angle = rotation + ((index - 1) * Math.PI) / 2;
      this.drawCompassLabel(
        ctx,
        label,
        size / 2 + Math.cos(angle) * radius,
        size / 2 + Math.sin(angle) * radius,
        size,
      );
    }
  }

  private drawCompassLabel(
    ctx: CanvasRenderingContext2D,
    label: string,
    x: number,
    y: number,
    size: number,
  ) {
    const fontSize = Math.max(9, Math.round(size * 0.085));
    ctx.save();
    ctx.font = `700 ${fontSize}px "Comic Sans MS", "Marker Felt", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = this.palette.paper;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(x, y, fontSize * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = this.palette.ink;
    ctx.fillText(label, x, y + 0.5);
    ctx.restore();
  }
}
