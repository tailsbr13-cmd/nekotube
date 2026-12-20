package com.sukytube.plugins;

import android.content.Context;
import androidx.annotation.NonNull;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.InputStream;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;

@CapacitorPlugin(name = "YtDlp")
public class YtDlpPlugin extends Plugin {
    
    private File ytDlpBin;

    @Override
    public void load() {
        super.load();
        try {
            // Verifica se o binário já existe no diretório privado
            File dir = getActivity().getDir("ytbin", Context.MODE_PRIVATE);
            ytDlpBin = new File(dir, "yt-dlp");
            
            if (!ytDlpBin.exists()) {
                // Copia dos assets para o diretório executável
                try (InputStream in = getActivity().getAssets().open("yt-dlp")) {
                    try (FileOutputStream out = new FileOutputStream(ytDlpBin)) {
                        byte[] buffer = new byte[1024];
                        int read;
                        while ((read = in.read(buffer)) != -1) {
                            out.write(read);
                        }
                    }
                }
                ytDlpBin.setExecutable(true);
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    @PluginMethod
    public void extract(PluginCall call) {
        String url = call.getString("url");
        String outputDir = call.getString("outputDir", getActivity().getExternalFilesDir(null).toString());
        
        if (ytDlpBin == null) {
            call.reject("Binário yt-dlp não encontrado.");
            return;
        }

        new Thread(() -> {
            try {
                List<String> command = new ArrayList<>();
                command.add(ytDlpBin.getAbsolutePath());
                command.add("-f");
                command.add("bv*/ba/b"); // Melhor vídeo, melhor áudio, ou só áudio
                command.add("--no-playlist");
                command.add("-o");
                command.add(outputDir + "/%(title)s.%(ext)s");
                command.add(url);

                ProcessBuilder pb = new ProcessBuilder(command);
                pb.redirectErrorStream(true);
                Process p = pb.start();
                
                int exitCode = p.waitFor();
                
                if (exitCode == 0) {
                    // Tenta encontrar o arquivo criado
                    File dir = new File(outputDir);
                    File[] files = dir.listFiles((d, name) -> name.startsWith("Espelho")); // Exemplo de nome
                    String filePath = files != null && files.length > 0 ? files[0].getAbsolutePath() : null;
                    
                    call.success(new org.json.JSONObject().put("filePath", filePath));
                } else {
                    call.reject("Falha na extração via yt-dlp. Código: " + exitCode);
                }
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        }).start();
    }
}
