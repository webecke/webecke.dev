/**
 * Draws the picture chats show for a shared quote's link: the note, filling the frame.
 * Drawn here rather than in the Worker so the phone's own fonts cover emoji and any script.
 */
import { NOTE_COLORS, PICTURE_HEIGHT, PICTURE_WIDTH, type QuoteColor } from '../shared/quotes';
import { layOut, type Measure } from './pictureLayout';

const SIDE = 90;
const TOP = 100; // below the pin
const BOTTOM = 60;

/** A null name isn't shown: the picture is public, so accounts' names stay out, as on the page. */
export async function drawPicture(parts: { text: string; name: string | null }[], color: QuoteColor): Promise<Blob> {
  const words = parts.map((p) => `${p.text} ${p.name ?? ''}`).join(' ');
  const font = (size: number, bold: boolean) => `${bold ? 700 : 500} ${size}px Inter, system-ui, sans-serif`;
  // Canvas doesn't wait for fonts. If one can't load, the system's is fine.
  await Promise.all([false, true].map((bold) => document.fonts.load(font(60, bold), `${words}—…`))).catch(() => {});

  const canvas = document.createElement('canvas');
  canvas.width = PICTURE_WIDTH;
  canvas.height = PICTURE_HEIGHT;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = NOTE_COLORS[color];
  ctx.fillRect(0, 0, PICTURE_WIDTH, PICTURE_HEIGHT);

  const [x, y] = [PICTURE_WIDTH / 2, 50];
  ctx.fillStyle = 'rgb(40 10 8 / 0.25)';
  ctx.beginPath();
  ctx.arc(x + 3, y + 6, 24, 0, Math.PI * 2);
  ctx.fill();
  const shine = ctx.createRadialGradient(x - 8, y - 9, 2, x, y, 26);
  shine.addColorStop(0, '#ffb4a8');
  shine.addColorStop(0.45, '#e53935');
  shine.addColorStop(1, '#9b1c1c');
  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.arc(x, y, 24, 0, Math.PI * 2);
  ctx.fill();

  const measure: Measure = (text, size, bold) => {
    ctx.font = font(size, bold);
    return ctx.measureText(text).width;
  };
  const room = PICTURE_HEIGHT - TOP - BOTTOM;
  const { lines, height } = layOut(parts, PICTURE_WIDTH - 2 * SIDE, room, measure);
  ctx.fillStyle = '#2a2118';
  ctx.textBaseline = 'middle';
  for (const line of lines) {
    ctx.font = font(line.size, line.bold);
    ctx.fillText(line.text, SIDE, TOP + (room - height) / 2 + line.y + line.size * 0.625);
  }
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No picture'))), 'image/png'));
}
