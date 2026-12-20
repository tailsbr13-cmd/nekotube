// Copia o site (../frontend) para mobile/www. O app roda tudo no aparelho; não há servidor.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(here, '..', '..', 'frontend');
const OUT = path.join(here, '..', 'www');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(SRC)) {
  if (['package.json', 'node_modules', 'test', 'config.js'].includes(f)) continue;
  fs.cpSync(path.join(SRC, f), path.join(OUT, f), { recursive: true });
}
console.log('www pronto');
