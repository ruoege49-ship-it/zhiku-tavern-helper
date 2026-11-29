import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..');
const app = path.join(root, 'app');
const www = path.join(app, 'www');
fs.mkdirSync(www, { recursive: true });
for (const name of ['runtime.js']) fs.copyFileSync(path.join(root, name), path.join(www, name));
execFileSync(process.execPath, [path.join(app, 'node_modules/@capacitor/cli/bin/capacitor'), 'sync', 'android'], { cwd: app, stdio: 'inherit' });
