// Ajustes aplicados ao projeto Android gerado pelo `cap add android` (idempotente).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const gradle = path.join(here, '..', 'android', 'app', 'build.gradle');
const manifest = path.join(here, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

// Android 9 e anterior precisam de permissão para gravar em Documentos; do Android 10 em diante não.
let mf = fs.readFileSync(manifest, 'utf8');
if (!mf.includes('WRITE_EXTERNAL_STORAGE')) {
  mf = mf.replace('<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />');
  if (!mf.includes('WRITE_EXTERNAL_STORAGE')) throw new Error('não achei a permissão INTERNET no AndroidManifest');
  fs.writeFileSync(manifest, mf);
  console.log('AndroidManifest ajustado (gravação no armazenamento só até o Android 9)');
}

let s = fs.readFileSync(gradle, 'utf8');
if (s.includes('SUKY_KEYSTORE')) { console.log('build.gradle já ajustado'); process.exit(0); }

const rep = (a, b) => { if (!s.includes(a)) throw new Error('trecho não encontrado: ' + a); s = s.replace(a, b); };
rep('versionCode 1', 'versionCode = Integer.parseInt(System.getenv("SUKY_VERSION_CODE") ?: "1")');
rep('versionName "1.0"', 'versionName = System.getenv("SUKY_VERSION_NAME") ?: "1.0.0"');
rep('    buildTypes {', `    signingConfigs {
        release {
            // Assinatura de release opcional (Play Store): defina SUKY_KEYSTORE e as demais variáveis.
            if (System.getenv("SUKY_KEYSTORE")) {
                storeFile file(System.getenv("SUKY_KEYSTORE"))
                storePassword System.getenv("SUKY_KEYSTORE_PASSWORD")
                keyAlias System.getenv("SUKY_KEY_ALIAS")
                keyPassword System.getenv("SUKY_KEY_PASSWORD")
            }
        }
    }
    buildTypes {`);
rep("            minifyEnabled false\n", `            minifyEnabled false
            if (System.getenv("SUKY_KEYSTORE")) { signingConfig signingConfigs.release }
`);
fs.writeFileSync(gradle, s);
console.log('build.gradle ajustado (versão + assinatura opcional)');
