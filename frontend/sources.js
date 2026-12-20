// frontend/sources.mjs

/**
 * REGRAS DE SUBSTITUIÇÃO (NORMALIZAÇÃO)
 * Garante que URLs variadas sejam padronizadas antes da validação.
 */
export const URL_REPLACEMENTS = [
  // Converte links curtos do YouTube para o formato padrão
  { 
    match: /^https?:\/\/(?:www\.)?youtu\.be\/(.+)$/i, 
    replace: 'https://www.youtube.com/watch?v=$1' 
  },
  // Converte links de compartilhamento do TikTok
  {
    match: /^https?:\/\/t\.tiktok\.com\/([a-zA-Z0-9_-]+)$/i,
    replace: 'https://www.tiktok.com/@user/video/$1' 
  },
  // Remove parâmetros de rastreamento desnecessários
  {
    match: /(&t=\d+s|&list=[^&]+|index=\d+|utm_source=.*?&)/g,
    replace: ''
  }
];

/**
 * Regra de Escopo Principal
 * Define quais domínios são permitidos e qual plugin os trata.
 */
export const SCOPE_RULES = [
  {
    domain: 'youtube.com',
    plugin: 'yt-dlp',
    type: 'video',
    allowedFormats: ['mp4', 'webm'],
    maxQuality: 'best'
  },
  {
    domain: 'tiktok.com',
    plugin: 'yt-dlp',
    type: 'video',
    allowedFormats: ['mp4'],
    maxQuality: 'best'
  },
  {
    domain: 'instagram.com',
    plugin: 'yt-dlp',
    type: 'mixed',
    allowedFormats: ['mp4', 'jpg', 'png']
  },
  // Adicione novas fontes aqui
];

/**
 * Aplica as regras de substituição na URL.
 */
export function normalizeUrl(url) {
  if (!url || typeof url !== 'string') return '';
  
  let normalized = url.trim();
  
  for (const rule of URL_REPLACEMENTS) {
    if (rule.match.test(normalized)) {
      normalized = normalized.replace(rule.match, rule.replace);
    }
  }
  
  return normalized;
}

/**
 * Função auxiliar para validar se uma URL está dentro do escopo permitido.
 */
export function isAllowed(url) {
  try {
    const cleanUrl = normalizeUrl(url);
    const urlObj = new URL(cleanUrl);
    const match = SCOPE_RULES.find(rule => urlObj.hostname.includes(rule.domain));
    return match ? match : null;
  } catch (e) {
    return null;
  }
}

/**
 * Retorna a configuração completa para um download, baseada na URL.
 */
export async function getSourceConfig(rawUrl) {
  const url = normalizeUrl(rawUrl);
  const scope = isAllowed(url);
  
  if (!scope) throw new Error(`URL fora do escopo permitido: ${rawUrl}`);

  let plugin;
  try {
    switch (scope.plugin) {
      case 'yt-dlp':
        // Importa o plugin nativo que você criou
        const ytDlpModule = await import('../native/yt-dlp/index.js');
        plugin = ytDlpModule.downloadMedia;
        break;
      default:
        throw new Error(`Plugin não encontrado: ${scope.plugin}`);
    }
  } catch (error) {
    console.error(`Erro ao carregar plugin para ${scope.domain}:`, error);
    throw error;
  }

  return {
    originalUrl: rawUrl,
    normalizedUrl: url,
    ...scope,
    downloadFn: plugin,
    args: scope.type === 'video' ? ['-f', 'best'] : [] 
  };
}

// Exporta a lista de plataformas suportadas para uso no frontend/UI
export const SUPPORTED_SOURCES = SCOPE_RULES.map(r => ({
  id: r.domain,
  name: r.domain.replace('www.', '').replace('.', ' '),
  type: r.type
}));

// Exporta também as funções antigas de análise (compatibilidade) caso precise
export const ALLOWED = ['archive.org', 'wikimedia.org', 'ccc.de'];
export const PREVIEW_ONLY = {
  youtube: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'],
  instagram: ['instagram.com'], tiktok: ['tiktok.com'], x: ['x.com', 'twitter.com'],
  facebook: ['facebook.com', 'fb.watch'], reddit: ['reddit.com', 'redd.it'],
};
export const MEDIA_EXT = /\.(mp4|m4v|webm|mkv|mov|ogv|ogg|oga|opus|mp3|m4a|aac|wav|flac)$/i;

export function hostOf(u) {
  return u.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
}

export function under(h, d) {
  return h === d || h.endsWith('.' + d);
}

export function isAllowedHost(h) {
  return ALLOWED.some((d) => under(h, d));
}

export function classify(raw) {
  let t = String(raw || '').trim();
  if (!t) return { type: 'invalid' };
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) t = 'https://' + t;
  
  try { 
    const u = new URL(t); 
    return /^https?:$/.test(u.protocol) ? { url: u, host: hostOf(u) } : { type: 'invalid' }; 
  } catch { 
    return { type: 'invalid' }; 
  }
}

// ... (resto das funções de resolução como resolveArchive, etc., podem ser mantidas se necessário) ...
