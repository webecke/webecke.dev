/**
 * Bowl logos, kept in public/bowls/ (from each bowl's Wikipedia page). A game gets one
 * when its name names the bowl, so a bowl added later (or a semifinal the sync renames
 * "Orange Bowl") picks its logo up by itself once the file is here.
 */
const LOGOS: [RegExp, string][] = [
  [/pop-?tarts/i, 'pop-tarts'],
  [/alamo/i, 'alamo'],
  [/citrus/i, 'citrus'],
  [/\bcure bowl/i, 'cure'],
  [/holiday bowl/i, 'holiday'],
  [/gator bowl/i, 'gator'],
  [/music city/i, 'music-city'],
  [/reliaquest/i, 'reliaquest'],
  [/\bsun bowl/i, 'sun'],
  [/las vegas bowl/i, 'las-vegas'],
  [/peach/i, 'peach'],
  [/rose bowl/i, 'rose'],
  [/fiesta/i, 'fiesta'],
  [/cotton/i, 'cotton'],
  [/orange bowl/i, 'orange'],
  [/sugar/i, 'sugar'],
  [/national championship/i, 'cfp-championship'],
];

export function bowlLogo(name: string): string | null {
  const hit = LOGOS.find(([re]) => re.test(name));
  return hit ? `/bowls/${hit[1]}.png` : null;
}
