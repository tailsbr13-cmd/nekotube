// Gera ícones, splash e arquivos do site a partir da logo oficial: mobile/brand/logo.png
// Saída: mobile/resources/*  e  frontend/{logo.png,favicon.png}
//
// Adaptação para todos os aparelhos:
//  - ícone legado (Android < 8): logo com cantos arredondados e fundo transparente
//  - ícone adaptativo (Android 8+): primeiro plano = logo dentro da zona segura (cabe em
//    círculo, quadrado, "squircle" e gota) + fundo contínuo tirado da própria arte
//  - splash: retrato, paisagem e modo escuro em todas as densidades (via capacitor-assets)
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(here, '..', 'brand', 'logo.png');
const RES = path.join(here, '..', 'resources');
const FE = path.join(here, '..', '..', 'frontend');
fs.mkdirSync(RES, { recursive: true });
if (!fs.existsSync(SRC)) throw new Error('Falta mobile/brand/logo.png');

const SPLASH_BG = '#140c4a'; // azul-noturno da arte; tem que bater com capacitor.config.json
const out = (f, b) => fs.writeFileSync(f, b);

// 1) Logo limpa: tira os cantos pretos (a imagem original não tem transparência).
const meta = await sharp(SRC).metadata();
const S = Math.min(meta.width, meta.height);
const base = await sharp(SRC).extract({ left: 0, top: 0, width: S, height: S }).toBuffer();
const mask = (size, rx) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${rx}" fill="#fff"/></svg>`);
// Recorta 14 px de cada lado para eliminar a borda preta antes de arredondar.
const TRIM = Math.round(S * 0.012);
const inner = await sharp(base)
  .extract({ left: TRIM, top: TRIM, width: S - 2 * TRIM, height: S - 2 * TRIM })
  .resize(1024, 1024)
  .toBuffer();
const rounded = (size) =>
  sharp(inner).resize(size, size)
    .composite([{ input: mask(size, Math.round(size * 0.205)), blend: 'dest-in' }])
    .png().toBuffer();

// 2) Ícone legado / site
const icon1024 = await rounded(1024);
out(path.join(RES, 'icon-only.png'), icon1024);

// 3) Fundo adaptativo: arte inteira muito desfocada e um pouco mais escura (sem pretos, sem detalhes).
const bg = await sharp(inner)
  .resize(1024, 1024).blur(80).modulate({ brightness: 0.75, saturation: 1.1 }).png().toBuffer();
out(path.join(RES, 'icon-background.png'), bg);

// 4) Primeiro plano adaptativo: logo a 60 % da tela de 108 dp, centralizada.
const FG = 0.60;
const fgSize = Math.round(1024 * FG);
const fg = await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: await rounded(fgSize), left: Math.round((1024 - fgSize) / 2), top: Math.round((1024 - fgSize) / 2) }])
  .png().toBuffer();
out(path.join(RES, 'icon-foreground.png'), fg);
// icon.png (quadrado cheio) para quem usar só um arquivo
out(path.join(RES, 'icon.png'), await sharp(bg).composite([{ input: await rounded(Math.round(1024 * 0.80)), gravity: 'center' }]).png().toBuffer());

// 5) Splash: fundo azul-noturno com brilho da cor da arte e a logo no centro.
const splash = async (size = 2732) => {
  const logo = await rounded(Math.round(size * 0.46));
  const glow = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <defs><radialGradient id="g" cx="0.5" cy="0.5" r="0.55"><stop offset="0" stop-color="#5a2fd6" stop-opacity="0.75"/><stop offset="1" stop-color="${SPLASH_BG}" stop-opacity="0"/></radialGradient></defs>
    <rect width="100%" height="100%" fill="${SPLASH_BG}"/><rect width="100%" height="100%" fill="url(#g)"/></svg>`);
  return sharp(glow).composite([{ input: logo, gravity: 'center' }]).png().toBuffer();
};
const sp = await splash();
out(path.join(RES, 'splash.png'), sp);
out(path.join(RES, 'splash-dark.png'), sp);

// 6) Site
out(path.join(FE, 'logo.png'), await rounded(256));
out(path.join(FE, 'favicon.png'), await rounded(96));
console.log('recursos gerados a partir de mobile/brand/logo.png');
