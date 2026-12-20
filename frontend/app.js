// frontend/app.js
import { analyze, AUDIO_FORMATS } from './sources.js';
import { convertFile, getProgress } from './engine.js'; // Ajuste o nome da função conforme seu engine.js real

document.addEventListener('DOMContentLoaded', () => {
    const urlInput = document.getElementById('urlInput');
    const analyzeBtn = document.getElementById('analyzeBtn');
    const fileBtn = document.getElementById('fileBtn');
    const fileInput = document.getElementById('fileInput');
    const statusArea = document.getElementById('statusArea');
    const statusText = document.getElementById('statusText');
    const resultArea = document.getElementById('resultArea');
    const mediaInfo = document.getElementById('mediaInfo');
    const conversionOptions = document.getElementById('conversionOptions');
    const downloadBtn = document.getElementById('downloadBtn');

    // Função para mostrar status
    const showStatus = (msg) => {
        statusArea.classList.remove('hidden');
        statusText.textContent = msg;
    };

    // Analisar Link
    analyzeBtn.addEventListener('click', async () => {
        const url = urlInput.value.trim();
        if (!url) return alert("Digite um link válido.");

        showStatus("Analisando link...");
        
        try {
            const info = await analyze(url);
            displayResult(info);
            showStatus("Link analisado com sucesso!");
        } catch (error) {
            showStatus(`Erro: ${error.message}`);
        }
    });

    // Selecionar Arquivo Local
    fileBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            showStatus(`Arquivo selecionado: ${file.name}`);
            // Aqui você pode chamar uma função para "analisar" o arquivo local
            // Se o engine.js tiver uma função probeFile, use-a aqui.
            displayResult({ 
                title: file.name, 
                size: file.size, 
                format: file.name.split('.').pop() 
            });
        }
    });

    // Exibir Resultados
    function displayResult(info) {
        resultArea.classList.remove('hidden');
        mediaInfo.innerHTML = `
            <strong>Título:</strong> ${info.title}<br>
            <strong>Duração/Tamanho:</strong> ${info.duration || 'N/A'}<br>
            <strong>Qualidade:</strong> ${info.quality || 'Auto'}
        `;
        
        // Opções de conversão
        conversionOptions.innerHTML = '<p>Formato de saída:</p>';
        AUDIO_FORMATS.forEach(fmt => {
            const btn = document.createElement('button');
            btn.textContent = `Converter para .${fmt}`;
            btn.onclick = () => startConversion(fileInput.files[0] || null, fmt);
            conversionOptions.appendChild(btn);
        });
    }

    // Iniciar Conversão
    async function startConversion(file, format) {
        showStatus(`Convertendo para ${format}...`);
        try {
            // Assumindo que engine.js exporta uma função chamada convertFile
            // Se o seu engine.js tiver outra estrutura, ajuste aqui.
            await convertFile(file, format); 
            showStatus("Conversão concluída! Pronto para baixar.");
            downloadBtn.style.display = 'inline-block';
        } catch (err) {
            showStatus(`Erro na conversão: ${err.message}`);
        }
    }

    // Download
    downloadBtn.addEventListener('click', () => {
        // Lógica para salvar o arquivo final
        alert("Iniciando download do arquivo convertido...");
    });
});
