// frontend/app.js
const API_URL = window.SUKYTUBE_API || 'http://localhost:3001';
let currentUploadId = null;
let progressInterval = null;

// Elementos da UI
const urlInput = document.getElementById('url');
const analyzeBtn = document.getElementById('analyzeBtn');
const mediaPanel = document.getElementById('mediaPanel');
const optionsDiv = document.getElementById('options');
const processingDiv = document.getElementById('processing');
const successDiv = document.getElementById('success');
const upBar = document.getElementById('upBar');
const upPct = document.getElementById('upPct');
const pName = document.getElementById('pName');
const pPct = document.getElementById('pPct');
const pStatus = document.getElementById('pStatus');
const dlBtn = document.getElementById('dlBtn');
const sInfo = document.getElementById('sInfo');
const cancelBtn = document.getElementById('cancelBtn');

// Inicialização
document.addEventListener('DOMContentLoaded', () => {
    loadLibrary();
    setupTheme();
});

// 1. Analisar Link
document.getElementById('analyzeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = urlInput.value.trim();
    if (!url) return showError('Cole um link válido.');

    try {
        showLoading(analyzeBtn, true);
        const res = await fetch(`${API_URL}/api/analyze`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-client-id': getClientId() },
            body: JSON.stringify({ url })
        });
        
        if (!res.ok) throw new Error(await res.json().then(d => d.error));
        const data = await res.json();
        displayMediaInfo(data);
    } catch (err) {
        showError(err.message);
    } finally {
        showLoading(analyzeBtn, false);
    }
});

// Exibir informações do vídeo e opções
function displayMediaInfo(info) {
    mediaPanel.innerHTML = `
        <img src="${info.thumbnail || ''}" alt="Thumbnail" style="max-width:100%; border-radius:8px;">
        <h3>${info.title}</h3>
        <p><strong>Plataforma:</strong> ${info.platform || 'Desconhecida'}</p>
        <p><strong>Duração:</strong> ${formatDuration(info.duration)}</p>
        
        <div class="download-options">
            <button class="btn btn-glow" id="startVideoDownload">📹 Baixar Vídeo</button>
            <button class="btn btn-glow" id="startAudioDownload">🎵 Baixar Áudio</button>
        </div>
    `;
    
    // Configurar botões de download
    document.getElementById('startVideoDownload').addEventListener('click', () => {
        startImportProcess(info.url, 'video');
    });
    
    document.getElementById('startAudioDownload').addEventListener('click', () => {
        startImportProcess(info.url, 'audio');
    });
    
    mediaPanel.hidden = false;
    optionsDiv.hidden = true;
}

// 2. Processo de Importação/Download Real
async function startImportProcess(url, type = 'video') {
    try {
        showProcessing(true);
        // O backend trata o tipo 'video' ou 'audio' para aplicar as flags corretas do yt-dlp
        const res = await fetch(`${API_URL}/api/import`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-client-id': getClientId() },
            body: JSON.stringify({ 
                url, 
                quality: type === 'audio' ? 'bestaudio' : 'bestvideo+bestaudio',
                format: type === 'audio' ? 'mp3' : 'mp4'
            })
        });
        
        if (!res.ok) throw new Error(await res.json().error);
        const data = await res.json();
        
        monitorProgress(data.importId);
    } catch (err) {
        showError(err.message);
        showProcessing(false);
    }
}

// Monitorar progresso do download
async function monitorProgress(importId) {
    const check = async () => {
        try {
            const res = await fetch(`${API_URL}/api/imports/${importId}`, {
                headers: { 'x-client-id': getClientId() }
            });
            const data = await res.json();
            
            if (data.progress !== undefined) {
                pPct.textContent = `${data.progress}%`;
                upBar.style.width = `${data.progress}%`;
                // Se houver velocidade e tamanho estimado, podemos exibir tempo restante
                if(data.speed && data.size) {
                    const remaining = Math.max(0, ((data.size / 1024) - (data.processed / 1024)) / (data.speed / 1024));
                    pStatus.textContent = `Velocidade: ${formatSize(data.speed)} | Restante: ${formatTime(remaining)}`;
                } else {
                    pStatus.textContent = 'Processando...';
                }
            }
            
            if (data.status === 'done') {
                showProcessing(false);
                showSuccess(data.upload);
            } else if (data.status === 'error') {
                showError(data.error || 'Erro ao baixar o vídeo.');
                showProcessing(false);
            }
        } catch (e) {
            console.error(e);
        }
    };
    
    check();
    progressInterval = setInterval(check, 1000);
}

// Mostrar sucesso
function showSuccess(uploadData) {
    successDiv.hidden = false;
    sInfo.innerHTML = `
        <dt>Tamanho:</dt><dd>${formatSize(uploadData.size)}</dd>
        <dt>Duração:</dt><dd>${formatDuration(uploadData.duration)}</dd>
    `;
    // O botão de download deve apontar para o endpoint correto de download
    dlBtn.href = `${API_URL}/api/download/${uploadData.id}`;
    clearInterval(progressInterval);
}

// Utilitários
function getClientId() {
    let cid = localStorage.getItem('suky_client_id');
    if (!cid) {
        cid = crypto.randomUUID();
        localStorage.setItem('suky_client_id', cid);
    }
    return cid;
}

function formatDuration(sec) {
    if (!sec) return '--:--';
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    return h > 0 ? `${h}:${m.toString().padStart(2,'0')}:${s.toString().padStart(2,'0')}` : `${m}:${s.toString().padStart(2,'0')}`;
}

function formatSize(bytes) {
    if (!bytes) return '0 B';
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(2)} ${sizes[i]}`;
}

function formatTime(seconds) {
    if (!seconds) return '0s';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}m ${s}s`;
}

function showProcessing(show) {
    processingDiv.hidden = !show;
    if (show) {
        pPct.textContent = '0%';
        upBar.style.width = '0%';
        pStatus.textContent = 'Iniciando download...';
    }
}

function showLoading(btn, loading) {
    btn.disabled = loading;
    btn.textContent = loading ? 'Analisando...' : 'ANALISAR VÍDEO';
}

function showError(msg) {
    alert(msg); 
}

function loadLibrary() {
    // Carregar histórico de downloads
    fetch(`${API_URL}/api/library`, { headers: { 'x-client-id': getClientId() } })
        .then(r => r.json())
        .then(items => {
            const list = document.getElementById('library');
            list.innerHTML = '';
            items.forEach(item => {
                const div = document.createElement('div');
                div.className = 'card';
                div.innerHTML = `<strong>${item.name}</strong><br><small>${item.format} - ${item.quality}</small>`;
                list.appendChild(div);
            });
        });
}
