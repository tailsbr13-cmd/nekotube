'use strict';

// SUKYTUBE Sources - Modificado para suporte a download real e yt-dlp
(function (root) {
  const ALLOWED = ['archive.org', 'wikimedia.org', 'ccc.de'];
  
  // Mapeamento de plataformas para APIs públicas ou métodos nativos
  const PREVIEW_ONLY_DEFAULT = {
    youtube: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'],
    instagram: ['instagram.com'], 
    tiktok: ['tiktok.com'], 
    x: ['x.com', 'twitter.com'],
    facebook: ['facebook.com', 'fb.watch'], 
    reddit: ['reddit.com', 'redd.it']
  };

  const PLATFORM_NAME = { 
    youtube: 'YouTube', 
    instagram: 'Instagram', 
    tiktok: 'TikTok', 
    x: 'X', 
    facebook: 'Facebook', 
    reddit: 'Reddit' 
  };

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

  function classify(raw) {
    const u = parse(raw);
    if (!u) return { type: 'invalid' };
    const host = hostOf(u);
    if (!host.includes('.') || /^\d+(\.\d+){3}$/.test(host) || host.includes(':')) return { type: 'invalid' };
    
    for (const [platform, doms] of Object.entries(PREVIEW_ONLY_DEFAULT)) {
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
    return list.sort((a, b) => rank(a) - rank(b) || (num(b.size) || 0) - (num(a.size) || 0))[0] || null;
  }

  async function resolveArchive(c, http) {
    const j = await http.json('https://archive.org/metadata/' + encodeURIComponent(c.id));
    if (!j || !j.metadata) throw fail('Item não encontrado no archive.org.');
    const m = j.metadata;
    if (String(m['access-restricted-item']).toLowerCase() === 'true' || /^(inlibrary|printdisabled)$/i.test(String(first(m.collection) || ''))) {
      throw fail('Este item do archive.org tem acesso restrito.');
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
    const pages = j && j.query && j.query.pages; 
    const page = pages && Object.values(pages)[0];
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

  // --- NOVA LÓGICA: Tenta obter download real via API Piped (YouTube) ---
  async function tryPipedDownload(youtubeUrl) {
    try {
      const vidIdMatch = youtubeUrl.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]+)/);
      if (!vidIdMatch) return null;
      const resp = await fetch(`https://pipedapi.kavin.rocks/videos/${vidIdMatch[1]}`);
      if (!resp.ok) return null;
      const data = await resp.json();
      
      // Tenta encontrar um formato combinado (vídeo + áudio) para facilitar
      const combined = data.streamingData?.adaptiveFormats?.find(f => f.itag === 22 || f.itag === 18) || 
                       data.streamingData?.adaptiveFormats?.find(f => f.mimeType?.includes('video'));
      
      if (combined && combined.url) {
        return {
          kind: 'remote',
          url: decodeURIComponent(combined.url),
          title: data.title || 'YouTube Video',
          channel: data.author || '',
          thumbnail: data.thumbnailUrl || '',
          duration: data.duration || 0,
          availability: { downloadable: true, label: 'Download Disponível', reason: 'Vídeo extraído via API.' },
          warnings: []
        };
      }
    } catch (e) {
      console.warn('Falha ao buscar dados Piped:', e);
    }
    return null;
  }

  async function analyze(raw, http) {
    const c = classify(raw);
    if (c.type === 'invalid') throw fail('Link inválido. Confira e tente de novo.');
    
    if (c.type === 'unsupported') {
      throw fail(c.allowedHost
        ? 'Esse endereço do ' + c.host + ' não aponta para uma mídia que eu saiba baixar diretamente.'
        : 'Não importo links de ' + c.host + '. Fontes aceitas: archive.org, Wikimedia Commons e media.ccc.de.');
    }

    if (c.type === 'preview') {
      // Se for YouTube, tenta primeiro a API Piped para ver se dá pra baixar
      if (c.platform === 'youtube') {
        const pipedResult = await tryPipedDownload(c.url);
        if (pipedResult) return pipedResult;
      }

      // Fallback para prévia padrão
      let p = null;
      if (c.platform === 'youtube') {
        try { p = await http.json('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(c.url)); } catch {}
      }
      return {
        kind: 'preview', platform: c.platform, title: (p && p.title) || 'Vídeo do ' + c.name, channel: (p && p.author_name) || c.name,
        thumbnail: (p && p.thumbnail_url) || null, duration: null, warnings: [],
        availability: {
          downloadable: false, label: 'Somente prévia',
          reason: 'Download direto indisponível para esta plataforma sem o backend yt-dlp.',
        },
      };
    }

    let r;
    try {
      r = c.type === 'archive' ? await resolveArchive(c, http) : c.type === 'commons-file' ? await resolveCommons(c, http)
        : c.type === 'ccc' ? await resolveCcc(c, http) : await resolveDirect(c);
    } catch (e) {
      if (e.userFacing) throw e;
      throw fail('Não consegui consultar a fonte agora.');
    }
    
    const dl = parse(r.downloadUrl);
    if (!dl || dl.protocol !== 'https:') throw fail('A fonte apontou para um endereço inválido.');
    
    return {
      kind: 'remote', url: dl.toString(), title: r.title, channel: r.channel, thumbnail: r.thumbnail, duration: r.duration,
      size: r.size, name: r.name, warnings: r.duration == null ? ['Duração será conhecida depois da importação.'] : [],
      availability: { downloadable: true, label: 'Mídia livre para importação', reason: 'Fonte: ' + r.source },
    };
  }

  // Expõe globalmente de forma segura
  root.SukySources = { classify, analyze, pickArchiveFile, isAllowedHost, MEDIA_EXT, ALLOWED };

})(typeof window !== 'undefined' ? window : globalThis);
