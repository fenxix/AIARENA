import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { version, files } from './version.js';
test('PWA: файлы на месте, версия кеша свежая, пути относительные', () => {
  files().forEach(f => assert.ok(existsSync(f), f));
  assert.ok(readFileSync('sw.js', 'utf8').includes(`VERSION = '${version()}'`), 'запустите npm run build');
  const m = JSON.parse(readFileSync('manifest.webmanifest'));
  [m.start_url, m.scope, ...m.icons.map(i => i.src)].forEach(p => assert.ok(!p.startsWith('/')));
});
