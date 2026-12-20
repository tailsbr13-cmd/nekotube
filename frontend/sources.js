// mobile/sources.js

/**
 * REGRAS DE SUBSTITUIÇÃO (NORMALIZAÇÃO)
 * Garante que URLs variadas (como youtu.be ou links curtos) sejam padronizadas
 * antes de serem validadas contra o escopo.
 */
export const URL_REPLACEMENTS = [
  // Converte links curtos do YouTube para o formato padrão
  { 
    match: /^https?:\/\/(?:www\.)?youtu\.be\/(.+)$/i, 
    replace: 'https://www.youtube.com/watch?v=$1' 
  },
  // Converte links de compartilhamento do TikTok (t.tiktok.com)
  {
    match: /^https?:\/\/t\.tiktok\.com\/([a-zA-Z0-9_-]+)$/i,
    replace: 'https://www.tiktok.com/@user/video/$1' // Ajuste conforme necessário ou deixe o yt-dlp resolver
  },
  // Remove parâmetros de rastreamento desnecessários para limpar a URL
  {
    match: /(&t=\d+s|&list=[^&]+|index=\d+|utm_source=.*?&)/g,
    replace: ''
  }
];

/**
 * Regra de Escopo Principal
 * Define quais domínios são permitidos e qual plugin os trata.
 * Qualquer novidade futura entra aqui.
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
    type: 'mixed', // Pode ser foto ou vídeo
    allowedFormats: ['mp4', 'jpg', 'png']
  },
  // Adicione novas fontes livres/autorizadas aqui conforme evoluir o projeto
  // Exemplo futuro:
  // {
  //   domain: 'soundcloud.com',
  //   plugin: 'yt-dlp',
  //   type: 'audio',
  //   allowedFormats: ['mp3', 'm4a']
  // }
];

/**
 * Aplica as regras de substitição na URL.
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
    // 1. Normaliza a URL primeiro
    const cleanUrl = normalizeUrl(url);
    const urlObj = new URL(cleanUrl);
    
    // 2. Verifica se o domínio bate com alguma regra de escopo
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
  // Normaliza a URL antes de qualquer processamento
  const url = normalizeUrl(rawUrl);
  
  const scope = isAllowed(url);
  if (!scope) throw new Error(`URL fora do escopo permitido: ${rawUrl}`);

  // Carrega o plugin dinamicamente
  let plugin;
  try {
    switch (scope.plugin) {
      case 'yt-dlp':
        const ytDlpModule = await import('./native/yt-dlp/index.js');
        plugin = ytDlpModule.downloadMedia;
        break;
      // Futuros plugins entram aqui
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
    // Adapte argumentos específicos por plataforma se necessário
    args: scope.type === 'video' ? ['-f', 'best'] : [] 
  };
}

// Exporta a lista de plataformas suportadas para uso no frontend/UI
export const SUPPORTED_SOURCES = SCOPE_RULES.map(r => ({
  id: r.domain,
  name: r.domain.replace('www.', '').replace('.', ' '),
  type: r.type
}));
