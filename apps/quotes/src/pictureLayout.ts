/** Fits a quote's words into the preview picture: the biggest type that fits, or cut short with "…". */
export interface Line {
  text: string;
  bold: boolean;
  size: number;
  /** Top of the line, from the top of the text. */
  y: number;
}
export type Measure = (text: string, size: number, bold: boolean) => number;

const LINE_HEIGHT = 1.25;
const MAX_SIZE = 104;
// Chats show the picture small, so smaller type than this can't be read.
const MIN_SIZE = 44;

function wrap(text: string, width: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const joined = line ? `${line} ${word}` : word;
      if (measure(joined) <= width) {
        line = joined;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      // A word wider than the picture breaks wherever it has to.
      for (const char of word) {
        if (line && measure(line + char) > width) {
          lines.push(line);
          line = '';
        }
        line += char;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

export function layOut(parts: { text: string; name: string | null }[], width: number, height: number, measure: Measure): { lines: Line[]; height: number } {
  for (let size = MAX_SIZE; ; size -= 4) {
    const lines: Line[] = [];
    let y = 0;
    parts.forEach((part, i) => {
      if (i > 0) y += size * 0.5;
      const add = (text: string, bold: boolean, size: number) => {
        for (const line of wrap(text, width, (t) => measure(t, size, bold))) {
          lines.push({ text: line, bold, size, y });
          y += size * LINE_HEIGHT;
        }
      };
      add(part.text, false, size);
      if (part.name) add(`— ${part.name}`, true, Math.max(size * 0.7, 36));
    });
    if (y <= height) return { lines, height: y };
    if (size > MIN_SIZE) continue;

    const bottom = (l: Line) => l.y + l.size * LINE_HEIGHT;
    const kept = lines.filter((l) => bottom(l) <= height);
    const last = kept.at(-1)!;
    let text = last.text;
    while (text && measure(`${text}…`, last.size, last.bold) > width) text = [...text].slice(0, -1).join('');
    last.text = `${text.trimEnd()}…`;
    return { lines: kept, height: bottom(last) };
  }
}
