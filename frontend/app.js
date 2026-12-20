'use strict';

// --- IMPORTAÇÃO DOS MÓDULOS ---
import { analyze, normalizeUrl } from './sources.mjs';

// --- RESTANTE DO CÓDIGO (Mantido intacto para preservar suas funções) ---

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  kids.flat().forEach((c) => e.append(c));
  return e;
};
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

const fmtDur = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const fmtSize = (b) => b >= 1e9 ? (b / 1e9).toFixed(2) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
const fmtDate = (t) => new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

// ---------- Configurações / tema ----------
const settings = { theme: store.get('nk_theme', 'dark'), msgs: store.get('nk_msgs', true), stars: store.get('nk_stars', true) };
function applySettings() {
  document.documentElement.dataset.theme = settings.theme;
  $('#optTheme').checked = settings.theme === 'dark';
  $('#optMsgs').checked = settings.msgs;
  $('#optStars').checked = settings.settings.stars;
  store.set('nk_theme', settings.theme); store.set('nk_msgs', settings.msgs); store.set('nk_stars', settings.stars);
}
$('#themeBtn').onclick = () => { settings.theme = settings.theme === 'dark' ? 'light' : 'dark'; applySettings(); };
$('#optTheme').onchange = (e) => { settings.theme = e.target.checked ? 'dark' : 'light'; applySettings(); };
$('#optMsgs').onchange = (e) => { settings.msgs = e.target.checked; applySettings(); };
$('#optStars').onchange = (e) => { settings.stars = e.target.checked; applySettings(); };

// ---------- Estrelas ----------
(function stars() {
  const cv = $('#stars'), ctx = cv.getContext('2d');
  let W, H, list = [];
  const resize = () => {
    W = cv.width = innerWidth; H = cv.height = innerHeight;
    list = Array.from({ length: Math.min(110, Math.floor(W * H / 14000)) }, () => ({
      x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.6 + .3,
      s: Math.random() * .02 + .005, p: Math.random() * 6.28, c: Math.random() < .25 ? '232,165,232' : '133,201,255' }));
  };
  addEventListener('resize', resize); resize();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  (function draw(t = 0) {
    ctx.clearRect(0, 0, W, H);
    if (settings.stars) for (const s of list) {
      const a = still ? .6 : .25 + .75 * Math.abs(Math.sin(s.p + t * s.s));
      ctx.fillStyle = `rgba(${s.c},${a})`; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.28); ctx.fill();
    }
    if (!still) requestAnimationFrame(draw);
  })();
})();

// ---------- Utilidades de UI ----------
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 4500); }
function showError(msg) { const e = $('#urlError'); e.textContent = msg; e.hidden = !msg; }
const show = (sel, on = true) => ($(sel).hidden = !on);
const MSG = {
  audio: ['A Grande e Poderosa Trixie aprova esta conversão!', 'Trixie garante: nenhum truque, só talento.', 'Até a plateia mais difícil aplaudiria este áudio!'],
  video: ['Mais uma pequena magia concluída!', 'Starlight confirma: tudo em perfeita harmonia.', 'Mágica bem-feita, do jeito certo.'],
};
const randomMsg = (mode) => MSG[mode][Math.floor(Math.random() * MSG[mode].length)];


// ---------- Ambiente (app Android ou navegador) ----------
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const P = NATIVE ? (window.Capacitor.Plugins || {}) : {};
const MAX_MB = 500; 
const MAX_BYTES = MAX_MB * 1048576;
let upload = null, converting = false, lastMode = 'audio', tempFiles = [];

// ---------- Rede (só para consultar/baixar das fontes autorizadas) ----------
const http = {
  async json(url) {
    if (NATIVE && P.CapacitorHttp) {
      const r = await P.CapacitorHttp.get({ url, headers: { Accept: 'application/json' } });
      if (r.status >= 400) throw new Error('HTTP ' + r.status);
      return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
    }
    const r = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  },
};

