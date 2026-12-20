import { exec } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';

const YT_DL_PATH = process.env.YT_DL_BIN || 'yt-dlp'; // Ou o caminho absoluto para o binário

export async function downloadMedia(url, options = {}) {
  const { format = 'best', outputDir = './downloads' } = options;
  
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  return new Promise((resolve, reject) => {
    const args = [
      '--no-warnings',
      '--restrict-filenames',
      '-f', format,
      '-o', path.join(outputDir, '%(title)s.%(ext)s'),
      url
    ];

    const proc = exec(`${YT_DL_PATH} ${args.join(' ')}`, (error, stdout, stderr) => {
      if (error) {
        console.error(`Erro ao baixar: ${stderr}`);
        return reject(error);
      }
      resolve(stdout);
    });
    
    proc.stderr.on('data', (data) => {
      // Opcional: Exibir progresso em tempo real se necessário
      // console.log(data.toString());
    });
  });
}

export function getSupportedPlatforms() {
  // Retorna as plataformas suportadas pelo seu escopo
  return ['youtube', 'tiktok', 'instagram', 'twitter'];
}
