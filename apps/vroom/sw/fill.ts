/** sw/sw.js with its version and file list filled in, or null if it lacks the placeholders. */
export function fillServiceWorker(source: string, version: string, files: string[]): string | null {
  const v = 'const VERSION = __VERSION__;';
  const f = 'const FILES = __FILES__;';
  if (!source.includes(v) || !source.includes(f)) return null;
  return source.replace(v, `const VERSION = ${JSON.stringify(version)};`).replace(f, `const FILES = ${JSON.stringify(files)};`);
}
