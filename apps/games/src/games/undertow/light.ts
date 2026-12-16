/**
 * Undertow's light: the dark around you, your lamp's light cut by walls (soft-edged
 * shadows that look the same on every phone), its warm tint, and the specks drifting in
 * the water. Drawn at a quarter of the screen's pixels and blurred by hand, so it's cheap
 * and needs no canvas `filter` (iPhones ignore it, which left hard, jagged shadows).
 */

/** The light is drawn at 1/Q of the screen's pixels and scaled up smoothly. */
const Q = 4;
/** Spare pixels (at 1/Q) around the light, so blurring doesn't darken the screen's edges. */
const PAD = 6;

function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  return [c, c.getContext('2d')!];
}

export interface LampView {
  /** The lit area, as `lightPolygon` gives it, in tiles. */
  poly: number[];
  /** Where the lamp is, in tiles. */
  x: number;
  y: number;
  /** How far it reaches, in tiles. */
  radius: number;
  /** Screen pixels a tile (device pixels) and where tile (0, 0) is on the screen. */
  scale: number;
  ox: number;
  oy: number;
}

export class Lighting {
  private light = canvas();
  private spare = canvas();
  private fog = canvas();
  private warm = canvas();
  private w = 0;
  private h = 0;

  /** Sizes the light to a screen of `w` by `h` device pixels. */
  resize(w: number, h: number) {
    const lw = Math.ceil(w / Q) + PAD * 2;
    const lh = Math.ceil(h / Q) + PAD * 2;
    if (lw === this.w && lh === this.h) return;
    this.w = lw;
    this.h = lh;
    for (const [c] of [this.light, this.spare, this.fog, this.warm]) {
      c.width = lw;
      c.height = lh;
    }
  }

  /**
   * Draws the dark over `g` (a screen of device pixels, no transform), leaving what the
   * lamp lights. `dark` is how dark the unlit station is (0 to 1).
   */
  draw(g: CanvasRenderingContext2D, lamp: LampView, dark: number) {
    const [light, lg] = this.light;
    const [spare, sg] = this.spare;
    const [fog, fg] = this.fog;
    const [warm, wg] = this.warm;
    const k = lamp.scale / Q;
    const at = (x: number, y: number) => [x * k + lamp.ox / Q + PAD, y * k + lamp.oy / Q + PAD] as const;

    // The light: bright near the lamp, fading out to its edge, only where it reaches.
    lg.setTransform(1, 0, 0, 1, 0, 0);
    lg.globalCompositeOperation = 'source-over';
    lg.globalAlpha = 1;
    lg.clearRect(0, 0, this.w, this.h);
    const [cx, cy] = at(lamp.x, lamp.y);
    const r = lamp.radius * k;
    const grad = lg.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.97)');
    grad.addColorStop(0.72, 'rgba(255,255,255,0.82)');
    grad.addColorStop(0.88, 'rgba(255,255,255,0.42)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    lg.fillStyle = grad;
    lg.beginPath();
    const poly = lamp.poly;
    for (let i = 0; i < poly.length; i += 2) {
      const [px, py] = at(poly[i]!, poly[i + 1]!);
      if (i === 0) lg.moveTo(px, py);
      else lg.lineTo(px, py);
    }
    lg.closePath();
    lg.fill();

    // Soft shadow edges: two passes of a small box blur, about a quarter of a tile across.
    const spread = Math.max(0.6, (lamp.scale * 0.06) / Q);
    boxBlur(light, sg, this.w, this.h, spread);
    boxBlur(spare, lg, this.w, this.h, spread);

    // The dark, with the light taken out of it.
    fg.setTransform(1, 0, 0, 1, 0, 0);
    fg.globalCompositeOperation = 'source-over';
    fg.clearRect(0, 0, this.w, this.h);
    fg.fillStyle = `rgba(1, 7, 16, ${dark})`;
    fg.fillRect(0, 0, this.w, this.h);
    fg.globalCompositeOperation = 'destination-out';
    fg.drawImage(light, 0, 0);

    // The lamp's warm color, only where it shines.
    wg.globalCompositeOperation = 'source-over';
    wg.clearRect(0, 0, this.w, this.h);
    wg.drawImage(light, 0, 0);
    wg.globalCompositeOperation = 'source-in';
    const tint = wg.createRadialGradient(cx, cy, 0, cx, cy, r);
    tint.addColorStop(0, 'rgb(255, 246, 226)');
    tint.addColorStop(0.6, 'rgb(255, 232, 196)');
    tint.addColorStop(1, 'rgb(255, 214, 170)');
    wg.fillStyle = tint;
    wg.fillRect(0, 0, this.w, this.h);

    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    const x0 = -PAD * Q;
    const w = this.w * Q;
    const h = this.h * Q;
    // Multiply only warms what the lamp lights: it never brightens the station.
    g.globalCompositeOperation = 'multiply';
    g.globalAlpha = 0.8;
    g.drawImage(warm, x0, x0, w, h);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.drawImage(fog, x0, x0, w, h);
    g.restore();
  }
}

/** Blurs `from` into `to` (both `w` by `h`): nine copies, `r` pixels apart, averaged. */
function boxBlur(from: HTMLCanvasElement, to: CanvasRenderingContext2D, w: number, h: number, r: number) {
  to.setTransform(1, 0, 0, 1, 0, 0);
  to.globalCompositeOperation = 'source-over';
  to.globalAlpha = 1;
  to.clearRect(0, 0, w, h);
  to.globalCompositeOperation = 'lighter';
  to.globalAlpha = 1 / 9;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) to.drawImage(from, dx * r, dy * r);
  to.globalCompositeOperation = 'source-over';
  to.globalAlpha = 1;
}

/** Specks drifting in the water, so the deep feels like water. Only seen in the light. */
export class Motes {
  private specks: { x: number; y: number; z: number; v: number; p: number }[] = [];
  private bw = 0;
  private bh = 0;

  /** Draws the specks around (cx, cy) on `g`, which is in tiles; `w` and `h` is the view in tiles. */
  draw(g: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, t: number) {
    const bw = Math.ceil(w) + 2;
    const bh = Math.ceil(h) + 2;
    if (bw !== this.bw || bh !== this.bh) {
      this.bw = bw;
      this.bh = bh;
      let seed = 11;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const n = Math.min(90, Math.round(bw * bh * 0.14));
      this.specks = Array.from({ length: n }, () => ({ x: rnd() * bw, y: rnd() * bh, z: 0.5 + rnd() * 0.5, v: 0.1 + rnd() * 0.25, p: rnd() * 6.28 }));
    }
    const s = t / 1000;
    g.fillStyle = 'rgb(190, 240, 255)';
    for (const m of this.specks) {
      // Each speck sinks slowly and sways, and wraps around the view.
      const x = cx - bw / 2 + wrap(m.x + Math.sin(s * 0.5 + m.p) * 0.4 - (cx - bw / 2), bw);
      const y = cy - bh / 2 + wrap(m.y + s * m.v - (cy - bh / 2), bh);
      g.globalAlpha = (0.12 + 0.2 * m.z) * (0.75 + 0.25 * Math.sin(s * 1.3 + m.p * 3));
      g.beginPath();
      g.arc(x, y, 0.025 + 0.03 * m.z, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
}

const wrap = (v: number, m: number) => ((v % m) + m) % m;
