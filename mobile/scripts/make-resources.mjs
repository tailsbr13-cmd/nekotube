// Gera a identidade visual do SUKYTUBE (SVG + PNGs) a partir de uma única definição.
// Saída: mobile/resources/*  e  frontend/{logo.svg,logo.png,favicon.png}
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const RES = path.join(here, '..', 'resources');
const FE = path.join(here, '..', '..', 'frontend');
fs.mkdirSync(RES, { recursive: true });

const C = { dark: '#211634', mid: '#49306B', blue: '#3979E8', sky: '#85C9FF', pink: '#E8A5E8', white: '#F8F5FF' };
const star = (cx, cy, R, fill) =>
  `<path transform="translate(${cx} ${cy})" fill="${fill}" d="M0 ${-R} Q0 0 ${R} 0 Q0 0 0 ${R} Q0 0 ${-R} 0 Q0 0 0 ${-R}Z"/>`;

// Arte central: play (vídeo) + ondas (música) + brilhos (magia). Coordenadas em 1024x1024.
const art = `
  <g transform="translate(-46 0)">
    <polygon points="340,292 340,732 706,512" fill="${C.white}" stroke="${C.white}" stroke-width="56" stroke-linejoin="round"/>
    <path d="M790 408 A132 132 0 0 1 790 616" fill="none" stroke="${C.sky}" stroke-width="40" stroke-linecap="round"/>
    <path d="M858 328 A232 232 0 0 1 858 696" fill="none" stroke="${C.pink}" stroke-width="40" stroke-linecap="round"/>
    ${star(742, 222, 96, C.white)}
    ${star(560, 190, 40, C.pink)}
    ${star(300, 800, 44, C.sky)}
  </g>`;

const defs = `<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.blue}"/><stop offset="0.55" stop-color="${C.mid}"/><stop offset="1" stop-color="${C.dark}"/></linearGradient>
  <radialGradient id="glow" cx="0.3" cy="0.2" r="0.8"><stop offset="0" stop-color="${C.sky}" stop-opacity="0.45"/><stop offset="1" stop-color="${C.sky}" stop-opacity="0"/></radialGradient>
</defs>`;
const svg = (inner, w = 1024, h = 1024, vb = '0 0 1024 1024') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb}">${inner}</svg>`;

const iconFull = svg(`${defs}<rect width="1024" height="1024" rx="228" fill="url(#bg)"/><rect width="1024" height="1024" rx="228" fill="url(#glow)"/>${art}`);
const iconSquare = svg(`${defs}<rect width="1024" height="1024" fill="url(#bg)"/><rect width="1024" height="1024" fill="url(#glow)"/>${art}`);
const iconBg = svg(`${defs}<rect width="1024" height="1024" fill="url(#bg)"/><rect width="1024" height="1024" fill="url(#glow)"/>`);
const iconFg = svg(`<g transform="translate(512 512) scale(0.74) translate(-512 -512)">${art}</g>`);

// Splash: fundo roxo escuro, brilho suave, estrelas e o ícone no centro.
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
let dots = '';
for (let i = 0; i < 90; i++) dots += `<circle cx="${(rnd() * 2732).toFixed(0)}" cy="${(rnd() * 2732).toFixed(0)}" r="${(rnd() * 3 + 1.2).toFixed(1)}" fill="${rnd() < 0.3 ? C.pink : C.sky}" opacity="${(rnd() * 0.6 + 0.2).toFixed(2)}"/>`;
const splash = (bg) => svg(`
  <defs><radialGradient id="g" cx="0.5" cy="0.45" r="0.6"><stop offset="0" stop-color="${C.mid}" stop-opacity="0.9"/><stop offset="1" stop-color="${bg}" stop-opacity="0"/></radialGradient>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.blue}"/><stop offset="0.55" stop-color="${C.mid}"/><stop offset="1" stop-color="${C.dark}"/></linearGradient>
  <radialGradient id="glow" cx="0.3" cy="0.2" r="0.8"><stop offset="0" stop-color="${C.sky}" stop-opacity="0.45"/><stop offset="1" stop-color="${C.sky}" stop-opacity="0"/></radialGradient></defs>
  <rect width="2732" height="2732" fill="${bg}"/><rect width="2732" height="2732" fill="url(#g)"/>${dots}
  <g transform="translate(1066 900) scale(0.6)"><rect width="1024" height="1024" rx="228" fill="url(#bg)"/><rect width="1024" height="1024" rx="228" fill="url(#glow)"/>${art}</g>
  <text x="1366" y="1810" text-anchor="middle" font-family="Poppins, DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="170" fill="${C.white}">Suky<tspan fill="${C.sky}">Tube</tspan></text>`,
  2732, 2732, '0 0 2732 2732');

const out = (file, buf) => fs.writeFileSync(file, buf);
const png = (s, size) => sharp(Buffer.from(s)).resize(size, size).png().toBuffer();

out(path.join(RES, 'icon-only.svg'), iconFull);
out(path.join(RES, 'icon-only.png'), await png(iconFull, 1024));
out(path.join(RES, 'icon.png'), await png(iconSquare, 1024));
out(path.join(RES, 'icon-background.png'), await png(iconBg, 1024));
out(path.join(RES, 'icon-foreground.png'), await png(iconFg, 1024));
out(path.join(RES, 'splash.png'), await sharp(Buffer.from(splash(C.dark))).png().toBuffer());
out(path.join(RES, 'splash-dark.png'), await sharp(Buffer.from(splash(C.dark))).png().toBuffer());
// Site
out(path.join(FE, 'logo.svg'), iconFull);
out(path.join(FE, 'logo.png'), await png(iconFull, 256));
out(path.join(FE, 'favicon.png'), await png(iconFull, 64));
console.log('recursos gerados');
