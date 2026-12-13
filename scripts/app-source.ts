/**
 * Reads an app's source for check-apps.ts. The source is parsed with TypeScript rather
 * than matched as text, so comments, strings and inner scopes can't pass for code.
 */
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import ts from 'typescript';

export function parseSource(text: string, file: string): ts.SourceFile {
  const kind = /\.[jt]sx$/.test(file) ? ts.ScriptKind.TSX : /\.[cm]?js$/.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
}

const modifiers = (node: ts.Node) => (ts.canHaveModifiers(node) ? (ts.getModifiers(node) ?? []) : []);
const has = (node: ts.Node, kind: ts.SyntaxKind) => modifiers(node).some((m) => m.kind === kind);

/** Names imported plainly from `module`: `import { name }`, not renamed with `as`, not type-only. */
export function plainImports(source: ts.SourceFile, module: string): Set<string> {
  const names = new Set<string>();
  for (const s of source.statements) {
    if (!ts.isImportDeclaration(s) || !ts.isStringLiteral(s.moduleSpecifier) || s.moduleSpecifier.text !== module) continue;
    const clause = s.importClause;
    if (!clause || clause.isTypeOnly || !clause.namedBindings || !ts.isNamedImports(clause.namedBindings)) continue;
    for (const el of clause.namedBindings.elements) if (!el.isTypeOnly && !el.propertyName) names.add(el.name.text);
  }
  return names;
}

/** The expression under any parentheses, `as …` and `satisfies …`. */
function bare(e: ts.Expression): ts.Expression {
  while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e)) e = e.expression;
  return e;
}

const callsWebeckeApp = (e: ts.Expression) => {
  const b = bare(e);
  return ts.isCallExpression(b) && ts.isIdentifier(b.expression) && b.expression.text === 'webeckeApp';
};

/**
 * The default export is webeckeApp(…), imported from the SDK: either directly, or an
 * object that spreads a top-level `const app = webeckeApp(…)` and adds other handlers
 * (`scheduled` for crons), so long as it has no `fetch` of its own to replace the
 * signed-in one, no other spreads and no computed keys.
 */
export function exportsWebeckeApp(source: ts.SourceFile): boolean {
  if (!plainImports(source, '@webecke/sdk/worker').has('webeckeApp')) return false;
  const apps = new Set<string>();
  for (const s of source.statements) {
    if (!ts.isVariableStatement(s) || !(s.declarationList.flags & ts.NodeFlags.Const)) continue;
    for (const d of s.declarationList.declarations) if (ts.isIdentifier(d.name) && d.initializer && callsWebeckeApp(d.initializer)) apps.add(d.name.text);
  }
  return source.statements.some((s) => {
    if (!ts.isExportAssignment(s) || s.isExportEquals) return false;
    if (callsWebeckeApp(s.expression)) return true;
    const e = bare(s.expression);
    if (!ts.isObjectLiteralExpression(e)) return false;
    const [first, ...rest] = e.properties;
    if (!first || !ts.isSpreadAssignment(first) || !ts.isIdentifier(first.expression) || !apps.has(first.expression.text)) return false;
    return rest.every((p) => !ts.isSpreadAssignment(p) && p.name !== undefined && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) && p.name.text !== 'fetch');
  });
}

export interface NamedExport {
  name: string;
  /** `export class Name …` */
  declared?: boolean;
  /** `export { local as name }` without `from` */
  local?: string;
  /** `export { local as name } from 'from'` */
  from?: string;
}

