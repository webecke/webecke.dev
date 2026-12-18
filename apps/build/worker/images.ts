/**
 * Screenshots, from either door: the bot's (base64 over /mcp) and builders' (uploaded
 * from the page). Only PNG, JPEG or WebP, judged by the bytes themselves, never a name
 * or a type someone claims; the page serves them back with the type found here.
 */
import { MAX_SCREENSHOT_BYTES } from '../shared/build';

export type ImageType = 'image/png' | 'image/jpeg' | 'image/webp';

export interface Image {
  contentType: ImageType;
  bytes: Uint8Array;
}

/** The image's type from its first bytes, or null if it isn't a PNG, JPEG or WebP. */
export function sniffImage(bytes: Uint8Array): ImageType | null {
  const startsWith = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (startsWith(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (startsWith(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  return null;
}

/** Why an image can't be taken, said so the sender can fix it; null if it's fine. */
export function imageProblem(bytes: Uint8Array): string | null {
  if (bytes.length > MAX_SCREENSHOT_BYTES) return `The image is over ${MAX_SCREENSHOT_BYTES / 1_000_000} MB.`;
  if (!sniffImage(bytes)) return 'Send a PNG, JPEG or WebP image.';
  return null;
}

/** Base64 for the bot, in chunks: one String.fromCharCode over a megabyte overflows the stack. */
export function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
