# Arquitetura do SUKYTUBE

Documento de estrutura. Nenhum código foi alterado ao escrevê-lo: ele descreve o que existe hoje e onde cada funcionalidade nova deve entrar.

## Como está hoje

```
frontend/                 interface e lógica (HTML/CSS/JS puro, sem build)
  index.html              telas e ordem dos scripts: sources.js → engine.js → app.js
  app.js                  interface, ligação entre as peças, biblioteca, rede, armazenamento
  sources.js              regras de links: quais fontes são aceitas e como achar a mídia (testado)
  engine.js               conversão com FFmpeg em WebAssembly (probe, convert, cancel)
  vendor/ffmpeg/          FFmpeg (WebAssembly) e o carregador, copiados de @ffmpeg/*
  test/                   testes de node (sources.test.mjs)
mobile/                   app Android (Capacitor)
  brand/logo.png          arte-fonte do ícone e da splash
  scripts/                make-resources, build-www, patch-android
  android/                só MainActivity.java (o resto é gerado a cada build)
.github/workflows/        pages.yml (site) e android.yml (APK e AAB)
```

Fluxo: link ou arquivo → `sources.js` (só para links) → `app.js` obtém o arquivo (download pelo plugin Filesystem no app, `fetch` no navegador) → `engine.js` converte → `app.js` salva no aparelho e registra na biblioteca.

## Onde entra cada coisa nova

| Quero acrescentar | Onde | Observações |
|---|---|---|
| Uma nova fonte de download **livre ou autorizada** | `sources.js`: adicionar o domínio em `ALLOWED`, um ramo em `classify` e uma função `resolveX` | Cobrir com teste em `test/sources.test.mjs` com respostas simuladas |
| Outro formato de saída (por exemplo OPUS ou FLAC) | `engine.js`: tabela `AUDIO` | A lista de formatos da tela vem de `SukyEngine.AUDIO_FORMATS` |
| Download nativo com cancelamento, ou salvar em Downloads | Plugin Android em `mobile/native/` (hoje vazia) | Exige copiar o `.java` para `android/app/src/main/java/...` no `patch-android.mjs` e registrá-lo no `MainActivity` |
| Fila de vários arquivos | `app.js` (hoje há um job por vez, `converting`) e `engine.js` (`busy`) | Mudança de comportamento: fazer em etapa própria |
| Separar `app.js` em módulos | `frontend/modules/` (não criada) | Exige mexer nos `<script>` do `index.html`; fazer em etapa de código |

## Dependências

- **Já usadas:** `@capacitor/{core,app,filesystem,share,splash-screen,status-bar,android}`, `@capacitor/assets` e `sharp` (só no build), FFmpeg WebAssembly (`@ffmpeg/ffmpeg` 0.12.15 e `@ffmpeg/core` 0.12.10, copiados para `vendor/` e commitados).
- **Para um plugin nativo (futuro):** nada novo no `package.json`; só Java ou Kotlin dentro do projeto Android gerado.
- Não foram instaladas dependências "por antecedência": cada uma aumenta o APK (hoje 36 MB) e a superfície de manutenção.

## Regras de escopo (valem para qualquer funcionalidade de download)

1. Só fontes que publicam a mídia para download (domínio público, licença livre ou arquivo do próprio usuário).
2. Sem cookies de sessão, login, proxy, troca de região ou qualquer forma de contornar DRM, paywall ou termos de uso.
3. Plataformas comerciais de vídeo continuam em "somente prévia" (`PREVIEW_ONLY` em `sources.js`).
4. Todo domínio novo entra na lista fechada `ALLOWED`; qualquer outro é recusado com mensagem clara.

## Passos sugeridos para a etapa de código
1. Plugin nativo de download com cancelamento (`mobile/native/`), copiado pelo `patch-android.mjs`.
2. Separar `app.js` em módulos (rede, armazenamento, interface) sem mudar o comportamento.
3. Fila de arquivos.
