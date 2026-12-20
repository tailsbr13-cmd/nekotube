# SUKYTUBE

Conversor de mídia de fãs de My Little Pony (tema Trixie Lulamoon e Starlight Glimmer). Vira **site** (GitHub Pages) e **app Android** (APK/AAB).

**Tudo roda no aparelho. Não existe servidor**: o FFmpeg está embutido (WebAssembly), os arquivos convertidos ficam salvos no próprio celular e a biblioteca é local.

## O que faz
- Converte **seus arquivos** de áudio e vídeo para **MP3, M4A, WAV** (128/192/320 kbps) e **MP4** (360p–1080p, conforme o original), com progresso real e cancelamento.
- **Importa por link** só de fontes de download livre: **archive.org**, **Wikimedia Commons** e **media.ccc.de** (sem login, sem cookies, sem contornar proteção).
- Links de **YouTube, TikTok, Instagram, X, Facebook e Reddit**: só a prévia pública (YouTube via oEmbed). Não há download dessas plataformas.
- **Minha Biblioteca** no aparelho: no Android, arquivos em `Documentos/SUKYTUBE`; no navegador, no armazenamento do próprio navegador.
- Limite de 500 MB por arquivo (a conversão usa a memória do aparelho). Vídeos longos podem demorar.

## Estrutura
- `frontend/` — a interface (HTML/CSS/JS puro). `engine.js` é o conversor, `sources.js` resolve os links, `app.js` liga tudo. `vendor/ffmpeg/` traz o FFmpeg em WebAssembly (veja `LICENSE.txt` lá).
- `mobile/` — projeto Capacitor que empacota o site como app Android. Ícone e splash saem de `mobile/brand/logo.png`.
- `.github/workflows/` — `pages.yml` publica o site; `android.yml` compila APK e AAB. Veja `ANDROID.md`.

## Rodar no computador
```bash
cd frontend && npm start        # http://localhost:5173
cd frontend && npm test         # testes dos resolvedores de link
```

## Testes feitos
Conversão (MP3, M4A, WAV, MP4, cópia rápida de MP4), progresso, cancelamento, biblioteca e fluxos de importação foram executados num Chromium real. Os caminhos do Android (salvar em Documentos, compartilhar, baixar) foram exercitados com os plugins simulados. **Não** foram testados num celular real nem contra os sites reais de archive.org, Commons e media.ccc.de (o ambiente de desenvolvimento não alcança esses sites).

Projeto de fãs, sem associação oficial com a Hasbro.
