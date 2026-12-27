/**
 * Saucer Attack's pictures, drawn in code: the land, the UFOs, the goats and the bombs on the
 * TV's canvas (saucer.tsx), and the minigame's icon. Night in both modes.
 */
export const INK = '#1f2430';

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export function ellipse(c: C, x: number, y: number, rx: number, ry: number, fill?: string | null, line?: string, width = 1) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, TAU);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = width;
    c.stroke();
  }
}

/** A goat standing at 0,0 (its feet), `u` pixels a unit, facing right. `step` swings its legs. */
export function drawGoat(c: C, u: number, color: string, step: number) {
  c.lineJoin = c.lineCap = 'round';
  c.strokeStyle = INK;
  for (const [x, turn] of [[-2.3, 1], [-1.1, -1], [0.9, -1], [2.1, 1]] as const) {
    const swing = Math.sin(step) * turn * 0.9;
    c.beginPath();
    c.moveTo(x * u, -2.2 * u);
    c.lineTo((x + swing) * u, 0);
    c.lineWidth = 1.5 * u;
    c.strokeStyle = INK;
    c.stroke();
    c.lineWidth = 0.8 * u;
    c.strokeStyle = '#e9e2d2';
    c.stroke();
  }
  // Tail, body, and a blanket in the team's color.
  ellipse(c, -3.7 * u, -4.5 * u, 0.9 * u, 0.7 * u, '#fffaf0', INK, 0.4 * u);
  c.beginPath();
  c.roundRect(-3.6 * u, -5.4 * u, 7 * u, 4 * u, 1.9 * u);
  c.fillStyle = '#fffaf0';
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = color;
  c.fillRect(-2.2 * u, -6 * u, 3.6 * u, 5 * u);
  c.restore();
  c.lineWidth = 0.45 * u;
  c.strokeStyle = INK;
  c.stroke();
}

/** Two horns, over a face centered on 0,0 and `r` across from its middle. */
export function drawHorns(c: C, r: number) {
  c.lineCap = 'round';
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(side * r * 0.5, -r * 0.8);
    c.quadraticCurveTo(side * r * 0.65, -r * 1.5, side * r * 1.15, -r * 1.45);
    c.strokeStyle = INK;
    c.lineWidth = r * 0.42;
    c.stroke();
    c.strokeStyle = '#d9b36b';
    c.lineWidth = r * 0.22;
    c.stroke();
  }
}

/** A UFO centered on 0,0, `u` pixels a unit. The face goes in its dome (`UFO_FACE`). */
export function drawUfo(c: C, u: number, color: string, time: number) {
  ellipse(c, 0, -2.4 * u, 5.4 * u, 5.6 * u, 'rgb(190 240 255 / 0.55)', INK, 0.5 * u);
  c.beginPath();
  c.ellipse(0, 1.2 * u, 11 * u, 3.6 * u, 0, 0, TAU);
  c.fillStyle = '#aeb9cc';
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = color;
  c.fillRect(-12 * u, 1.4 * u, 24 * u, 5 * u);
  c.restore();
  c.strokeStyle = INK;
  c.lineWidth = 0.6 * u;
  c.stroke();
  for (let i = -2; i <= 2; i++) {
    const on = (Math.floor(time * 2) + i + 2) % 2 === 0;
    ellipse(c, i * 3.9 * u, (1.9 - Math.abs(i) * 0.35) * u, 0.85 * u, 0.75 * u, on ? '#fff3a8' : '#e0a92e', INK, 0.3 * u);
  }
}
/** Where a face goes in a UFO's dome, and its size, in units. */
export const UFO_FACE = { y: -3, r: 3.7 };

/** A bomb centered on 0,0, `r` from its middle to its edge. */
export function drawBomb(c: C, r: number, blink: boolean) {
  c.fillStyle = INK;
  c.fillRect(-r * 0.35, -r * 1.35, r * 0.7, r * 0.6);
  ellipse(c, 0, 0, r, r, blink ? '#ff5a3c' : '#3b4358', INK, r * 0.2);
  ellipse(c, -r * 0.35, -r * 0.35, r * 0.25, r * 0.2, 'rgb(255 255 255 / 0.7)');
}

