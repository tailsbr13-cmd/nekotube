// Copia o site (../frontend) para mobile/www e aponta o app para a API.
// URL da API: variável SUKYTUBE_API_URL, ou o valor padrão abaixo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(here, '..', '..', 'frontend');
const OUT = path.join(here, '..', 'www');
const API = (process.env.SUKYTUBE_API_URL || 'https://nekotube-api.onrender.com').replace(/\/$/, '');

if (!/^https:\/\/[^\s/]+/.test(API)) throw new Error('SUKYTUBE_API_URL precisa começar com https://');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(SRC)) {
  if (f === 'package.json' || f === 'node_modules') continue;
  fs.cpSync(path.join(SRC, f), path.join(OUT, f), { recursive: true });
}
fs.writeFileSync(path.join(OUT, 'config.js'), `// Gerado por build-www.mjs\nwindow.SUKYTUBE_API = '${API}';\n`);
console.log('www pronto → API =', API);
