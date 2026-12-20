# SUKYTUBE para Android

O app é o mesmo site, empacotado com Capacitor. A conversão (FFmpeg em WebAssembly), a biblioteca e os arquivos ficam **no aparelho**; só a importação por link usa internet.

## Obter o APK
1. No GitHub: **Actions → "Compilar app Android (SUKYTUBE)" → Run workflow** (também roda a cada envio para `main`).
2. Em **Releases → android-latest**, baixe `SUKYTUBE.apk` no celular e abra. O Android pede para permitir "instalar apps desconhecidos".
3. O `SUKYTUBE.aab` (sem assinatura) é para a Play Store depois de configurar a chave abaixo.

## Onde ficam os arquivos
- Android 10+: `Documentos/SUKYTUBE` (aparece no app Arquivos). Se o Android recusar, cai em `Android/data/com.sukytube.app/files/SUKYTUBE`.
- **Abrir / compartilhar** usa o menu do sistema (tocar, enviar, salvar em outro lugar).
- Permissões: `INTERNET` e, só no Android 9 ou anterior, gravação no armazenamento.

## Assinar para a Play Store (opcional)
Crie uma chave e guarde-a bem (sem ela não dá para atualizar o app). Em **Settings → Secrets → Actions** crie: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

## Compilar no computador
```bash
cd mobile && npm ci
npm run resources     # ícone e splash a partir de brand/logo.png
npm run www           # copia o site para mobile/www
npx cap add android && node scripts/patch-android.mjs
npx capacitor-assets generate --android --assetPath resources
npx cap sync android && cd android && ./gradlew assembleDebug bundleRelease
```
Exige JDK 21 e Android SDK.

## Limites
- 500 MB por arquivo; a conversão usa CPU e memória do celular (vídeo é bem mais lento que áudio).
- Sem internet só a conversão de arquivos do aparelho funciona.
- Play Store: a arte do ícone tem marcas de terceiros e personagens da Hasbro, o que costuma ser recusado na loja.
