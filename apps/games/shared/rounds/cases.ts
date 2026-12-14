/**
 * Rounds' built-in cases, in the order the page lists them. Each is a JSON file in
 * cases/ (the shape is RoundsCase in rules.ts); a test checks every one with validateCase
 * and plays every path through it.
 */
import anaphylaxis from './cases/anaphylaxis.json';
import chestPain from './cases/chest-pain-nstemi.json';
import dka from './cases/dka.json';
import meningitis from './cases/meningitis-meningococcal.json';
import stroke from './cases/stroke-lvo.json';
import type { RoundsCase } from './rules';

export const CASES: RoundsCase[] = [meningitis, chestPain, anaphylaxis, stroke, dka] as unknown as RoundsCase[];
