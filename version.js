import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
export const files = () => {
  const sw = readFileSync('sw.js', 'utf8');
  const list = sw.match(/const FILES = \['\.\/', ([\s\S]*?)\.\.\./)[1].match(/[\w.-]+\.\w+/g);
  return [...list, ...sw.match(/\.\.\.'([a-z -]+)'/)[1].split(' ').map(n => n + '.js')];
};
export const version = () => files().reduce((h, f) => h.update(readFileSync(f)), createHash('sha1')).digest('hex').slice(0, 10);
