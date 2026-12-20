// mobile/scripts/patch-android.mjs (Atualizado)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import https from 'https';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.join(__dirname, '..');
const ASSETS_DIR = path.join(MOBILE_ROOT, 'android', 'app', 'src', 'main', 'assets');

// URL do binário yt-dlp para Android (x86_64/arm64)
const YTDLP_URL = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux'; 

console.log('Preparando APK Standalone...');

// 1. Garantir pasta assets
if (!fs.existsSync(ASSETS_DIR)) {
    fs.mkdirSync(ASSETS_DIR, { recursive: true });
}

// 2. Baixar o binário se não existir
const YTDLP_BIN_PATH = path.join(ASSETS_DIR, 'yt-dlp');
if (!fs.existsSync(YTDLP_BIN_PATH)) {
    console.log('Baixando yt-dlp binary...');
    const file = fs.createWriteStream(YTDLP_BIN_PATH);
    https.get(YTDLP_URL, (response) => {
        response.pipe(file);
        file.on('finish', () => {
            file.close();
            console.log('Binário baixado.');
        });
    }).on('error', (err) => {
        console.error('Erro ao baixar:', err);
    });
} else {
    console.log('Binário já existe.');
}

// 3. Copiar o bridge JS (para o capacitor gerar)
const SRC_JS_DIR = path.join(MOBILE_ROOT, 'mobile', 'src', 'plugins');
if (!fs.existsSync(SRC_JS_DIR)) fs.mkdirSync(SRC_JS_DIR, { recursive: true });

const BRIDGE_CODE = `
import { registerPlugin } from '@capacitor/core';
export const YtDlpNative = registerPlugin('YtDlpNative', {
  nativeModuleWarning: 'YtDlpNative is not installed or is empty on this platform.',
});
`;
fs.writeFileSync(path.join(SRC_JS_DIR, 'YtDlpBridge.js'), BRIDGE_CODE);

console.log('Patch concluído!');
