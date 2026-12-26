/**
 * How the pick step's TV (Picking.tsx) lays out its cards: how many across, how big each card
 * is and where it stands, and the sizes inside it, for however many teams and people there
 * are and however big the screen. Pure, in rem (the TV's root font size grows with the
 * screen, src/tv.ts), so it's tested on its own (tests/quest-pick-layout.test.ts).
 *
 * A card is **tall** (its piece over its people) or **wide** (its piece beside them),
 * whichever shows the piece and faces biggest in the room there is. The cards stand in a grid
 * centered in the space, the last row centered under the others, and never grow past a
 * comfortable size, so one team is one card in the middle, not a box across the screen.
 */

export type CardShape = 'tall' | 'wide';

/** The sizes inside a card, in rem. */
export interface CardParts {
  /** Padding inside the card. */
  pad: number;
  /** Space between the card's parts. */
  gap: number;
  /** The hero's box (a piece, or in The Library a person's picture): its width and height. */
  heroW: number;
  heroH: number;
  /** The piece's height (a piece is 1.46 times as tall as wide), or the picture's size. */
  hero: number;
  /** Each face (a person's picture) and its name's font size; 0 faces in The Library. */
  face: number;
  name: number;
  /** How many faces stand in a row, the width each face's name gets, and the space between rows. */
  perRow: number;
  chipW: number;
  rowGap: number;
  /** The width and height the people (faces and names, or The Library's name) and the pill take. */
  peopleW: number;
  peopleH: number;
  /** The Ready pill's height (its font is about half). */
  status: number;
}

export interface CardSpot {
  x: number;
  y: number;
}

export interface PickGrid {
  shape: CardShape;
  cols: number;
  rows: number;
  /** Each card's width and height, and the space between cards. */
  w: number;
  h: number;
  gap: number;
  parts: CardParts;
  /** Where each card's top left corner stands, in the space given, in order. */
  spots: CardSpot[];
}

/** The widest and narrowest a card gets (width over height), by shape. */
const ASPECT: Record<CardShape, [number, number]> = { tall: [0.7, 0.95], wide: [1.3, 2.1] };
/** The biggest a card gets, so one team doesn't fill the screen. */
const MAX_H: Record<CardShape, number> = { tall: 26, wide: 20 };
/** Past these a bigger piece or face looks no better from the couch. */
export const HERO_CAP = 16;
export const FACE_CAP = 6;
const FACE_SMALL = 2.6;
/** A piece's height over its width (tokens.tsx's viewBox). */
const PIECE_TALL = 1.46;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** A face's ring and glow reach past it (`.quest-portrait`), so faces keep this much apart. */
const RING = 0.9;
/** The narrowest a name gets, so a short one still reads whole. */
const NAME_MIN_W = 3.4;

/**
 * The faces of a team's `slots` people (and room for more), as big as they fit in `w` by `h`:
 * one row, or wrapped. Each face has its name under it.
 */
function fitFaces(slots: number, w: number, h: number) {
  let best = { face: 0, perRow: 1, chipW: 0, name: 0.85, rows: 1 };
  const gy = faceRowGap(h);
  for (let perRow = 1; perRow <= slots; perRow++) {
    const rows = Math.ceil(slots / perRow);
    const cellW = w / perRow;
    if (perRow > 1 && cellW < NAME_MIN_W) break;
    const rowH = (h - (rows - 1) * gy) / rows;
    // A row is the face, a little space and its name (0.3 of the face, at least 0.85, at 1.15 line height).
    const face = Math.min((rowH - 0.25) / 1.345, rowH - 0.25 - 0.85 * 1.15, cellW - RING, FACE_CAP * 1.25);
    const chipW = Math.min(cellW, Math.max(face * 1.5, NAME_MIN_W));
    // A name's font goes with its face, small enough that a short name with the host's crown fits.
    if (face > best.face + 0.01) best = { face, perRow, chipW, name: clamp(Math.min(face * 0.3, chipW / 5), 0.85, 1.9), rows };
  }
  const face = Math.max(0, best.face);
  return { ...best, face, rowGap: gy, h: best.rows * (face + 0.25 + best.name * 1.15) + (best.rows - 1) * gy, w: best.perRow * best.chipW };
}

/** The space between rows of faces in `h` of room. */
const faceRowGap = (h: number) => clamp(h * 0.05, 0.2, 0.6);

/** About how wide the pill gets ("Ann is picking…", "Ready!"), from its height. */
const pillW = (status: number, solo: boolean) => status * (solo ? 4 : 6.5);

