import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { version, files } from './version.js';
writeFileSync('sw.js', readFileSync('sw.js', 'utf8').replace(/VERSION = '.*?'/, `VERSION = '${version()}'`));
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist');
for (const f of [...files(), 'sw.js']) copyFileSync(f, 'dist/' + f);
console.log('dist готов, версия кеша', version());
