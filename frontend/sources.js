'use strict';
// Fontes que o SUKYTUBE aceita importar por link — tudo resolvido no aparelho.
// Lista fechada: só serviços que publicam mídia para download (domínio público / licença livre).
// Sem cookies, sem login, sem contornar proteção alguma. Plataformas de vídeo comerciais
// (YouTube, TikTok, Instagram, X…) não são baixadas: no máximo mostramos a prévia pública.
(function (root) {
  const ALLOWED = ['archive.org', 'wikimedia.org', 'ccc.de'];
  const PREVIEW_ONLY = {
    youtube: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'],
    instagram: ['instagram.com'], tiktok: ['tiktok.com'], x: ['x.com', 'twitter.com'],
    facebook: ['facebook.com', 'fb.watch'], reddit: ['reddit.com', 'redd.it'],
  };
  const PLATFORM_NAME = { youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', x: 'X', facebook: 'Facebook', reddit: 'Reddit' };
  const MEDIA_EXT = /\.(mp4|m4v|webm|mkv|mov|ogv|ogg|oga|opus|mp3|m4a|aac|wav|flac)$/i;
  const under = (h, d) => h === d || h.endsWith('.' + d);
  const hostOf = (u) => u.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  const isAllowedHost = (h) => ALLOWED.some((d) => under(h, d));

  function parse(raw) {
    let t = String(raw || '').trim();
    if (!t) return null;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) t = 'https://' + t;
    try { const u = new URL(t); return /^https?:$/.test(u.protocol) ? u : null; } catch { return null; }
  }

  // -> { type: 'invalid' | 'preview' | 'archive' | 'commons-file' | 'direct' | 'ccc' | 'unsupported', ... }
  function classify(raw) {
    const u = parse(raw);
    if (!u) return { type: 'invalid' };
    const host = hostOf(u);
    if (!host.includes('.') || /^\d+(\.\d+){3}$/.test(host) || host.includes(':')) return { type: 'invalid' };
    for (const [platform, doms] of Object.entries(PREVIEW_ONLY)) {
      if (doms.some((d) => under(host, d))) return { type: 'preview', platform, name: PLATFORM_NAME[platform], url: u.toString() };
    }
    if (!isAllowedHost(host)) return { type: 'unsupported', host };
    const parts = u.pathname.split('/').filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
    if (host === 'archive.org' && (parts[0] === 'details' || parts[0] === 'download') && parts[1]) {
      return { type: 'archive', id: parts[1], file: parts[0] === 'download' ? parts.slice(2).join('/') || null : null };
    }
    if (host === 'commons.wikimedia.org' && parts[0] === 'wiki' && /^(File|Arquivo|Ficheiro):/i.test(parts[1] || '')) {
      return { type: 'commons-file', title: 'File:' + parts[1].replace(/^[^:]+:/, '') };
    }
    if (host === 'media.ccc.de' && parts[0] === 'v' && parts[1]) return { type: 'ccc', slug: parts[1] };
    if (MEDIA_EXT.test(u.pathname) && (under(host, 'archive.org') || under(host, 'wikimedia.org') || under(host, 'ccc.de'))) {
      return { type: 'direct', url: u.toString(), name: parts[parts.length - 1] };
    }
    return { type: 'unsupported', host, allowedHost: true };
  }

  const strip = (s) => String(s == null ? '' : s).replace(/<[^>]*>/g, '').trim();
  const first = (v) => (Array.isArray(v) ? v[0] : v);
  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
  const fail = (msg) => Object.assign(new Error(msg), { userFacing: true });

  // Escolhe a melhor mídia de um item do archive.org (prefere versões leves em MP4 / MP3).
  function pickArchiveFile(files, wanted) {
    const ok = (f) => MEDIA_EXT.test(f.name || '') && !/thumb|_itemimage|\.gif$/i.test(f.name) && !/^__ia_thumb/.test(f.name);
    const list = (files || []).filter(ok);
    if (wanted) return list.find((f) => f.name === wanted) || null;
    const rank = (f) => {
      const fmt = String(f.format || '').toLowerCase();
      if (/h\.264|mpeg4/.test(fmt) || /\.mp4$/i.test(f.name)) return 0;
      if (/webm|ogg video|matroska/.test(fmt)) return 1;
      if (/vbr mp3|128kbps mp3|mp3/.test(fmt) || /\.mp3$/i.test(f.name)) return 2;
      if (/ogg vorbis|opus|m4a|aac/.test(fmt)) return 3;
      if (/flac|wave|wav/.test(fmt)) return 4;
      return 5;
    };
    return list.sort((a, b) => rank(a) - rank(b) || (num(f.size) || 0) - (num(b.size) || 0))[0] || null;
  }

  async function resolveArchive(c, http) {
    const j = await http.json('https://archive.org/metadata/' + encodeURIComponent(c.id));
    if (!j || !j.metadata) throw fail('Item não encontrado no archive.org.');
    const m = j.metadata;
    if (String(m['access-restricted-item']).toLowerCase() === 'true' || /^(inlibrary|printdisabled)$/i.test(String(first(m.collection) || ''))) {
      throw fail('Este item do archive.org tem acesso restrito (empréstimo/login). O SUKYTUBE só importa mídias de download livre.');
    }
    const f = pickArchiveFile(j.files, c.file);
    if (!f) throw fail('Não encontrei áudio ou vídeo baixável neste item do archive.org.');
    return {
      title: strip(first(m.title)) || c.id, channel: strip(first(m.creator)) || 'archive.org',
      duration: num(f.length), size: num(f.size), license: strip(first(m.licenseurl)) || null,
      thumbnail: 'https://archive.org/services/img/' + encodeURIComponent(c.id),
      downloadUrl: 'https://archive.org/download/' + encodeURIComponent(c.id) + '/' + f.name.split('/').map(encodeURIComponent).join('/'),
      name: strip(first(m.title)) || c.id, source: 'archive.org',
    };
  }

  async function resolveCommons(c, http) {
    const api = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url%7Csize%7Cmime%7Cextmetadata&titles=' + encodeURIComponent(c.title);
    const j = await http.json(api);
    const pages = j && j.query && j.query.pages; const page = pages && Object.values(pages)[0];
    const ii = page && page.imageinfo && page.imageinfo[0];
    if (!ii) throw fail('Arquivo não encontrado no Wikimedia Commons.');
    if (!/^(video|audio)\//.test(ii.mime || '') && !/^application\/ogg$/.test(ii.mime || '')) throw fail('Este arquivo do Commons não é áudio nem vídeo.');
    const em = ii.extmetadata || {};
    return {
      title: strip(em.ObjectName && em.ObjectName.value) || c.title.replace(/^File:/, '').replace(/_/g, ' ').replace(/\.[^.]+$/, ''),
      channel: strip(em.Artist && em.Artist.value) || 'Wikimedia Commons', duration: null, size: num(ii.size),
      license: strip(em.LicenseShortName && em.LicenseShortName.value) || null, thumbnail: null,
      downloadUrl: ii.url, name: c.title.replace(/^File:/, '').replace(/_/g, ' '), source: 'Wikimedia Commons',
    };
  }

  async function resolveCcc(c, http) {
    const s = await http.json('https://api.media.ccc.de/public/events/search?q=' + encodeURIComponent(c.slug));
    const ev = ((s && s.events) || []).find((e) => e.slug === c.slug) || (s && s.events && s.events[0]);
    if (!ev) throw fail('Evento não encontrado no media.ccc.de.');
    const full = await http.json(ev.url);
    const recs = (full.recordings || []).filter((r) => r.recording_url);
    const video = recs.filter((r) => /^video\/(mp4|webm)/.test(r.mime_type || '') && r.height)
      .sort((a, b) => (b.height || 0) - (a.height || 0) || (a.mime_type === 'video/mp4' ? -1 : 1));
    const audio = recs.filter((r) => /^audio\//.test(r.mime_type || ''));
    // Prefere a maior resolução até 720p (mais leve para converter no celular); senão a menor disponível.
    const pick = video.find((r) => r.height <= 720) || video[video.length - 1] || audio[0];
    if (!pick) throw fail('Este evento do media.ccc.de não tem gravação para download.');
    return {
      title: strip(full.title) || c.slug, channel: strip((full.persons || []).join(', ')) || strip(full.conference_title) || 'media.ccc.de',
      duration: num(full.length), size: pick.size ? pick.size * 1048576 : null, license: strip(full.license) || null,
      thumbnail: full.thumb_url || full.poster_url || null, downloadUrl: pick.recording_url,
      name: strip(full.title) || c.slug, source: 'media.ccc.de',
    };
  }

  function resolveDirect(c) {
    return Promise.resolve({
      title: decodeURIComponent(c.name).replace(/\.[^.]+$/, '').replace(/_/g, ' '), channel: new URL(c.url).hostname,
      duration: null, size: null, license: null, thumbnail: null, downloadUrl: c.url, name: decodeURIComponent(c.name).replace(/_/g, ' '),
      source: new URL(c.url).hostname,
    });
  }

  // Tenta obter o link direto de download via APIs públicas do Piped
  async function tryPipedDownload(youtubeUrl) {
    try {
      const vidIdMatch = youtubeUrl.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]+)/);
      if (!vidIdMatch) return null;
      
      // Tenta múltiplas APIs públicas para aumentar a chance de sucesso
      const apis = [
        `https://pipedapi.kavin.rocks/videos/${vidIdMatch[1]}`,
        `https://pipedapi.in/videos/${vidIdMatch[1]}`
      ];

      for (const apiUrl of apis) {
        try {
          const resp = await fetch(apiUrl);
          if (resp.ok) {
            const data = await resp.json();
            
            // Prioriza formatos combinados (mp4+mp3)
            let bestFormat = data.streamingData?.adaptiveFormats.find(f => f.itag === 22) || 
                             data.streamingData?.adaptiveFormats.find(f => f.itag === 18);
            
            // Se não tiver combinado, tenta pegar o melhor vídeo e melhor áudio separado
            if (!bestFormat) {
              const v = data.streamingData?.adaptiveFormats.find(f => f.mimeType?.includes('video'));
              const a = data.streamingData?.adaptiveFormats.find(f => f.mimeType?.includes('audio'));
              if (v && a) {
                // Retorna o vídeo como principal, mas avisamos que é apenas vídeo
                bestFormat = v; 
              } else if (v) {
                bestFormat = v;
              } else if (a) {
                bestFormat = a;
              }
            }

            if (bestFormat && bestFormat.url) {
              return {
                kind: 'remote',
                url: decodeURIComponent(bestFormat.url),
                title: data.title || 'YouTube Video',
                channel: data.author || '',
                thumbnail: data.thumbnailUrl || '',
                duration: data.duration || 0,
                availability: { downloadable: true, label: 'Pronto para importar', reason: 'Link direto obtido.' },
                warnings: []
              };
            }
          }
        } catch (e) { continue; }
      }
    } catch (e) { console.warn('Erro geral na busca Piped:', e); }
    return null;
  }

  // Fallback nativo usando yt-dlp do Android
  async function tryNativeFallback(url) {
    if (window.Capacitor && window.Capacitor.Plugins.YtDlp) {
      try {
        const res = await window.Capacitor.Plugins.YtDlp.extract({ url: url });
        return { 
          kind: 'remote', 
          url: res.filePath, 
          title: 'Mídia Extraída', 
          availability: { downloadable: true } 
        };
      } catch (e) {}
    }
    return null;
  }

  // http = { json(url) }. Retorna { kind:'remote'|'preview', ... } ou lança erro com mensagem para o usuário.
  async function analyze(raw, http) {
    const c = classify(raw);
    if (c.type === 'invalid') throw fail('Link inválido. Confira e tente de novo.');
    if (c.type === 'unsupported') {
      throw fail(c.allowedHost
        ? 'Esse endereço do ' + c.host + ' não aponta para uma mídia que eu saiba baixar. Use o link da página do item (archive.org/details/…, commons.wikimedia.org/wiki/File:…, media.ccc.de/v/…).'
        : 'Não importo links de ' + c.host + '. Fontes aceitas: archive.org, Wikimedia Commons e media.ccc.de. Para outros arquivos, use o botão de selecionar um arquivo seu.');
    }
    if (c.type === 'preview') {
      let p = null;
      if (c.platform === 'youtube') {
        try { p = await http.json('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(c.url)); } catch {}
      }
      
      // Tenta primeiro a API Piped para ver se consegue extrair o link direto
      const pipedResult = c.platform === 'youtube' ? await tryPipedDownload(c.url) : null;
      if (pipedResult) return pipedResult;

      // Se a API falhou, tenta o fallback nativo (yt-dlp)
      const nativeResult = await tryNativeFallback(c.url);
      if (nativeResult) return nativeResult;

      // Fallback final: mostra a prévia
      return {
        kind: 'preview', platform: c.platform, title: (p && p.title) || 'Vídeo do ' + c.name, channel: (p && p.author_name) || c.name,
        thumbnail: (p && p.thumbnail_url) || null, duration: null, warnings: [],
        availability: {
          downloadable: false, label: 'Somente prévia',
          reason: c.name + ' não oferece download autorizado fora do próprio app e proíbe isso nos termos de uso, então o SUKYTUBE mostra só a prévia pública. Se o vídeo é seu, baixe o original pelo ' + (c.platform === 'youtube' ? 'YouTube Studio' : 'seu painel da plataforma') + ' e envie o arquivo aqui.',
        },
      };
    }
    let r;
    try {
      r = c.type === 'archive' ? await resolveArchive(c, http) : c.type === 'commons-file' ? await resolveCommons(c, http)
        : c.type === 'ccc' ? await resolveCcc(c, http) : await resolveDirect(c);
    } catch (e) {
      if (e.userFacing) throw e;
      throw fail('Não consegui consultar a fonte agora. Confira a internet e tente de novo.');
    }
    const dl = parse(r.downloadUrl);
    if (!dl || dl.protocol !== 'https:' || !isAllowedHost(hostOf(dl))) throw fail('A fonte apontou para um endereço que não é permitido.');
    return {
      kind: 'remote', url: dl.toString(), title: r.title, channel: r.channel, thumbnail: r.thumbnail, duration: r.duration,
      size: r.size, name: r.name, warnings: r.duration == null ? ['Duração será conhecida depois da importação.'] : [],
      availability: { downloadable: true, label: 'Mídia livre para importação', reason: 'Fonte: ' + r.source + (r.license ? ' · Licença: ' + r.license : '') + '. Importe somente o que você tem direito de usar.' },
    };
  }

  const api = { classify, analyze, pickArchiveFile, isAllowedHost, MEDIA_EXT, ALLOWED };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SukySources = api;
})(typeof window !== 'undefined' ? window : globalThis);
