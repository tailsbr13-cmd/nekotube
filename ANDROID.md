# SUKYTUBE para Android

O app é o mesmo site (pasta `frontend/`) embutido num aplicativo Android nativo com o **Capacitor**.
Toda a conversão continua no backend (FFmpeg) — o app só é a interface. Por isso as funções são exatamente as do site:
enviar arquivo, analisar link, converter para MP3/M4A/WAV/MP4, progresso, cancelar, baixar, Minha Biblioteca, tema claro/escuro e configurações.

O que muda só no app: ícone e splash próprios, botão "voltar" do Android (volta ao topo e depois minimiza), barra de status
na cor do app, áreas seguras (notch/barra de gestos) e **download entregue ao navegador do sistema** (o WebView não baixa de outra origem).

## Como obter o APK (sem instalar nada no PC)
1. Envie estes arquivos para o repositório no GitHub (mantendo as pastas): `mobile/`, `frontend/`, `backend/server.js`, `.github/workflows/android.yml`, `.github/workflows/pages.yml`, `.gitignore`, `ANDROID.md`.
2. No GitHub: aba **Actions → "Compilar app Android (SUKYTUBE)" → Run workflow**. Leva cerca de 8 a 15 minutos.
3. Quando ficar verde, abra **Releases → "SUKYTUBE para Android"**. Lá estão:
   - `SUKYTUBE.apk` — para instalar no celular;
   - `SUKYTUBE.aab` — para a Play Store.

## Instalar e testar no celular
1. No celular, abra a página de Releases do repositório e baixe `SUKYTUBE.apk`.
2. Abra o arquivo. Se o Android pedir, permita **"Instalar apps desconhecidos"** para o navegador que você usou.
3. Abra o SUKYTUBE. Roteiro de teste: enviar um áudio/vídeo curto → converter para MP3 → baixar (o arquivo vai para **Downloads**) → ver em **Minha Biblioteca** → alternar tema → rodar a tela para o modo paisagem.
4. Na primeira abertura após um tempo parado, a API gratuita do Render pode levar ~1 minuto para acordar.

## Variáveis e segredos do GitHub
- `API_URL` (Settings → Secrets and variables → Actions → **Variables**): URL da API. É a mesma do site. Sem ela, usa `https://nekotube-api.onrender.com`.
- Para um AAB **assinado** (necessário para publicar): crie os **Secrets** `ANDROID_KEYSTORE_BASE64` (o arquivo .keystore em base64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Guarde a chave com cuidado: sem ela não é possível atualizar o app na Play Store.
  Para criar uma: `keytool -genkeypair -v -keystore sukytube.keystore -alias sukytube -keyalg RSA -keysize 2048 -validity 10000` e depois `base64 -w0 sukytube.keystore`.

## Compilar no seu computador (opcional)
Precisa de Node 22, JDK 21 e Android Studio (ou o Android SDK).
```bash
cd mobile
npm ci
npm run resources        # gera logo, ícones e splash
npm run www              # copia o site para mobile/www  (SUKYTUBE_API_URL=https://... para trocar a API)
npx cap add android && node scripts/patch-android.mjs
npx capacitor-assets generate --android --assetPath resources
npx cap sync android
cd android && ./gradlew assembleDebug bundleRelease
```
O APK sai em `mobile/android/app/build/outputs/apk/debug/` e o AAB em `.../bundle/release/`.
Também dá para abrir a pasta `mobile/android` direto no Android Studio.

## Estrutura
- `mobile/capacitor.config.json` — id `com.sukytube.app`, nome, splash, barra de status.
- `mobile/scripts/make-resources.mjs` — gera a identidade visual (logo SVG/PNG, ícone adaptativo, splash) e atualiza `frontend/logo.*` e `favicon.png`.
- `mobile/scripts/build-www.mjs` — copia `frontend/` para o app e define a URL da API.
- `mobile/scripts/patch-android.mjs` — versão e assinatura opcional no Gradle.
- `.github/workflows/android.yml` — compila APK e AAB na nuvem.

## Permissões
Somente `INTERNET`. Não pede acesso a armazenamento: o arquivo para conversão é escolhido pelo seletor do sistema e o download é feito pelo navegador do sistema.

## Limites conhecidos
- O app depende da API online (Render). Sem internet, nada converte.
- O plano grátis do Render dorme quando parado e apaga arquivos ao reiniciar.
- O download abre o navegador do sistema (comportamento esperado no app).
- Seus dados antigos: a biblioteca fica no servidor, ligada a um identificador por aparelho/navegador. O app é um aparelho novo para o servidor, então **a biblioteca do site não aparece no app** (e vice-versa).
