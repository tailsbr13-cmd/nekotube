'use strict';
/**
 * app.js — SUKYTUBE
 * Link YouTube no Android → plugin NewPipe Extractor → arquivo no aparelho.
 */

(function () {
  const $ = (id) => document.getElementById(id);

  function setStatus(text, show) {
    const area = $('statusArea');
    const el = $('statusText');
    if (el) el.textContent = text || '';
    if (area) area.classList.toggle('hidden', show === false);
  }

  function showResult(html) {
    const area = $('resultArea');
    const info = $('mediaInfo');
    if (info) info.innerHTML = html;
    if (area) area.classList.remove('hidden');
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function escapeAttr(s) {
    return escapeHtml(s).replace(/'/g, '&#39;');
  }

  function isNative() {
    try {
      return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    } catch {
      return false;
    }
  }

  async function shareOrOpen(filePath) {
    try {
      if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Share) {
        await window.Capacitor.Plugins.Share.share({
          title: 'SUKYTUBE',
          url: filePath.startsWith('file') ? filePath : 'file://' + filePath,
        });
      } else {
        alert('Arquivo em:\\n' + filePath);
      }
    } catch (e) {
      alert('Arquivo em:\\n' + filePath);
    }
  }

  async function analyzeLink() {
    const input = $('urlInput');
    const url = (input && input.value || '').trim();
    if (!url) {
      alert('Cole um link valido.');
      return;
    }

    setStatus('Analisando...', true);
    $('resultArea') && $('resultArea').classList.add('hidden');

    try {
      if (!window.SukySources || typeof window.SukySources.analyze !== 'function') {
        throw new Error('sources.js nao carregou.');
      }

      const info = await window.SukySources.analyze(url);

      if (info.type === 'native-file' && info.filePath) {
        setStatus('Download concluido.');
        showResult(
          '<strong>Titulo:</strong> ' + escapeHtml(info.title || 'Midia') + '<br>' +
          '<strong>Motor:</strong> ' + escapeHtml(info.engine || 'NewPipeExtractor') + '<br>' +
          '<strong>Arquivo:</strong> <code>' + escapeHtml(info.filePath) + '</code>'
        );
        const btn = $('downloadBtn');
        if (btn) {
          btn.textContent = 'Abrir / compartilhar';
          btn.onclick = function () { shareOrOpen(info.filePath); };
        }
        return;
      }

      if (info.type === 'preview') {
        setStatus(info.note || 'Previa');
        var html =
          '<strong>Titulo:</strong> ' + escapeHtml(info.title || '') + '<br>' +
          '<strong>Plataforma:</strong> ' + escapeHtml(info.platform || '');
        if (info.thumbnail) {
          html += '<br><img src="' + escapeAttr(info.thumbnail) + '" alt="thumb" style="max-width:100%;margin-top:8px;border-radius:8px">';
        }
        if (info.error) {
          html += '<br><span style="color:#f66">Erro: ' + escapeHtml(info.error) + '</span>';
        }
        if (!isNative()) {
          html += '<br><small>No app Android, links do YouTube tentam download com NewPipe Extractor.</small>';
        }
        showResult(html);
        return;
      }

      if (info.type === 'direct') {
        setStatus('Fonte livre reconhecida.');
        showResult(
          '<strong>Fonte livre</strong><br>' +
          '<a href="' + escapeAttr(info.url) + '" target="_blank" rel="noopener">Abrir midia</a>'
        );
        return;
      }

      showResult('<pre>' + escapeHtml(JSON.stringify(info, null, 2)) + '</pre>');
      setStatus('Pronto.');
    } catch (err) {
      console.error(err);
      setStatus('Erro: ' + (err.message || err), true);
      showResult('<span style="color:#f66">' + escapeHtml(err.message || String(err)) + '</span>');
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    var btn = $('analyzeBtn');
    if (btn) btn.addEventListener('click', analyzeLink);
    var input = $('urlInput');
    if (input) {
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') analyzeLink();
      });
    }
    var fileBtn = $('fileBtn');
    var fileInput = $('fileInput');
    if (fileBtn && fileInput) {
      fileBtn.addEventListener('click', function () { fileInput.click(); });
      fileInput.addEventListener('change', function () {
        var f = fileInput.files && fileInput.files[0];
        if (!f) return;
        setStatus('Arquivo local: ' + f.name, true);
        showResult('<strong>Arquivo:</strong> ' + escapeHtml(f.name));
      });
    }
  });
})();
