'use strict';
// Motor de conversão do SUKYTUBE — roda 100% no aparelho (FFmpeg em WebAssembly).
// Nada é enviado a servidor. Expõe window.SukyEngine.
(function () {
  const BASE = new URL('vendor/ffmpeg/', document.baseURI).href;
  const AUDIO = { mp3: ['-c:a', 'libmp3lame'], m4a: ['-c:a', 'aac', '-movflags', '+faststart'], wav: ['-c:a', 'pcm_s16le'] };
  const BITRATES = [128, 192, 320];
  const HEIGHTS = [360, 480, 720, 1080];
  const videoHeights = (h) => { const l = HEIGHTS.filter((x) => x <= h); return l.length ? l : [h - (h % 2)]; };

  let ff = null, loading = null, busy = false, cancelled = false, logCb = null, progCb = null;

  async function getFF() {
    if (ff) return ff;
    if (loading) return loading;
    loading = (async () => {
      const { FFmpeg } = await import(BASE + 'index.js');
      const inst = new FFmpeg();
      inst.on('log', ({ message }) => logCb && logCb(message));
      inst.on('progress', ({ progress }) => progCb && progCb(progress));
      await inst.load({ coreURL: BASE + 'ffmpeg-core.js', wasmURL: BASE + 'ffmpeg-core.wasm' });
      ff = inst; return inst;
    })();
    try { return await loading; } finally { loading = null; }
  }

  const sanitize = (n) => (String(n || 'midia').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)) || 'midia';
  const toSec = (t) => { const m = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(t); return m ? (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]) : null; };

  async function withInput(blob, fn) {
    const inst = await getFF();
    const dir = '/in';
    try { await inst.createDir(dir); } catch {}
    await inst.mount('WORKERFS', { blobs: [{ name: 'input', data: blob }] }, dir);
    try { return await fn(inst, dir + '/input'); }
    finally { try { await inst.unmount(dir); } catch {} }
  }

  // Lê duração, trilhas e altura; gera miniatura se houver vídeo.
  async function probe(blob) {
    if (busy) throw new Error('Já existe uma conversão em andamento.');
    busy = true; cancelled = false;
    try {
      return await withInput(blob, async (inst, input) => {
        let j;
        try {
          await inst.ffprobe(['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', input, '-o', 'probe.json']);
          j = JSON.parse(await inst.readFile('probe.json', 'utf8'));
          await inst.deleteFile('probe.json');
        } catch { throw new Error('Esse arquivo não é uma mídia válida.'); }
        const s = j.streams || [];
        const v = s.find((x) => x.codec_type === 'video' && !(x.disposition && x.disposition.attached_pic));
        const a = s.find((x) => x.codec_type === 'audio');
        if (!v && !a) throw new Error('Nenhuma faixa de áudio ou vídeo encontrada.');
        const info = {
          duration: parseFloat(j.format && j.format.duration) || 0, height: (v && v.height) || 0,
          vcodec: v && v.codec_name, acodec: a && a.codec_name, hasVideo: !!v, hasAudio: !!a, thumb: null,
        };
        if (!info.duration) throw new Error('Não foi possível determinar a duração do arquivo.');
        if (v) {
          try {
            const code = await inst.exec(['-v', 'error', '-ss', String(Math.min(1, info.duration / 2)), '-i', input, '-frames:v', '1', '-vf', 'scale=320:-2', '-q:v', '5', 'thumb.jpg'], 30000);
            if (code === 0) {
              const d = await inst.readFile('thumb.jpg'); await inst.deleteFile('thumb.jpg');
              let bin = ''; for (let i = 0; i < d.length; i += 8192) bin += String.fromCharCode.apply(null, d.subarray(i, i + 8192));
              info.thumb = 'data:image/jpeg;base64,' + btoa(bin);
            }
          } catch {}
        }
        return info;
      });
    } finally { busy = false; }
  }

  // opts: { mode:'audio'|'video', format, quality, info, name }
  async function convert(blob, opts, onProgress) {
    if (busy) throw new Error('Já existe uma conversão em andamento.');
    busy = true; cancelled = false;
    const { mode, info } = opts;
    let args, ext, quality, mime;
    if (mode === 'audio') {
      if (!AUDIO[opts.format]) throw new Error('Formato de áudio inválido.');
      const br = BITRATES.includes(+opts.quality) ? +opts.quality : 192;
      ext = opts.format; mime = { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav' }[ext];
      args = ['-map', '0:a:0', '-vn', ...AUDIO[ext], ...(ext === 'wav' ? [] : ['-b:a', br + 'k'])];
      quality = ext === 'wav' ? 'Sem perdas' : br + ' kbps';
    } else if (mode === 'video') {
      const h = +opts.quality;
      ext = 'mp4'; mime = 'video/mp4'; quality = h + 'p';
      const sameRes = info.height && h >= info.height - (info.height % 2);
      const copyOk = sameRes && info.vcodec === 'h264' && (!info.hasAudio || info.acodec === 'aac');
      args = copyOk
        ? ['-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy', '-movflags', '+faststart']
        : ['-map', '0:v:0', '-map', '0:a:0?', '-vf', 'scale=-2:' + h, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26',
           '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart'];
    } else { busy = false; throw new Error('Modo inválido.'); }

    let last = 0;
    const report = (p) => { p = Math.max(last, Math.min(99, Math.round(p))); if (p !== last) { last = p; onProgress && onProgress(p); } };
    logCb = (m) => { const t = toSec(m); if (t != null && info.duration) report(t / info.duration * 100); };
    progCb = (p) => { if (p >= 0 && p <= 1) report(p * 100); };
    try {
      return await withInput(blob, async (inst, input) => {
        const out = 'out.' + ext;
        let code;
        try { code = await inst.exec(['-hide_banner', '-nostdin', '-y', '-i', input, ...args, out]); }
        catch (e) { if (cancelled) throw Object.assign(new Error('Conversão cancelada.'), { cancelled: true }); throw e; }
        if (cancelled) throw Object.assign(new Error('Conversão cancelada.'), { cancelled: true });
        if (code !== 0) throw new Error('A conversão falhou. O arquivo pode estar corrompido ou usar um formato não suportado.');
        const data = await inst.readFile(out);
        try { await inst.deleteFile(out); } catch {}
        if (!data.length) throw new Error('O arquivo convertido ficou vazio.');
        onProgress && onProgress(100);
        return { blob: new Blob([data], { type: mime }), ext, quality, filename: sanitize(opts.name) + '.' + ext };
      });
    } catch (e) {
      if (cancelled) throw Object.assign(new Error('Conversão cancelada.'), { cancelled: true });
      // memória insuficiente costuma aparecer como erro de WebAssembly
      if (/memory|alloc|out of/i.test(String(e && e.message))) { try { reset(); } catch {} throw new Error('Memória insuficiente para este arquivo. Tente um arquivo menor ou uma qualidade mais baixa.'); }
      throw e;
    } finally { busy = false; logCb = null; progCb = null; }
  }

  function reset() { try { ff && ff.terminate(); } catch {} ff = null; loading = null; }
  function cancel() { if (!busy) return; cancelled = true; reset(); }

  window.SukyEngine = { probe, convert, cancel, videoHeights, BITRATES, AUDIO_FORMATS: Object.keys(AUDIO), warmup: () => getFF().catch(() => {}) };
})();
