/**
 * Screenshots a builder sends the bot. Every picture is redrawn here as a JPEG before it
 * goes: a phone's screenshot is often over the 1 MB the Worker takes, and redrawing drops
 * whatever else the file carried (a photo's location, for one). The Worker still checks
 * what arrives (worker/images.ts).
 */
import { MAX_SCREENSHOT_BYTES } from '../shared/build';

/** Longest side, then quality, tried in turn until the picture fits. */
const STEPS: readonly [number, number][] = [
  [2000, 0.85],
  [1600, 0.8],
  [1280, 0.75],
  [1000, 0.7],
];

export async function shrinkScreenshot(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('Couldn’t open that picture. Try a screenshot (PNG or JPEG).');
  }
  try {
    for (const [side, quality] of STEPS) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const g = canvas.getContext('2d');
      if (!g) break;
      // JPEG has no see-through parts; fill them white rather than black.
      g.fillStyle = '#fff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
      if (blob && blob.size <= MAX_SCREENSHOT_BYTES) return blob;
    }
  } finally {
    bitmap.close();
  }
  throw new Error('That picture is too big to send. Try cropping it.');
}

/** A body for the API: JSON, or a form carrying the screenshots when there are any. */
export function withScreenshots(fields: Record<string, string>, shots: readonly Blob[]): string | FormData {
  if (!shots.length) return JSON.stringify(fields);
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  shots.forEach((s, i) => form.append('screenshot', s, `screenshot-${i + 1}.jpg`));
  return form;
}