// ---------- Armazenamento local: arquivos no aparelho, índice no localStorage ----------
const LIB_KEY = 'sk_library';
const libMeta = { get: () => store.get(LIB_KEY, []), set: (v) => store.set(LIB_KEY, v) };
const rid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
const b64 = (blob) => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result).split(',')[1] || ''); f.onerror = rej; f.readAsDataURL(blob); });

const idb = {
  db: null,
  open() {
    return this.db || (this.db = new Promise((res, rej) => {
      const r = indexedDB.open('sukytube', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('files');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
  },
  async tx(mode, fn) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction('files', mode); const q = fn(t.objectStore('files')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); },
  put(k, v) { return this.tx('readwrite', (s) => s.put(v, k)); },
  get(k) { return this.tx('readonly', (s) => s.get(k)); },
  del(k) { return this.tx('readwrite', (s) => s.delete(k)); },
};

async function nativeSave(blob, filename) {
  const FS = P.Filesystem; if (!FS) throw new Error('Armazenamento do aparelho indisponível.');
  try { await FS.requestPermissions(); } catch {}
  let lastErr;
  for (const directory of ['DOCUMENTS', 'EXTERNAL']) {
    try {
      const dot = filename.lastIndexOf('.'), base = filename.slice(0, dot), ext = filename.slice(dot);
      let path = 'SUKYTUBE/' + filename;
      for (let n = 2; n < 50; n++) { try { await FS.stat({ path, directory }); path = `SUKYTUBE/${base} (${n})${ext}`; } catch { break; } }
      const CH = 3 * 1024 * 1024; 
      for (let off = 0; off < blob.size || off === 0; off += CH) {
        const data = await b64(blob.slice(off, off + CH));
        if (off === 0) await FS.writeFile({ path, directory, data, recursive: true });
        else await FS.appendFile({ path, directory, data });
        if (blob.size === 0) break;
      }
      const { uri } = await FS.getUri({ path, directory });
      return { directory, path, uri, where: directory === 'DOCUMENTS' ? 'Documentos/SUKYTUBE' : 'Android/data/com.sukytube.app/files/SUKYTUBE' };
    } catch (e) { lastErr = e; try { await FS.deleteFile({ path: 'SUKYTUBE/' + filename, directory }); } catch {} }
  }
  throw new Error('Não consegui salvar o arquivo no aparelho' + (lastErr && lastErr.message ? ': ' + lastErr.message : '.'));
}

const lib = {
  list: () => libMeta.get().slice().sort((a, b) => b.createdAt - a.createdAt),
  async add(result, up) {
    const item = { id: rid(), name: result.filename, format: result.ext.toUpperCase(), quality: result.quality, size: result.blob.size, thumb: up.thumb || null, createdAt: Date.now() };
    if (NATIVE) Object.assign(item, { store: 'native' }, await nativeSave(result.blob, result.filename));
    else { await idb.put(item.id, result.blob); item.store = 'idb'; }
    libMeta.set([item, ...libMeta.get()]);
    return item;
  },
  async open(item) {
    if (item.store === 'native') {
      if (!P.Share) throw new Error('Arquivo salvo em ' + item.where + '.');
      await P.Share.share({ title: item.name, files: [item.uri], dialogTitle: 'Abrir ou compartilhar' });
    } else {
      const blob = await idb.get(item.id); if (!blob) throw new Error('O arquivo não está mais neste navegador.');
      const url = URL.createObjectURL(blob);
      const a = el('a', { href: url, download: item.name }); document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  },
  async remove(item) {
    try { if (item.store === 'native') await P.Filesystem.deleteFile({ path: item.path, directory: item.directory }); else await idb.del(item.id); } catch {}
    libMeta.set(libMeta.get().filter((i) => i.id !== item.id));
  },
};

// ---------- Análise de link (CORREÇÃO AQUI) ----------
$('#analyzeForm').onsubmit = async (e) => {
  e.preventDefault(); showError('');
  const url = $('#url').value.trim();
  if (!url) return showError('Cole um link para começar.');
  const btn = $('#analyzeBtn'); btn.disabled = true; btn.textContent = 'ANALISANDO…';
  try { 
    // Chama a função importada do módulo
    renderMedia(await analyze(url, http)); 
  }
  catch (err) { showError(err.message); show('#mediaPanel', false); }
  finally { btn.disabled = false; btn.textContent = 'ANALISAR VÍDEO'; }
};

function renderMedia(m) {
  const p = $('#mediaPanel'); p.replaceChildren(
    el('div', { class: 'media' },
      m.thumbnail ? el('img', { src: m.thumbnail, alt: '', referrerpolicy: 'no-referrer' }) : '',
      el('div', {},
        el('h3', {}, m.title), el('div', { class: 'muted' }, 'Canal: ' + m.channel),
        el('div', { class: 'muted' }, 'Duração: ' + (m.duration != null ? fmtDur(m.duration) : 'indisponível')),
        el('span', { class: 'badge' + (m.availability.downloadable ? ' ok' : '') }, m.availability.label),
        el('p', { class: 'muted small' }, m.availability.reason),
        ...m.warnings.map((w) => el('p', { class: 'muted small' }, 'ℹ ' + w)))));
  show('#options', false); show('#success', false);
  show('#mediaPanel'); p.scrollIntoView({ behavior: 'smooth', block: 'center' });
  if (m.kind === 'remote') return importRemote(m);
  const d = $('#drop'); d.classList.add('hint'); setTimeout(() => d.classList.remove('hint'), 3500);
}

// ---------- Importação por link (fontes autorizadas), direto no aparelho ----------
function setUp(label, pct) {
  $('#uploadProgress strong').textContent = label;
  $('#upBar').style.width = (pct == null ? 0 : pct) + '%'; $('#upPct').textContent = pct == null ? '…' : pct + '%';
}
async function cleanupTemp() {
  const list = tempFiles; tempFiles = [];
  for (const f of list) { try { await P.Filesystem.deleteFile(f); } catch {} }
}
async function downloadMedia(url, onPct) {
  if (NATIVE && P.Filesystem) {
    await cleanupTemp();
    const path = 'import/' + rid() + '.bin', directory = 'CACHE';
    tempFiles.push({ path, directory });
    const h = await P.Filesystem.addListener('progress', (e) => { if (e.url === url && e.contentLength > 0) onPct(Math.round(e.bytes / e.contentLength * 100)); });
    try { await P.Filesystem.downloadFile({ url, path, directory, recursive: true, progress: true }); }
    catch (e) { throw new Error('O download falhou. Confira a conexão e se o link ainda existe.'); }
    finally { try { h.remove(); } catch {} }
    const { uri } = await P.Filesystem.getUri({ path, directory });
    const blob = await (await fetch(window.Capacitor.convertFileSrc(uri))).blob();
    return blob;
  }
  let r;
  try { r = await fetch(url); } catch { throw new Error('O navegador bloqueou o download direto dessa fonte. No app do SUKYTUBE para Android isso funciona; aqui, baixe o arquivo e envie-o pelo botão de selecionar.'); }
  if (!r.ok) throw new Error('O download falhou (HTTP ' + r.status + ').');
  const total = +r.headers.get('content-length') || 0;
  if (total > MAX_BYTES) throw new Error(`Arquivo maior que o limite de ${MAX_MB} MB.`);
  const reader = r.body.getReader(), parts = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    parts.push(value); got += value.length;
    if (got > MAX_BYTES) { reader.cancel(); throw new Error(`Arquivo maior que o limite de ${MAX_MB} MB.`); }
    if (total) onPct(Math.round(got / total * 100));
  }
  return new Blob(parts);
}

async function importRemote(m) {
  show('#processing', false);
  if (m.size && m.size > MAX_BYTES) { showError(`Esse arquivo tem ${fmtSize(m.size)}, acima do limite de ${MAX_MB} MB do conversor no aparelho.`); return; }
  setUp('Importando mídia…', 0); show('#uploadProgress');
  try {
    const blob = await downloadMedia(m.url, (p) => setUp('Importando mídia…', p));
    if (blob.size > MAX_BYTES) throw new Error(`Arquivo maior que o limite de ${MAX_MB} MB.`);
    await prepare(blob, m.name || m.title);
  } catch (err) { showError(err.message); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  finally { show('#uploadProgress', false); setUp('Lendo arquivo…', 0); }
}

// ---------- Arquivo do próprio aparelho ----------
const drop = $('#drop');
drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#file').click(); } });
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => { if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); });
$('#file').onchange = (e) => { if (e.target.files[0]) handleFile(e.target.files[0]); e.target.value = ''; };

async function handleFile(file) {
  showError('');
  if (file.size > MAX_BYTES) return showError(`Arquivo maior que o limite de ${MAX_MB} MB para converter no aparelho.`);
  show('#options', false); show('#success', false); show('#processing', false);
  setUp('Lendo arquivo…', null); show('#uploadProgress');
  $('#uploadProgress').scrollIntoView({ behavior: 'smooth', block: 'center' });
  try { await prepare(file, file.name); }
  catch (err) { showError(err.message); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  finally { show('#uploadProgress', false); }
}

// Lê o arquivo (duração, faixas, miniatura) e abre as opções de conversão.
async function prepare(blob, name) {
  if (typeof WebAssembly !== 'object') throw new Error('Este aparelho não suporta o conversor (WebAssembly).');
  setUp('Analisando arquivo…', null);
  const info = await SukyEngine.probe(blob);
  upload = {
    blob, name: String(name || 'midia').replace(/\.[^.]+$/, ''), size: blob.size, ...info,
    audio: { formats: SukyEngine.AUDIO_FORMATS, bitrates: SukyEngine.BITRATES },
    video: { formats: ['mp4'], heights: info.hasVideo ? SukyEngine.videoHeights(info.height) : [] },
  };
  renderOptions(upload);
}

function fill(sel, opts) { sel.replaceChildren(...opts.map(([v, t]) => el('option', { value: v }, t))); }
function renderOptions(u) {
  show('#mediaPanel', false);
  const p = $('#mediaPanel');
  p.replaceChildren(el('div', { class: 'media' },
    u.thumb ? el('img', { src: u.thumb, alt: '' }) : el('div', { class: 'char' }, '🎵'),
    el('div', {}, el('h3', {}, u.name), el('div', { class: 'muted' }, `Duração: ${fmtDur(u.duration)} · ${fmtSize(u.size)}`),
      el('span', { class: 'badge ok' }, 'Pronto para converter'))));
  show('#mediaPanel');
  fill($('#aFormat'), u.audio.formats.map((f) => [f, f.toUpperCase()]));
  fill($('#aQuality'), u.audio.bitrates.map((b) => [b, b + ' kbps']));
  fill($('#vQuality'), u.video.heights.map((h) => [h, h + 'p']));
  const updQ = () => show('#aQualWrap', $('#aFormat').value !== 'wav');
  $('#aFormat').onchange = updQ; updQ();
  $('#goAudio').disabled = !u.hasAudio; $('#aNote').textContent = u.hasAudio ? '' : 'Este arquivo não possui faixa de áudio.';
  $('#goVideo').disabled = !u.hasVideo; $('#vNote').textContent = u.hasVideo ? 'Roda no seu aparelho: vídeos longos podem demorar.' : 'Este arquivo não possui vídeo.';
  show('#options'); $('#options').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------- Conversão (no aparelho) ----------
function setProgress(p, status) { $('#pBar').style.width = p + '%'; $('#pPct').textContent = p + '%'; $('#pStatus').textContent = status; }
async function convert(mode) {
  if (!upload || converting) return;
  lastMode = mode; converting = true; show('#success', false);
  const opts = mode === 'audio'
    ? { mode, format: $('#aFormat').value, quality: +$('#aQuality').value }
    : { mode, format: 'mp4', quality: +$('#vQuality').value };
  $('#pName').textContent = upload.name; setProgress(0, 'Preparando o conversor…');
  $('#cancelBtn').disabled = false; show('#processing'); $('#processing').scrollIntoView({ behavior: 'smooth', block: 'center' });
  try {
    const r = await SukyEngine.convert(upload.blob, { ...opts, info: upload, name: upload.name }, (p) => setProgress(p, 'Convertendo…'));
    setProgress(100, 'Salvando no aparelho…');
    const item = await lib.add(r, upload);
    show('#processing', false); loadLibrary(); renderSuccess(item, r);
  } catch (err) {
    show('#processing', false);
    toast(err.cancelled ? 'Conversão cancelada.' : (err.message || 'A conversão falhou.'));
  } finally { converting = false; }
}
$('#cancelBtn').onclick = () => { if (!converting) return; $('#cancelBtn').disabled = true; $('#pStatus').textContent = 'Cancelando…'; SukyEngine.cancel(); };
$('#goAudio').onclick = () => convert('audio');
$('#goVideo').onclick = () => convert('video');

function renderSuccess(item) {
  const rows = [['Arquivo', item.name], ['Formato', item.format], ['Tamanho', fmtSize(item.size)], ['Qualidade', item.quality]];
  if (item.where) rows.push(['Salvo em', item.where]);
  $('#sInfo').replaceChildren(...rows.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v))));
  const b = $('#dlBtn'); b.href = '#'; b.removeAttribute('download');
  b.textContent = NATIVE ? 'ABRIR / COMPARTILHAR' : 'BAIXAR ARQUIVO';
  b.onclick = async (e) => { e.preventDefault(); try { await lib.open(item); } catch (err) { toast(err.message); } };
  const m = $('#magicMsg'); m.hidden = !settings.msgs; if (settings.msgs) m.textContent = '✦ ' + randomMsg(lastMode);
  show('#success'); $('#success').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// ---------- Biblioteca (guardada no próprio aparelho) ----------
function loadLibrary() {
  const box = $('#library'), items = lib.list();
  $('#clearAll').hidden = !items.length;
  if (!items.length) return box.replaceChildren(el('div', { class: 'empty' }, 'Sua biblioteca está vazia. As conversões aparecerão aqui.'));
  box.replaceChildren(...items.map((i) => el('div', { class: 'item' },
    el('div', { class: 'th', style: i.thumb ? `background-image:url("${i.thumb}")` : '' }, i.thumb ? '' : '🎵'),
    el('div', { class: 'meta' }, el('b', {}, i.name), el('span', {}, `${i.format} · ${i.quality} · ${fmtSize(i.size)} · ${fmtDate(i.createdAt)}`)),
    el('div', { class: 'acts' },
      el('button', { class: 'btn btn-blue', onclick: async () => { try { await lib.open(i); } catch (e) { toast(e.message); } } }, NATIVE ? 'Abrir' : 'Baixar'),
      el('button', { class: 'btn btn-ghost', 'aria-label': 'Excluir ' + i.name, onclick: async () => { await lib.remove(i); loadLibrary(); } }, 'Excluir')))));
}
$('#clearAll').onclick = async () => {
  if (!confirm('Limpar todo o histórico e apagar os arquivos salvos pelo SUKYTUBE?')) return;
  for (const i of lib.list()) await lib.remove(i);
  loadLibrary();
};

// ---------- Inicialização ----------
(function init() {
  applySettings(); loadLibrary();
  $('#limits').textContent = `Até ${MAX_MB} MB. Tudo é convertido no seu aparelho: nada é enviado a servidores. Use apenas mídias suas ou com licença.`;
  if (typeof WebAssembly !== 'object') { const b = $('#banner'); b.textContent = 'Este navegador não suporta o conversor do SUKYTUBE (WebAssembly).'; b.hidden = false; }
})();

// ---------- App Android (Capacitor) ----------
if (NATIVE) {
  document.documentElement.classList.add('native');
  if (P.App) P.App.addListener('backButton', () => {
    const away = scrollY > 120 || (location.hash && location.hash !== '#inicio');
    if (away) { history.replaceState(null, '', '#inicio'); scrollTo({ top: 0, behavior: 'smooth' }); }
    else P.App.minimizeApp ? P.App.minimizeApp() : P.App.exitApp();
  });
  if (P.StatusBar) { P.StatusBar.setStyle({ style: 'DARK' }).catch(() => {}); P.StatusBar.setBackgroundColor({ color: '#211634' }).catch(() => {}); }
  if (P.SplashScreen) P.SplashScreen.hide().catch(() => {});
}
