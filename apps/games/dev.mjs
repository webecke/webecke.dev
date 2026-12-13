// `npm run dev`: runs the Worker (:8787) and Vite
// (:5173, with hot reload) together. Open http://localhost:5173. Ctrl-C stops both.
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';

if (!existsSync('.dev.vars')) {
  copyFileSync('.dev.vars.example', '.dev.vars');
  console.log('Made .dev.vars from .dev.vars.example (a fake signed-in user for local dev).');
}
mkdirSync('dist', { recursive: true }); // wrangler wants the assets folder to exist

const children = [
  spawn('npx', ['wrangler', 'dev', '--local', '--port', '8787', '--show-interactive-dev-session=false'], { stdio: 'inherit' }),
  spawn('npx', ['vite'], { stdio: 'inherit' }),
];
const stop = () => children.forEach((c) => c.kill('SIGTERM'));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
children.forEach((c) => c.on('exit', (code) => { stop(); process.exitCode = code ?? 0; }));
