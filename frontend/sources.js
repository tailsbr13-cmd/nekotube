'use strict';
/**
 * sources.js — SUKYTUBE
 * YouTube: download real no app Android via plugin (NewPipe Extractor).
 * Outras plataformas comerciais: so previa.
 * Fontes livres: archive.org, Commons, media.ccc.de.
 */

const DOWNLOAD_PLATFORMS = [
  'youtube.com', 'youtu.be', 'm.youtube.com', 'www.youtube.com',
  'tiktok.com', 'vm.tiktok.com',
  'instagram.com', 'www.instagram.com',
  'twitter.com', 'x.com', 'www.x.com',
];

const FREE_SOURCES = [
  'archive.org', 'www.archive.org',
  'commons.wikimedia.org', 'upload.wikimedia.org',
  'media.ccc.de',
];

function hostnameOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

function isDownloadPlatform(url) {
  const host = hostnameOf(url);
  return DOWNLOAD_PLATFORMS.some((d) => host === d || host.endsWith('.' + d) || host.includes(d.replace('www.', '')));
}

function isFreeSource(url) {
  const host = hostnameOf(url);
  return FREE_SOURCES.some((d) => host === d || host.endsWith('.' + d));
}

function isYoutube(url) {
  const u = String(url || '').toLowerCase();
  return u.includes('youtube.com') || u.includes('youtu.be');
}

function classify(url) {
  const u = String(url || '').toLowerCase();
  if (u.includes('youtu')) return 'youtube';
  if (u.includes('tiktok')) return 'tiktok';
  if (u.includes('instagram')) return 'instagram';
  if (u.includes('twitter') || u.includes('x.com')) return 'x';
  if (u.includes('archive.org')) return 'archive';
  if (u.includes('wikimedia') || u.includes('commons')) return 'commons';
  if (u.includes('media.ccc.de')) return 'ccc';
  return 'unknown';
}

function isNativeApp() {
  try {
    return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  } catch {
    return false;
  }
}

async function resolveViaNativePlugin(url) {
  const YtDlp =
    (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.YtDlp) || null;

  if (!YtDlp || typeof YtDlp.extract !== 'function') {
    throw new Error('Plugin nativo nao disponivel.');
  }

  if (typeof YtDlp.isAvailable === 'function') {
    const av = await YtDlp.isAvailable();
    if (!av || !av.available) {
      throw new Error('Motor de extracao indisponivel.');
    }
  }

  const result = await YtDlp.extract({ url });
  if (!result || !result.filePath) {
    throw new Error('Plugin nao retornou o arquivo.');
  }
  return {
    type: 'native-file',
    platform: classify(url),
    title: result.title || 'Midia baixada',
    filePath: result.filePath,
    engine: result.engine || 'NewPipeExtractor',
    canDownload: true,
  };
}

async function previewYoutube(url) {
  const endpoint = 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(url);
  const res = await fetch(endpoint);
  if (!res.ok) throw new Error('Nao foi possivel obter a previa do YouTube.');
  const data = await res.json();
  return {
    type: 'preview',
    platform: 'youtube',
    title: data.title || 'YouTube',
    author: data.author_name || '',
    thumbnail: data.thumbnail_url || '',
    canDownload: false,
    note: 'No navegador so ha previa. No app Android o download usa NewPipe Extractor.',
  };
}

async function previewGeneric(url, platform) {
  return {
    type: 'preview',
    platform,
    title: platform.toUpperCase() + ' — link reconhecido',
    canDownload: false,
    note: 'Download nativo no app cobre principalmente YouTube (NewPipe Extractor).',
    url,
  };
}

async function analyze(url) {
  url = String(url || '').trim();
  if (!url) throw new Error('Cole um link.');

  const platform = classify(url);

  if (isFreeSource(url)) {
    return {
      type: 'direct',
      platform,
      title: 'Fonte livre',
      url,
      canDownload: true,
    };
  }

  if (isDownloadPlatform(url)) {
    // No app: tenta plugin (YouTube funciona com NewPipe; outros podem falhar)
    if (isNativeApp()) {
      try {
        return await resolveViaNativePlugin(url);
      } catch (err) {
        const preview = isYoutube(url)
          ? await previewYoutube(url).catch(() => previewGeneric(url, platform))
          : await previewGeneric(url, platform);
        preview.error = err.message || String(err);
        preview.canDownload = false;
        return preview;
      }
    }

    if (isYoutube(url)) return previewYoutube(url);
    return previewGeneric(url, platform);
  }

  throw new Error('Dominio nao suportado.');
}

const API = {
  analyze,
  classify,
  isDownloadPlatform,
  isFreeSource,
  isNativeApp,
  isYoutube,
};

if (typeof window !== 'undefined') window.SukySources = API;
if (typeof module !== 'undefined' && module.exports) module.exports = API;
