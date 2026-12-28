/**
 * StitchCast API. Anyone signed in can read and update every family blanket.
 * People are stored as user ids; the page looks names up with usePeople().
 *
 *   GET    /api/projects
 *   POST   /api/projects
 *   GET    /api/projects/:id
 *   PUT    /api/projects/:id
 *   DELETE /api/projects/:id
 *   POST   /api/projects/:id/ranges
 *   PUT    /api/projects/:id/ranges/:rangeId
 *   DELETE /api/projects/:id/ranges/:rangeId
 *   POST   /api/projects/:id/entries
 *   PUT    /api/projects/:id/entries/:entryId
 *   PATCH  /api/projects/:id/entries/:entryId
 *   DELETE /api/projects/:id/entries/:entryId
 */
import type { WebeckeUser } from '@webecke/sdk';
import {
  DEFAULT_ROWS_PER_DAY,
  DEFAULT_STITCHES_PER_ROW,
  DEFAULT_YARN_BANDS,
  MAX_ENTRY_NOTES,
  MAX_HOOK_SIZE,
  MAX_NOTES,
  MAX_PROJECT_NAME,
  MAX_ROWS_COUNT,
  MAX_ROWS_PER_DAY,
  MAX_STITCHES,
  MAX_TEMP,
  MAX_YARN_NAME,
  MAX_YARN_WEIGHT,
  MAX_YEAR,
  MIN_ENTRY_DATE,
  MIN_ROWS_COUNT,
  MIN_ROWS_PER_DAY,
  MIN_STITCHES,
  MIN_TEMP,
  MIN_YEAR,
  asInt,
  cleanOptional,
  cleanText,
  isDay,
  latestAllowedDate,
  matchYarn,
  normalizeHex,
  projectStats,
  type DayEntry,
  type EntryInput,
  type ProjectInput,
  type ProjectState,
  type ProjectSummary,
  type RangeInput,
  type YarnRange,
} from '../shared/stitchcast';
import type { Env } from './env';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
const fail = (status: number, error: string) => json({ error }, status);

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

type ProjectRow = {
  id: string;
  name: string;
  year: number;
  stitchesPerRow: number;
  rowsPerDay: number;
  yarnWeight: string | null;
  hookSize: string | null;
  notes: string | null;
  createdBy: string;
  createdAt: string;
};

type RangeRow = {
  id: string;
  minTemp: number | null;
  maxTemp: number | null;
  yarnName: string;
  colorHex: string;
  sortOrder: number;
};

type EntryRow = {
  id: string;
  entryDate: string;
  highTemp: number;
  rowsCount: number;
  crocheted: number;
  notes: string | null;
  updatedBy: string;
  updatedAt: string;
};

const PROJECT_SELECT = `select id, name, year, stitches_per_row as stitchesPerRow, rows_per_day as rowsPerDay,
  yarn_weight as yarnWeight, hook_size as hookSize, notes, created_by as createdBy, created_at as createdAt
  from projects`;

function asProject(row: ProjectRow): ProjectSummary {
  return { ...row };
}

function asEntry(row: EntryRow): DayEntry {
  return { ...row, crocheted: row.crocheted === 1 };
}

async function listProjects(db: D1Database): Promise<ProjectSummary[]> {
  const { results } = await db.prepare(`${PROJECT_SELECT} order by year desc, name collate nocase, id`).all<ProjectRow>();
  return results.map(asProject);
}