/** The file's named runtime exports (not types, not the default), and whether it has `export *`. */
export function namedExports(source: ts.SourceFile): { exports: NamedExport[]; star: boolean } {
  const exports: NamedExport[] = [];
  let star = false;
  const bindingNames = (name: ts.BindingName): string[] =>
    ts.isIdentifier(name) ? [name.text] : name.elements.flatMap((el) => (ts.isOmittedExpression(el) ? [] : bindingNames(el.name)));
  for (const s of source.statements) {
    if (ts.isExportDeclaration(s)) {
      if (s.isTypeOnly) continue;
      const from = s.moduleSpecifier && ts.isStringLiteral(s.moduleSpecifier) ? s.moduleSpecifier.text : undefined;
      if (!s.exportClause) star = true;
      else if (ts.isNamespaceExport(s.exportClause)) exports.push({ name: s.exportClause.name.text, from });
      else {
        for (const el of s.exportClause.elements) {
          if (el.isTypeOnly) continue;
          const local = (el.propertyName ?? el.name).text;
          exports.push(from === undefined ? { name: el.name.text, local } : { name: el.name.text, local, from });
        }
      }
      continue;
    }
    if (!has(s, ts.SyntaxKind.ExportKeyword) || has(s, ts.SyntaxKind.DefaultKeyword) || has(s, ts.SyntaxKind.DeclareKeyword)) continue;
    if (ts.isClassDeclaration(s) && s.name) exports.push({ name: s.name.text, declared: true });
    else if ((ts.isFunctionDeclaration(s) || ts.isEnumDeclaration(s) || ts.isModuleDeclaration(s) || ts.isImportEqualsDeclaration(s)) && s.name && ts.isIdentifier(s.name)) {
      exports.push({ name: s.name.text });
    } else if (ts.isVariableStatement(s)) {
      for (const d of s.declarationList.declarations) for (const name of bindingNames(d.name)) exports.push({ name });
    }
  }
  return { exports, star };
}

/**
 * The file declares class `name` at its top level, extending WebeckeObject imported from
 * @webecke/sdk/durable, and exports it under the same name (`export class Name …`, or
 * the class and `export { Name }`).
 */
export function declaresWebeckeObject(source: ts.SourceFile, name: string): boolean {
  if (!plainImports(source, '@webecke/sdk/durable').has('WebeckeObject')) return false;
  const cls = source.statements.find((s): s is ts.ClassDeclaration => ts.isClassDeclaration(s) && s.name?.text === name);
  if (!cls || has(cls, ts.SyntaxKind.DefaultKeyword)) return false;
  const base = cls.heritageClauses?.find((h) => h.token === ts.SyntaxKind.ExtendsKeyword)?.types[0]?.expression;
  if (!base || !ts.isIdentifier(base) || base.text !== 'WebeckeObject') return false;
  if (has(cls, ts.SyntaxKind.ExportKeyword)) return true;
  return namedExports(source).exports.some((e) => e.name === name && e.local === name && e.from === undefined);
}

/** File extensions the bundler (esbuild, in wrangler) tries for an import without one. */
const RESOLVE_EXTENSIONS = ['', '.tsx', '.ts', '.mts', '.cts', '.jsx', '.js', '.mjs', '.cjs', '.json'];

/**
 * The one file a relative import from `fromFile` names, all paths relative to the app
 * folder. Refused when it isn't relative, names a folder, or could be more than one
 * file: then the bundler might pick another file than this check reads.
 */
export function resolveImport(appDir: string, fromFile: string, spec: string, inside: (path: string) => boolean): { file: string } | { problem: string } {
  if (!spec.startsWith('./') && !spec.startsWith('../')) return { problem: 're-export it from a file inside the app' };
  const base = normalize(join(dirname(fromFile), spec));
  if (!inside(base)) return { problem: 're-export it from a file inside the app' };
  const isFile = (f: string) => existsSync(join(appDir, f)) && lstatSync(join(appDir, f)).isFile();
  if (existsSync(join(appDir, base)) && !isFile(base)) return { problem: `${spec} is a folder; name the file` };
  const files = RESOLVE_EXTENSIONS.map((ext) => `${base}${ext}`).filter(isFile);
  if (files.length === 0) return { problem: `${spec} doesn't exist` };
  if (files.length > 1) return { problem: `${spec} could mean ${files.join(' or ')}; keep only one` };
  return { file: files[0]! };
}

export function readSource(appDir: string, file: string): ts.SourceFile {
  return parseSource(readFileSync(join(appDir, file), 'utf8'), file);
}