/**
 * The sizes inside a `w` by `h` card. `slots` is how many people it has room for (a team's
 * most, 1 solo); in The Library (`library`) the hero is the person's own picture, with their
 * name under it and their piece in the pill.
 */
export function cardParts(w: number, h: number, shape: CardShape, slots: number, library = false): CardParts {
  const pad = clamp(Math.min(w, h) * 0.065, 0.5, 1.5);
  const iw = w - pad * 2;
  const ih = h - pad * 2;
  const gap = clamp(ih * 0.045, 0.3, 1);
  const status = clamp(ih * (shape === 'tall' ? 0.11 : 0.15), 1.8, 2.8);
  const pill = pillW(status, slots === 1);
  if (library) {
    // The picture, the name, the pill.
    const name = clamp(Math.min(ih * 0.1, iw / 6), 1.2, 2.6);
    const peopleH = name * 1.15 + gap + status;
    if (shape === 'tall') {
      const hero = Math.max(0, Math.min(ih - peopleH - gap, iw * 0.82));
      return { pad, gap, heroW: iw, heroH: hero, hero, face: 0, name, perRow: 1, chipW: iw, rowGap: 0, peopleW: iw, peopleH, status };
    }
    const hero = Math.max(0, Math.min(ih, iw * 0.45));
    const room = iw - hero - gap * 1.5;
    return { pad, gap, heroW: hero, heroH: ih, hero, face: 0, name, perRow: 1, chipW: room, rowGap: 0, peopleW: Math.min(room, Math.max(name * 6, pill)), peopleH, status };
  }
  if (shape === 'tall') {
    const heroH = ih * 0.5;
    const hero = Math.min(heroH, iw * 0.9 * PIECE_TALL);
    const f = fitFaces(slots, iw, ih - heroH - status - gap * 2);
    return { pad, gap, heroW: iw, heroH, hero, face: f.face, name: f.name, perRow: f.perRow, chipW: f.chipW, rowGap: f.rowGap, peopleW: iw, peopleH: f.h + gap + status, status };
  }
  // A team of three leaves its people a little more of the card.
  const hero = Math.min(ih, iw * (slots >= 3 ? 0.34 : 0.4) * PIECE_TALL);
  const heroW = hero / PIECE_TALL;
  const room = iw - heroW - gap * 1.5;
  const f = fitFaces(slots, room, ih - status - gap);
  return {
    pad,
    gap,
    heroW,
    heroH: ih,
    hero,
    face: f.face,
    name: f.name,
    perRow: f.perRow,
    chipW: f.chipW,
    rowGap: f.rowGap,
    peopleW: Math.min(room, Math.max(f.w, pill)),
    peopleH: f.h + gap + status,
    status,
  };
}

/**
 * The card shrunk to what's in it, so nothing floats in empty space: a wide card as wide as
 * its piece and people, a tall one as tall as them, never past its shape's proportions.
 */
function snug(shape: CardShape, w: number, h: number, p: CardParts) {
  const [lo, hi] = ASPECT[shape];
  if (shape === 'wide') return { w: Math.max(Math.min(w, p.pad * 2 + p.heroW + p.gap * 1.5 + p.peopleW), h * lo), h };
  return { w, h: Math.max(Math.min(h, p.pad * 2 + p.heroH + p.gap + p.peopleH), w / hi) };
}

/** How good a card looks from the couch: its piece and faces, up to the size that stops mattering. */
function score(p: CardParts, library: boolean) {
  if (library) return Math.min(p.hero, HERO_CAP) + Math.min(p.name, 2.2) * 2;
  // Faces too small to tell apart from the couch cost twice over.
  return Math.min(p.hero, HERO_CAP) + 1.3 * Math.min(p.face, FACE_CAP) - 2 * Math.max(0, FACE_SMALL - p.face);
}

/** The biggest card of `shape` that fits a `cellW` by `cellH` cell, kept to its shape's proportions. */
function fitCard(shape: CardShape, cellW: number, cellH: number) {
  const [lo, hi] = ASPECT[shape];
  let h = Math.min(cellH, MAX_H[shape]);
  let w = Math.min(cellW, h * hi);
  if (w / h < lo) h = w / lo;
  w = Math.min(w, h * hi);
  return { w, h };
}

/** Rows of `cols` cards, the last row shorter: where each of `n` cards stands, centered in `areaW` by `areaH`. */
function place(n: number, cols: number, w: number, h: number, gap: number, areaW: number, areaH: number): CardSpot[] {
  const rows = Math.ceil(n / cols);
  const top = (areaH - (rows * h + (rows - 1) * gap)) / 2;
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols);
    const inRow = row === rows - 1 ? n - row * cols : cols;
    const left = (areaW - (inRow * w + (inRow - 1) * gap)) / 2;
    return { x: left + (i % cols) * (w + gap), y: top + row * (h + gap) };
  });
}

