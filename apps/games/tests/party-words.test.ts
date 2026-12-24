import { describe, expect, it } from 'vitest';
import { listNames } from '../src/party/words';

describe('listNames', () => {
  it('lists every name the way a sentence does', () => {
    expect(listNames([])).toBe('');
    expect(listNames(['Ben'])).toBe('Ben');
    expect(listNames(['Ben', 'Cat'])).toBe('Ben and Cat');
    expect(listNames(['Ben', 'Cat', 'Dan', 'Eve'])).toBe('Ben, Cat, Dan and Eve');
  });

  it('never leaves anyone out of a big team', () => {
    const divers = ['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay', 'Gus', 'Hal'];
    const line = listNames(divers);
    for (const d of divers) expect(line).toContain(d);
    expect(line.endsWith('Gus and Hal')).toBe(true);
  });
});
