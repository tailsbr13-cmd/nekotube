// frontend/app.js// frontend/app.js (Versão atualizada para usar o Plugin Nativo)

import { Plugins } from '@capacitor/core'; // Importa o núcleo do Capacitor
import { analyze, AUDIO_FORMATS } from './sources.js';

const { YtDlp } = Plugins; // Acessa o plugin registrado no Java

document.addEventListener('DOMContentLoaded', () => {
    const urlInput = document.getElementById('urlInput');
    const analyzeBtn = document.getElementById('analyzeBtn');
    const statusText = document.getElementById('statusText');
    const resultArea = document.getElementById('resultArea');
    const mediaInfo = document.getElementById('mediaInfo');
    const downloadBtn = document.getElementById('downloadBtn');

    analyzeBtn.addEventListener('click', async () => {
        const url = urlInput.value.trim();
        if (!url) return alert("Digite um link válido.");

        statusText.textContent = "Extraindo vídeo via yt-dlp...";
        
        try {
            // AQUI é a comunicação com o plugin Java
            const result = await YtDlp.extract({ 
                url: url, 
                outputDir: "/sdcard/Download/SUKYTUBE" 
            });

            if (result.filePath) {
                statusText.textContent = "Download concluído!";
                displayResult({ title: "Vídeo Extraído", filePath: result.filePath });
                
                // Mostrar botão de download local
                downloadBtn.onclick = () => {
                    // Abre o arquivo ou permite salvar
                    window.open(`file://${result.filePath}`);
                };
            } else {
                throw new Error("Falha na extração");
            }

        } catch (error) {
            console.error(error);
            statusText.textContent = `Erro: ${error.message}. Tentando fallback web...`;
            
            // Fallback: Se o plugin falhar, tenta o JS normal
            try {
                const info = await analyze(url);
                displayResult(info);
            } catch (e) {
                statusText.textContent = "Tudo falhou.";
            }
        }
    });

    function displayResult(info) {
        resultArea.classList.remove('hidden');
        mediaInfo.innerHTML = `<strong>Título:</strong> ${info.title}`;
    }
});