async function loadProject(db: D1Database, id: string): Promise<ProjectState | null> {
  const row = await db.prepare(`${PROJECT_SELECT} where id = ?`).bind(id).first<ProjectRow>();
  if (!row) return null;
  const [ranges, entries] = await db.batch<RangeRow | EntryRow>([
    db
      .prepare(
        `select id, min_temp as minTemp, max_temp as maxTemp, yarn_name as yarnName, color_hex as colorHex, sort_order as sortOrder
         from yarn_ranges where project_id = ? order by sort_order, id`,
      )
      .bind(id),
    db
      .prepare(
        `select id, entry_date as entryDate, high_temp as highTemp, rows_count as rowsCount, crocheted, notes,
                updated_by as updatedBy, updated_at as updatedAt
         from day_entries where project_id = ? order by entry_date, id`,
      )
      .bind(id),
  ]);
  const rangeRows = (ranges!.results as RangeRow[]).map((r) => ({ ...r, dayCount: 0 }));
  const entryRows = (entries!.results as EntryRow[]).map(asEntry);
  const counted: YarnRange[] = rangeRows.map((range) => ({
    ...range,
    dayCount: entryRows.filter((entry) => matchYarn(entry.highTemp, rangeRows)?.id === range.id).length,
  }));
  return {
    project: asProject(row),
    ranges: counted,
    entries: entryRows,
    stats: projectStats(entryRows, row.stitchesPerRow),
  };
}


/** Crocheted days stay one block from the oldest day. Later days still waiting stay at the bottom. */
async function keepCrochetInOrder(
  db: D1Database,
  projectId: string,
  entryDate: string,
  crocheted: boolean,
  userId: string,
  now: string,
) {
  if (crocheted) {
    await db
      .prepare(
        `update day_entries set crocheted = 1, updated_by = ?, updated_at = ?
         where project_id = ? and entry_date < ? and crocheted = 0`,
      )
      .bind(userId, now, projectId, entryDate)
      .run();
  } else {
    await db
      .prepare(
        `update day_entries set crocheted = 0, updated_by = ?, updated_at = ?
         where project_id = ? and entry_date > ? and crocheted = 1`,
      )
      .bind(userId, now, projectId, entryDate)
      .run();
  }
}

