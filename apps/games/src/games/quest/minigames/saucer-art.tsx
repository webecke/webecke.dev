/**
 * Saucer Attack's pictures, drawn in code: the field, the UFOs, the goats and the bombs on the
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

/** The field with its hedge, still, `w` by `h` pixels with the grass at `m` in from each edge. */
export function drawField(c: C, w: number, h: number, m: number) {
  c.fillStyle = '#16402f';
  c.beginPath();
  c.roundRect(0, 0, w, h, m * 1.4);
  c.fill();
  // The hedge, in tufts.
  const tuft = (x: number, y: number, i: number) => ellipse(c, x, y, m * 0.62, m * 0.56, i % 2 ? '#1f5a40' : '#1a4d37');
  const across = Math.round((w - m) / (m * 0.8));
  const down = Math.round((h - m) / (m * 0.8));
  for (let i = 0; i <= across; i++) for (const y of [m * 0.55, h - m * 0.55]) tuft(m / 2 + (i * (w - m)) / across, y, i);
  for (let i = 0; i <= down; i++) for (const x of [m * 0.55, w - m * 0.55]) tuft(x, m / 2 + (i * (h - m)) / down, i);
  c.save();
  c.beginPath();
  c.roundRect(m, m, w - 2 * m, h - 2 * m, m * 0.7);
  c.clip();
  // Mown stripes, moonlight, and a few flowers.
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    c.fillStyle = i % 2 ? '#3f8a52' : '#47955a';
    c.fillRect(m + (i * (w - 2 * m)) / stripes, m, (w - 2 * m) / stripes + 1, h - 2 * m);
  }
  const moon = c.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, w * 0.6);
  moon.addColorStop(0, 'rgb(220 240 255 / 0.12)');
  moon.addColorStop(1, 'rgb(10 20 60 / 0.35)');
  c.fillStyle = moon;
  c.fillRect(m, m, w, h);
  for (let i = 0; i < 46; i++) {
    const x = m * 1.4 + ((i * 0.618034) % 1) * (w - m * 2.8);
    const y = m * 1.4 + ((i * 0.754878) % 1) * (h - m * 2.8);
    if (i % 3) {
      c.strokeStyle = '#2f7344';
      c.lineWidth = m * 0.07;
      c.beginPath();
      for (const d of [-1, 0, 1]) (c.moveTo(x, y), c.lineTo(x + d * m * 0.14, y - m * 0.3));
      c.stroke();
    } else ellipse(c, x, y, m * 0.09, m * 0.08, ['#f7e6a2', '#e9d5ff', '#ffffff'][i % 9 / 3 | 0]!);
  }
  c.restore();
}

export function SaucerIcon({ className }: { className?: string }) {
  const line = { stroke: INK, strokeWidth: 3.5, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <ellipse cx="50" cy="87" rx="30" ry="9" fill="#ff5a3c" fillOpacity="0.35" stroke="#ff5a3c" strokeWidth="4" />
      <path d="M31 47L18 84H82L69 47Z" fill="#fff3a8" fillOpacity="0.45" />
      <path d="M29 34a21 23 0 0 1 42 0v6H29Z" fill="#bfeeff" {...line} />
      <ellipse cx="50" cy="42" rx="44" ry="14" fill="#8b5cf6" {...line} />
      <path d="M8 40a42 10 0 0 0 84 0a42 13 0 0 0-84 0" fill="#c3cbdb" />
      <ellipse cx="50" cy="42" rx="44" ry="14" fill="none" {...line} />
      {[20, 40, 60, 80].map((x) => (
        <circle key={x} cx={x} cy={x === 20 || x === 80 ? 45 : 49} r="3.8" fill="#ffd84d" stroke={INK} strokeWidth="2" />
      ))}
      <rect x="46" y="57" width="8" height="8" fill={INK} />
      <circle cx="50" cy="72" r="10" fill="#3b4358" {...line} />
      <circle cx="46.5" cy="68.5" r="2.5" fill="#fff" />
    </svg>
  );
}
