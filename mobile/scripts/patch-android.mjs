/**
 * patch-android.mjs — SUKYTUBE + NewPipe Extractor
 *
 * Roda no GitHub Actions DEPOIS de:
 *   rm -rf android && npx cap add android
 *
 * - Injeta JitPack + NewPipeExtractor + OkHttp no Gradle
 * - Escreve DownloaderImpl, MediaExtractPlugin, MainActivity
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.join(__dirname, '..');
const ANDROID_ROOT = path.join(MOBILE_ROOT, 'android');
const ANDROID_MAIN = path.join(ANDROID_ROOT, 'app', 'src', 'main');
const JAVA_BASE = path.join(ANDROID_MAIN, 'java', 'com', 'sukytube');

console.log('=== patch-android (NewPipe Extractor) ===');

if (!fs.existsSync(ANDROID_ROOT)) {
  console.error('Pasta android/ nao encontrada. Rode "npx cap add android" antes.');
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 1. Gradle: JitPack + dependencias
// ---------------------------------------------------------------------------
function ensureJitpackInSettings() {
  const candidates = [
    path.join(ANDROID_ROOT, 'settings.gradle'),
    path.join(ANDROID_ROOT, 'settings.gradle.kts'),
  ];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    let text = fs.readFileSync(file, 'utf8');
    if (text.includes('jitpack.io')) {
      console.log('JitPack ja presente em', path.basename(file));
      return;
    }
    // settings.gradle (Groovy) com dependencyResolutionManagement
    if (file.endsWith('.gradle') && text.includes('repositories')) {
      text = text.replace(
        /repositories\s*\{/,
        "repositories {\n        maven { url 'https://jitpack.io' }"
      );
      fs.writeFileSync(file, text);
      console.log('JitPack adicionado em', path.basename(file));
      return;
    }
    if (file.endsWith('.kts') && text.includes('repositories')) {
      text = text.replace(
        /repositories\s*\{/,
        'repositories {\n        maven { url = uri("https://jitpack.io") }'
      );
      fs.writeFileSync(file, text);
      console.log('JitPack adicionado em', path.basename(file));
      return;
    }
  }
  // Fallback: build.gradle raiz
  const rootBuild = path.join(ANDROID_ROOT, 'build.gradle');
  if (fs.existsSync(rootBuild)) {
    let text = fs.readFileSync(rootBuild, 'utf8');
    if (!text.includes('jitpack.io')) {
      text += `\nallprojects {\n  repositories {\n    maven { url 'https://jitpack.io' }\n  }\n}\n`;
      fs.writeFileSync(rootBuild, text);
      console.log('JitPack adicionado em build.gradle (allprojects)');
    }
  }
}

function ensureAppDependencies() {
  const appGradle = path.join(ANDROID_ROOT, 'app', 'build.gradle');
  const appGradleKts = path.join(ANDROID_ROOT, 'app', 'build.gradle.kts');
  const file = fs.existsSync(appGradle) ? appGradle : fs.existsSync(appGradleKts) ? appGradleKts : null;
  if (!file) {
    console.warn('app/build.gradle nao encontrado');
    return;
  }
  let text = fs.readFileSync(file, 'utf8');
  if (text.includes('NewPipeExtractor')) {
    console.log('NewPipeExtractor ja nas dependencias');
    return;
  }
  const deps = file.endsWith('.kts')
    ? `
    implementation("com.github.TeamNewPipe:NewPipeExtractor:v0.27.2")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
`
    : `
    implementation 'com.github.TeamNewPipe:NewPipeExtractor:v0.27.2'
    implementation 'com.squareup.okhttp3:okhttp:4.12.0'
`;
  if (text.includes('dependencies')) {
    text = text.replace(/dependencies\s*\{/, (m) => m + deps);
  } else {
    text += `\ndependencies {\n${deps}\n}\n`;
  }
  fs.writeFileSync(file, text);
  console.log('Dependencias NewPipeExtractor + OkHttp adicionadas');
}

ensureJitpackInSettings();
ensureAppDependencies();

// ---------------------------------------------------------------------------
// 2. Pastas Java
// ---------------------------------------------------------------------------
const pluginDir = path.join(JAVA_BASE, 'plugins');
const appDir = path.join(JAVA_BASE, 'app');
fs.mkdirSync(pluginDir, { recursive: true });
fs.mkdirSync(appDir, { recursive: true });

// ---------------------------------------------------------------------------
// 3. DownloaderImpl.java (OkHttp → NewPipe Extractor)
// ---------------------------------------------------------------------------
const DOWNLOADER_JAVA = `package com.sukytube.plugins;

import org.schabi.newpipe.extractor.downloader.Downloader;
import org.schabi.newpipe.extractor.downloader.Request;
import org.schabi.newpipe.extractor.downloader.Response;
import org.schabi.newpipe.extractor.exceptions.ReCaptchaException;
import java.io.IOException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import okhttp3.OkHttpClient;
import okhttp3.RequestBody;
import okhttp3.ResponseBody;

public final class DownloaderImpl extends Downloader {
    private static final String USER_AGENT =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
    private static DownloaderImpl instance;
    private final OkHttpClient client;

    private DownloaderImpl() {
        client = new OkHttpClient.Builder()
            .readTimeout(30, TimeUnit.SECONDS)
            .connectTimeout(30, TimeUnit.SECONDS)
            .build();
    }

    public static synchronized DownloaderImpl getInstance() {
        if (instance == null) instance = new DownloaderImpl();
        return instance;
    }

    @Override
    public Response execute(Request request) throws IOException, ReCaptchaException {
        okhttp3.Request.Builder builder = new okhttp3.Request.Builder()
            .url(request.url())
            .header("User-Agent", USER_AGENT);

        Map<String, List<String>> headers = request.headers();
        if (headers != null) {
            for (Map.Entry<String, List<String>> e : headers.entrySet()) {
                if (e.getValue() != null) {
                    for (String v : e.getValue()) {
                        builder.addHeader(e.getKey(), v);
                    }
                }
            }
        }

        byte[] data = request.dataToSend();
        String method = request.httpMethod();
        if ("POST".equalsIgnoreCase(method) && data != null) {
            builder.post(RequestBody.create(data, null));
        } else if ("HEAD".equalsIgnoreCase(method)) {
            builder.head();
        } else {
            builder.get();
        }

        try (okhttp3.Response resp = client.newCall(builder.build()).execute()) {
            if (resp.code() == 429) {
                throw new ReCaptchaException("HTTP 429", request.url());
            }
            ResponseBody body = resp.body();
            String responseBody = body != null ? body.string() : "";
            Map<String, List<String>> respHeaders = new HashMap<>();
            for (String name : resp.headers().names()) {
                respHeaders.put(name, resp.headers().values(name));
            }
            return new Response(
                resp.code(),
                resp.message(),
                respHeaders,
                responseBody,
                resp.request().url().toString()
            );
        }
    }
}
`;
fs.writeFileSync(path.join(pluginDir, 'DownloaderImpl.java'), DOWNLOADER_JAVA);
console.log('Escrito: DownloaderImpl.java');

// ---------------------------------------------------------------------------
// 4. MediaExtractPlugin.java (NewPipe Extractor + download do stream)
// ---------------------------------------------------------------------------
const PLUGIN_JAVA = `package com.sukytube.plugins;

import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.schabi.newpipe.extractor.NewPipe;
import org.schabi.newpipe.extractor.stream.AudioStream;
import org.schabi.newpipe.extractor.stream.StreamInfo;
import org.schabi.newpipe.extractor.stream.VideoStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.List;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;

@CapacitorPlugin(name = "YtDlp")
public class MediaExtractPlugin extends Plugin {

    private static final String TAG = "MediaExtract";
    private static final OkHttpClient HTTP = new OkHttpClient();
    private static volatile boolean inited = false;

    private static synchronized void ensureInit() {
        if (!inited) {
            NewPipe.init(DownloaderImpl.getInstance());
            inited = true;
        }
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject o = new JSObject();
        o.put("available", true);
        o.put("engine", "NewPipeExtractor");
        call.resolve(o);
    }

    @PluginMethod
    public void extract(PluginCall call) {
        final String url = call.getString("url");
        if (url == null || url.trim().isEmpty()) {
            call.reject("Parametro url e obrigatorio.");
            return;
        }

        new Thread(() -> {
            try {
                ensureInit();
                StreamInfo info = StreamInfo.getInfo(url.trim());
                String title = info.getName() != null ? info.getName() : "midia";
                String safe = title.replaceAll("[^a-zA-Z0-9._\\- ]+", " ").replaceAll(" +", " ").trim();
                if (safe.length() > 80) safe = safe.substring(0, 80);
                if (safe.isEmpty()) safe = "midia";

                String streamUrl = null;
                String ext = "mp4";

                // Preferir video progressivo (ja com audio)
                List<VideoStream> videos = info.getVideoStreams();
                if (videos != null && !videos.isEmpty()) {
                    VideoStream best = videos.get(videos.size() - 1);
                    for (VideoStream v : videos) {
                        if (v.getHeight() > best.getHeight()) best = v;
                    }
                    streamUrl = best.getContent();
                    String fmt = best.getFormat() != null ? best.getFormat().getSuffix() : null;
                    if (fmt != null && !fmt.isEmpty()) ext = fmt;
                }

                // Senao, melhor audio
                if (streamUrl == null || streamUrl.isEmpty()) {
                    List<AudioStream> audios = info.getAudioStreams();
                    if (audios != null && !audios.isEmpty()) {
                        AudioStream bestA = audios.get(0);
                        for (AudioStream a : audios) {
                            if (a.getAverageBitrate() > bestA.getAverageBitrate()) bestA = a;
                        }
                        streamUrl = bestA.getContent();
                        String fmt = bestA.getFormat() != null ? bestA.getFormat().getSuffix() : null;
                        if (fmt != null && !fmt.isEmpty()) ext = fmt;
                        else ext = "m4a";
                    }
                }

                if (streamUrl == null || streamUrl.isEmpty()) {
                    call.reject("Nenhum stream disponivel para este link.");
                    return;
                }

                File dir = getActivity().getExternalFilesDir(null);
                if (dir == null) dir = getActivity().getFilesDir();
                File out = new File(dir, safe + "." + ext);

                Request req = new Request.Builder()
                    .url(streamUrl)
                    .header("User-Agent", "Mozilla/5.0")
                    .build();

                try (Response resp = HTTP.newCall(req).execute()) {
                    if (!resp.isSuccessful()) {
                        call.reject("Falha no download HTTP: " + resp.code());
                        return;
                    }
                    ResponseBody body = resp.body();
                    if (body == null) {
                        call.reject("Resposta vazia no download.");
                        return;
                    }
                    try (InputStream in = body.byteStream();
                         FileOutputStream fos = new FileOutputStream(out)) {
                        byte[] buf = new byte[8192];
                        int n;
                        while ((n = in.read(buf)) != -1) {
                            fos.write(buf, 0, n);
                        }
                    }
                }

                JSObject result = new JSObject();
                result.put("filePath", out.getAbsolutePath());
                result.put("title", title);
                result.put("engine", "NewPipeExtractor");
                call.resolve(result);
            } catch (Exception e) {
                Log.e(TAG, "extract falhou", e);
                String msg = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
                call.reject("Extracao falhou: " + msg);
            }
        }).start();
    }
}
`;
fs.writeFileSync(path.join(pluginDir, 'MediaExtractPlugin.java'), PLUGIN_JAVA);
console.log('Escrito: MediaExtractPlugin.java');

// ---------------------------------------------------------------------------
// 5. MainActivity
// ---------------------------------------------------------------------------
const MAIN_JAVA = `package com.sukytube.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.sukytube.plugins.MediaExtractPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MediaExtractPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`;
fs.writeFileSync(path.join(appDir, 'MainActivity.java'), MAIN_JAVA);
console.log('Escrito: MainActivity.java');

// ---------------------------------------------------------------------------
// 6. INTERNET permission (por garantia)
// ---------------------------------------------------------------------------
const manifestPath = path.join(ANDROID_MAIN, 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let man = fs.readFileSync(manifestPath, 'utf8');
  if (!man.includes('android.permission.INTERNET')) {
    man = man.replace(
      '<manifest',
      '<manifest\\n    xmlns:tools="http://schemas.android.com/tools"'
    );
    // Capacitor ja costuma ter INTERNET; se nao, injeta
    man = man.replace(
      /<manifest[^>]*>/,
      (m) => m + '\\n    <uses-permission android:name="android.permission.INTERNET" />'
    );
    fs.writeFileSync(manifestPath, man);
    console.log('INTERNET permission verificada no manifest');
  }
}

console.log('=== patch concluido (NewPipe Extractor v0.27.2) ===');
