// `npm run dev`: sets up the local database, then runs the Worker (:8787) and Vite
// (:5173, with hot reload) together. Open http://localhost:5173. Ctrl-C stops both.
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';

if (!existsSync('.dev.vars')) {
  copyFileSync('.dev.vars.example', '.dev.vars');
  console.log('Made .dev.vars from .dev.vars.example (a fake signed-in user for local dev).');
}
mkdirSync('dist', { recursive: true }); // wrangler wants the assets folder to exist

const config = JSON.parse(spawnSync('node', ['-e', 'process.stdout.write(JSON.stringify(require("./app.json")))'], { encoding: 'utf8' }).stdout);
const db = `webecke-app-${config.slug}`;
const migrate = spawnSync('npx', ['wrangler', 'd1', 'migrations', 'apply', db, '--local'], { stdio: 'inherit' });
if (migrate.status !== 0) process.exit(migrate.status ?? 1);

const children = [
  spawn('npx', ['wrangler', 'dev', '--local', '--port', '8787', '--show-interactive-dev-session=false'], { stdio: 'inherit' }),
  spawn('npx', ['vite'], { stdio: 'inherit' }),
];
const stop = () => children.forEach((c) => c.kill('SIGTERM'));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
children.forEach((c) => c.on('exit', (code) => { stop(); process.exitCode = code ?? 0; }));