/** The night, still: stars, a moon, hills, and the strip of ground from `ground` down, `w` by `h` pixels. */
export function drawLand(c: C, w: number, h: number, ground: number) {
  const sky = c.createLinearGradient(0, 0, 0, ground);
  sky.addColorStop(0, '#0f1230');
  sky.addColorStop(0.7, '#2c2a66');
  sky.addColorStop(1, '#5a3f86');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  const s = h / 100;
  for (let i = 0; i < 90; i++) {
    const r = (0.13 + (i % 3) * 0.07) * s;
    ellipse(c, ((i * 0.618034) % 1) * w, ((i * 0.754878) % 1) * ground * 0.85, r, r, 'rgb(255 255 255 / 0.6)');
  }
  ellipse(c, w * 0.8, ground * 0.36, 7 * s, 7 * s, '#f3ecd0');
  for (const [x, y, r] of [[-2, -2, 1.5], [2.4, 1, 1.1], [-0.8, 3, 0.8]] as const) ellipse(c, w * 0.8 + x * s, ground * 0.36 + y * s, r * s, r * s, '#ddd3b0');
  // Two lines of hills.
  for (const [color, tall, waves, shift] of [['#2b2a5c', 17, 2.6, 0.4], ['#1f3150', 9, 4.3, 2.1]] as const) {
    c.beginPath();
    c.moveTo(0, ground + 2);
    for (let i = 0; i <= 60; i++) {
      const at = (i / 60) * Math.PI * waves + shift;
      c.lineTo((i / 60) * w, ground - tall * s * (0.62 + 0.38 * Math.sin(at) + 0.12 * Math.sin(at * 2.7)));
    }
    c.lineTo(w, ground + 2);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  const grass = c.createLinearGradient(0, ground, 0, h);
  grass.addColorStop(0, '#2f7a4c');
  grass.addColorStop(1, '#4c9c5c');
  c.fillStyle = grass;
  c.fillRect(0, ground, w, h - ground);
  c.fillStyle = '#1f5a40';
  c.fillRect(0, ground, w, 0.7 * s);
  for (let i = 0; i < 60; i++) {
    const x = ((i * 0.618034 + 0.2) % 1) * w;
    const y = ground + 2.5 * s + ((i * 0.754878) % 1) * (h - ground - 4 * s);
    c.strokeStyle = '#2a6b42';
    c.lineWidth = 0.35 * s;
    c.beginPath();
    for (const d of [-1, 0, 1]) (c.moveTo(x, y), c.lineTo(x + d * 0.7 * s, y - 1.4 * s));
    c.stroke();
  }
}

/** A round hay bale standing on `y`, `r` across from its middle: where the ground ends. */
export function drawBale(c: C, x: number, y: number, r: number) {
  ellipse(c, x, y, r * 1.1, r * 0.25, 'rgb(10 20 20 / 0.4)');
  for (const [k, fill] of [[1, '#d9a441'], [0.68, '#e8bd62'], [0.34, '#d9a441']] as const) ellipse(c, x, y - r, r * k, r * k, fill, INK, r * 0.09);
}

export function SaucerIcon({ className }: { className?: string }) {
  const line = { stroke: INK, strokeWidth: 3.5, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <rect y="83" width="100" height="17" fill="#3f8a52" />
      <rect x="24" y="83" width="52" height="17" fill="#ff5a3c" stroke="#ffe14d" strokeWidth="3" />
      <path d="M33 47L24 83H76L67 47Z" fill="#fff3a8" fillOpacity="0.45" />
      <path d="M29 34a21 23 0 0 1 42 0v6H29Z" fill="#bfeeff" {...line} />
      <ellipse cx="50" cy="42" rx="44" ry="14" fill="#8b5cf6" {...line} />
      <path d="M8 40a42 10 0 0 0 84 0a42 13 0 0 0-84 0" fill="#c3cbdb" />
      <ellipse cx="50" cy="42" rx="44" ry="14" fill="none" {...line} />
      {[20, 40, 60, 80].map((x) => (
        <circle key={x} cx={x} cy={x === 20 || x === 80 ? 45 : 49} r="3.8" fill="#ffd84d" stroke={INK} strokeWidth="2" />
      ))}
      <rect x="46" y="56" width="8" height="8" fill={INK} />
      <circle cx="50" cy="70" r="9.5" fill="#3b4358" {...line} />
      <circle cx="46.5" cy="66.5" r="2.5" fill="#fff" />
    </svg>
  );
}