function readBody(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

function parseTempBound(value: unknown): number | null | 'bad' {
  if (value === null || value === undefined || value === '') return null;
  const n = asInt(value);
  if (n === null || n < MIN_TEMP || n > MAX_TEMP) return 'bad';
  return n;
}

function checkProject(raw: unknown, partial: boolean): ProjectInput | string {
  const body = readBody(raw);
  const name = body.name === undefined && partial ? undefined : cleanText(body.name, MAX_PROJECT_NAME);
  if (name === null || (name === undefined && !partial)) return `Give the blanket a name, up to ${MAX_PROJECT_NAME} characters.`;

  const year = body.year === undefined && partial ? undefined : asInt(body.year);
  if (year === null || (year === undefined && !partial) || (typeof year === 'number' && (year < MIN_YEAR || year > MAX_YEAR))) {
    return `Pick a year from ${MIN_YEAR} to ${MAX_YEAR}.`;
  }

  const stitches = body.stitchesPerRow === undefined && partial ? undefined : asInt(body.stitchesPerRow ?? DEFAULT_STITCHES_PER_ROW);
  if (
    stitches === null ||
    (stitches === undefined && !partial) ||
    (typeof stitches === 'number' && (stitches < MIN_STITCHES || stitches > MAX_STITCHES))
  ) {
    return `Stitches per row must be ${MIN_STITCHES}–${MAX_STITCHES}.`;
  }

  const rows = body.rowsPerDay === undefined && partial ? undefined : asInt(body.rowsPerDay ?? DEFAULT_ROWS_PER_DAY);
  if (rows === null || (rows === undefined && !partial) || (typeof rows === 'number' && (rows < MIN_ROWS_PER_DAY || rows > MAX_ROWS_PER_DAY))) {
    return `Rows per day must be ${MIN_ROWS_PER_DAY}–${MAX_ROWS_PER_DAY}.`;
  }

  const yarnWeight = body.yarnWeight === undefined && partial ? undefined : (cleanOptional(body.yarnWeight ?? null, MAX_YARN_WEIGHT) ?? null);
  if (body.yarnWeight !== undefined && body.yarnWeight !== null && String(body.yarnWeight).trim() && yarnWeight === null) {
    return `Keep yarn weight under ${MAX_YARN_WEIGHT} characters.`;
  }
  const hookSize = body.hookSize === undefined && partial ? undefined : (cleanOptional(body.hookSize ?? null, MAX_HOOK_SIZE) ?? null);
  if (body.hookSize !== undefined && body.hookSize !== null && String(body.hookSize).trim() && hookSize === null) {
    return `Keep hook size under ${MAX_HOOK_SIZE} characters.`;
  }
  const notes = body.notes === undefined && partial ? undefined : (cleanOptional(body.notes ?? null, MAX_NOTES) ?? null);
  if (body.notes !== undefined && body.notes !== null && String(body.notes).trim() && notes === null) {
    return `Keep notes under ${MAX_NOTES} characters.`;
  }

  return {
    name: name ?? '',
    year: year ?? 0,
    stitchesPerRow: stitches ?? DEFAULT_STITCHES_PER_ROW,
    rowsPerDay: rows ?? DEFAULT_ROWS_PER_DAY,
    yarnWeight: yarnWeight ?? null,
    hookSize: hookSize ?? null,
    notes: notes ?? null,
  };
}

function checkRange(raw: unknown): RangeInput | string {
  const body = readBody(raw);
  const yarnName = cleanText(body.yarnName, MAX_YARN_NAME);
  if (!yarnName) return `Name the yarn, up to ${MAX_YARN_NAME} characters.`;
  const colorHex = normalizeHex(body.colorHex);
  if (!colorHex) return 'Pick a yarn color.';
  const minTemp = parseTempBound(body.minTemp);
  const maxTemp = parseTempBound(body.maxTemp);
  if (minTemp === 'bad' || maxTemp === 'bad') return `Temperatures must be whole degrees from ${MIN_TEMP} to ${MAX_TEMP}.`;
  if (minTemp === null && maxTemp === null) return 'Set a low, a high, or both.';
  if (minTemp !== null && maxTemp !== null && minTemp > maxTemp) return 'The low temperature cannot be above the high.';
  return { minTemp, maxTemp, yarnName, colorHex };
}

function asBool(value: unknown): boolean | null {
  if (value === true || value === 1 || value === '1') return true;
  if (value === false || value === 0 || value === '0') return false;
  return null;
}

function checkEntry(raw: unknown, defaultRows: number): EntryInput | string {
  const body = readBody(raw);
  if (!isDay(body.entryDate) || body.entryDate < MIN_ENTRY_DATE) return 'Pick a real date.';
  if (body.entryDate > latestAllowedDate()) return 'Pick a date that has already happened.';
  const highTemp = asInt(body.highTemp);
  if (highTemp === null || highTemp < MIN_TEMP || highTemp > MAX_TEMP) {
    return `Enter the day's high as a whole number from ${MIN_TEMP} to ${MAX_TEMP}°F.`;
  }
  const rowsCount = body.rowsCount === undefined || body.rowsCount === null || body.rowsCount === '' ? defaultRows : asInt(body.rowsCount);
  if (rowsCount === null || rowsCount < MIN_ROWS_COUNT || rowsCount > MAX_ROWS_COUNT) {
    return `Rows must be ${MIN_ROWS_COUNT}–${MAX_ROWS_COUNT}.`;
  }
  const crocheted = body.crocheted === undefined ? false : asBool(body.crocheted);
  if (crocheted === null) return 'Say whether this day is crocheted.';
  const notes = cleanOptional(body.notes ?? null, MAX_ENTRY_NOTES);
  if (body.notes !== undefined && body.notes !== null && String(body.notes).trim() && (notes === undefined || notes === null)) {
    if (String(body.notes).trim()) return `Keep notes under ${MAX_ENTRY_NOTES} characters.`;
  }
  return { entryDate: body.entryDate, highTemp, rowsCount, crocheted, notes: notes ?? null };
}

function seedRanges(db: D1Database, projectId: string): D1PreparedStatement[] {
  return DEFAULT_YARN_BANDS.map((band, i) =>
    db
      .prepare(
        `insert into yarn_ranges (id, project_id, min_temp, max_temp, yarn_name, color_hex, sort_order)
         values (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(crypto.randomUUID(), projectId, band.minTemp, band.maxTemp, band.yarnName, band.colorHex, i),
  );
}

async function projectOr404(db: D1Database, id: string): Promise<ProjectSummary | Response> {
  const row = await db.prepare(`${PROJECT_SELECT} where id = ?`).bind(id).first<ProjectRow>();
  return row ? asProject(row) : fail(404, 'That blanket is gone.');
}

export async function handleApi(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  if (!user) return fail(401, 'Sign in first.');
  const db = env.DB;
  const { method } = request;
  const { pathname } = new URL(request.url);

  if (pathname === '/api/projects' && method === 'GET') {
    return json({ projects: await listProjects(db) });
  }

  if (pathname === '/api/projects' && method === 'POST') {
    const input = checkProject(await request.json().catch(() => null), false);
    if (typeof input === 'string') return fail(400, input);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.batch([
      db
        .prepare(
          `insert into projects (id, name, year, stitches_per_row, rows_per_day, yarn_weight, hook_size, notes, created_by, created_at, updated_at)
           values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(id, input.name, input.year, input.stitchesPerRow, input.rowsPerDay, input.yarnWeight, input.hookSize, input.notes, user.id, now, now),
      ...seedRanges(db, id),
    ]);
    return json(await loadProject(db, id), 201);
  }

  const oneProject = pathname.match(new RegExp(`^/api/projects/(${UUID})$`));
  if (oneProject) {
    const id = oneProject[1]!;
    if (method === 'GET') {
      const state = await loadProject(db, id);
      return state ? json(state) : fail(404, 'That blanket is gone.');
    }
    if (method === 'PUT') {
      const existing = await projectOr404(db, id);
      if (existing instanceof Response) return existing;
      const input = checkProject(await request.json().catch(() => null), false);
      if (typeof input === 'string') return fail(400, input);
      await db
        .prepare(
          `update projects set name = ?, year = ?, stitches_per_row = ?, rows_per_day = ?, yarn_weight = ?, hook_size = ?, notes = ?, updated_at = ?
           where id = ?`,
        )
        .bind(input.name, input.year, input.stitchesPerRow, input.rowsPerDay, input.yarnWeight, input.hookSize, input.notes, new Date().toISOString(), id)
        .run();
      return json(await loadProject(db, id));
    }
    if (method === 'DELETE') {
      const existing = await projectOr404(db, id);
      if (existing instanceof Response) return existing;
      await db.batch([
        db.prepare('delete from day_entries where project_id = ?').bind(id),
        db.prepare('delete from yarn_ranges where project_id = ?').bind(id),
        db.prepare('delete from projects where id = ?').bind(id),
      ]);
      return json({ projects: await listProjects(db) });
    }
  }

  const rangesPath = pathname.match(new RegExp(`^/api/projects/(${UUID})/ranges(?:/(${UUID}))?$`));
  if (rangesPath) {
    const projectId = rangesPath[1]!;
    const rangeId = rangesPath[2];
    const existing = await projectOr404(db, projectId);
    if (existing instanceof Response) return existing;

    if (!rangeId && method === 'POST') {
      const input = checkRange(await request.json().catch(() => null));
      if (typeof input === 'string') return fail(400, input);
      const next = await db.prepare('select coalesce(max(sort_order), -1) + 1 as n from yarn_ranges where project_id = ?').bind(projectId).first<{ n: number }>();
      await db
        .prepare(
          `insert into yarn_ranges (id, project_id, min_temp, max_temp, yarn_name, color_hex, sort_order)
           values (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), projectId, input.minTemp, input.maxTemp, input.yarnName, input.colorHex, next?.n ?? 0)
        .run();
      return json(await loadProject(db, projectId), 201);
    }

    if (rangeId && (method === 'PUT' || method === 'DELETE')) {
      const range = await db.prepare('select id from yarn_ranges where id = ? and project_id = ?').bind(rangeId, projectId).first<{ id: string }>();
      if (!range) return fail(404, 'That yarn band is gone.');
      if (method === 'DELETE') {
        await db.prepare('delete from yarn_ranges where id = ? and project_id = ?').bind(rangeId, projectId).run();
        return json(await loadProject(db, projectId));
      }
      const input = checkRange(await request.json().catch(() => null));
      if (typeof input === 'string') return fail(400, input);
      await db
        .prepare(`update yarn_ranges set min_temp = ?, max_temp = ?, yarn_name = ?, color_hex = ? where id = ? and project_id = ?`)
        .bind(input.minTemp, input.maxTemp, input.yarnName, input.colorHex, rangeId, projectId)
        .run();
      return json(await loadProject(db, projectId));
    }
  }

  const entriesPath = pathname.match(new RegExp(`^/api/projects/(${UUID})/entries(?:/(${UUID}))?$`));
  if (entriesPath) {
    const projectId = entriesPath[1]!;
    const entryId = entriesPath[2];
    const project = await projectOr404(db, projectId);
    if (project instanceof Response) return project;

    if (!entryId && method === 'POST') {
      const input = checkEntry(await request.json().catch(() => null), project.rowsPerDay);
      if (typeof input === 'string') return fail(400, input);
      const taken = await db
        .prepare('select id from day_entries where project_id = ? and entry_date = ?')
        .bind(projectId, input.entryDate)
        .first<{ id: string }>();
      if (taken) return fail(409, 'That day is already logged. Open it to edit.');
      const now = new Date().toISOString();
      await db
        .prepare(
          `insert into day_entries (id, project_id, entry_date, high_temp, rows_count, crocheted, notes, updated_by, updated_at)
           values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), projectId, input.entryDate, input.highTemp, input.rowsCount, input.crocheted ? 1 : 0, input.notes, user.id, now)
        .run();
      await keepCrochetInOrder(db, projectId, input.entryDate, input.crocheted, user.id, now);
      return json(await loadProject(db, projectId), 201);
    }

    if (entryId && (method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      const row = await db
        .prepare(
          `select id, entry_date as entryDate, high_temp as highTemp, rows_count as rowsCount, crocheted, notes,
                  updated_by as updatedBy, updated_at as updatedAt
           from day_entries where id = ? and project_id = ?`,
        )
        .bind(entryId, projectId)
        .first<EntryRow>();
      if (!row) return fail(404, 'That day is gone.');

      if (method === 'DELETE') {
        await db.prepare('delete from day_entries where id = ? and project_id = ?').bind(entryId, projectId).run();
        return json(await loadProject(db, projectId));
      }

      const body = readBody(await request.json().catch(() => null));
      if (method === 'PATCH') {
        const crocheted = asBool(body.crocheted);
        if (crocheted === null) return fail(400, 'Say whether this day is crocheted.');
        const now = new Date().toISOString();
        await db
          .prepare('update day_entries set crocheted = ?, updated_by = ?, updated_at = ? where id = ? and project_id = ?')
          .bind(crocheted ? 1 : 0, user.id, now, entryId, projectId)
          .run();
        await keepCrochetInOrder(db, projectId, row.entryDate, crocheted, user.id, now);
        return json(await loadProject(db, projectId));
      }

      const input = checkEntry(
        {
          entryDate: body.entryDate ?? row.entryDate,
          highTemp: body.highTemp ?? row.highTemp,
          rowsCount: body.rowsCount ?? row.rowsCount,
          crocheted: body.crocheted ?? row.crocheted === 1,
          notes: body.notes === undefined ? row.notes : body.notes,
        },
        project.rowsPerDay,
      );
      if (typeof input === 'string') return fail(400, input);
      const clash = await db
        .prepare('select id from day_entries where project_id = ? and entry_date = ? and id != ?')
        .bind(projectId, input.entryDate, entryId)
        .first<{ id: string }>();
      if (clash) return fail(409, 'That day is already logged.');
      await db
        .prepare(
          `update day_entries set entry_date = ?, high_temp = ?, rows_count = ?, crocheted = ?, notes = ?, updated_by = ?, updated_at = ?
           where id = ? and project_id = ?`,
        )
        .bind(input.entryDate, input.highTemp, input.rowsCount, input.crocheted ? 1 : 0, input.notes, user.id, new Date().toISOString(), entryId, projectId)
        .run();
      await keepCrochetInOrder(db, projectId, input.entryDate, input.crocheted, user.id, new Date().toISOString());
      return json(await loadProject(db, projectId));
    }
  }

  return fail(404, 'Not found');
}