/**
 * The grid for `n` cards in a `areaW` by `areaH` space (rem): the shape, how many across, each
 * card's size and spot. `slots` is the most people on a team (1 solo).
 */
export function pickGrid(n: number, areaW: number, areaH: number, slots: number, library = false): PickGrid {
  const count = Math.max(1, n);
  const gap = count > 4 ? 1.2 : 1.6;
  let best: (PickGrid & { score: number }) | null = null;
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    // No row left with less than half a row's cards, unless it's all one row (5 is 3 and 2, not 4 and 1).
    if (rows > 1 && count - (rows - 1) * cols < Math.ceil(cols / 2)) continue;
    const cellW = (areaW - (cols - 1) * gap) / cols;
    const cellH = (areaH - (rows - 1) * gap) / rows;
    if (cellW <= 0 || cellH <= 0) continue;
    // In The Library the person's picture leads, over their name: tall cards only.
    for (const shape of library ? (['tall'] as const) : (['tall', 'wide'] as const)) {
      let { w, h } = fitCard(shape, cellW, cellH);
      let parts = cardParts(w, h, shape, slots, library);
      // Past the piece's cap, the card shrinks to fit it: nothing grows only to fill the screen.
      if (parts.hero > HERO_CAP) {
        const k = HERO_CAP / parts.hero;
        w *= k;
        h *= k;
        parts = cardParts(w, h, shape, slots, library);
      }
      ({ w, h } = snug(shape, w, h, parts));
      const s = score(parts, library);
      if (!best || s > best.score + 0.05) best = { shape, cols, rows, w, h, gap, parts, spots: [], score: s };
    }
  }
  if (!best) {
    const w = Math.max(1, areaW);
    const h = Math.max(1, areaH);
    return { shape: 'wide', cols: 1, rows: 1, w, h, gap, parts: cardParts(w, h, 'wide', slots, library), spots: [{ x: 0, y: 0 }] };
  }
  const { score: _, ...grid } = best;
  return { ...grid, spots: place(count, grid.cols, grid.w, grid.h, gap, areaW, areaH) };
}

export interface WaitingGrid {
  cols: number;
  /** Each face and its name's font size, and the width each gets. */
  face: number;
  name: number;
  chipW: number;
  /** The panel's width and height (as tall as its faces need, up to the room there is). */
  w: number;
  h: number;
}

/** The waiting panel's heading, padding and the space between faces, in rem. */
export const WAITING = { head: 2.6, pad: 1.1, gx: 0.6, gy: 0.5 } as const;

/** The narrowest the waiting panel gets, so its heading fits. */
const WAITING_MIN_W = 15;

/**
 * The people not on a team yet, as a panel at the side `h` tall and at most `maxW` wide: as
 * few columns of faces (each with its name under it) as show them nearly as big as they can
 * be (up to `cap`), so the panel stays narrow and leaves the room to the teams.
 */
export function waitingGrid(m: number, h: number, maxW: number, cap = 4.2): WaitingGrid {
  const { head, pad, gx, gy } = WAITING;
  const inner = h - head - pad * 2;
  const options: WaitingGrid[] = [];
  for (let cols = 1; cols <= Math.max(1, m); cols++) {
    const rows = Math.ceil(m / cols);
    const rowH = (inner - (rows - 1) * gy) / rows;
    const byH = (rowH - 0.25) / 1.345;
    // A name gets a little more room than its face.
    const colW = (maxW - pad * 2 - (cols - 1) * gx) / cols;
    const face = Math.max(0, Math.min(byH, colW / 1.4, cap));
    const chipW = Math.max(face * 1.4, Math.min(NAME_MIN_W, colW));
    const w = clamp(cols * chipW + (cols - 1) * gx + pad * 2, Math.min(WAITING_MIN_W, maxW), maxW);
    const name = clamp(face * 0.3, 0.85, 1.4);
    const tall = head + pad * 2 + rows * (face + 0.25 + name * 1.15) + (rows - 1) * gy;
    options.push({ cols, face, name, chipW, w, h: Math.min(h, Math.max(tall, 12)) });
  }
  const biggest = Math.max(...options.map((o) => o.face));
  return options.find((o) => o.face >= biggest * 0.85 && o.cols * o.chipW + (o.cols - 1) * gx + pad * 2 <= maxW + 0.01) ?? options.reduce((a, b) => (b.face > a.face ? b : a));
}
