'use strict';

// Utilitário para decodificar URL segura do YouTube
function decodeUrl(url) {
  try {
    const decoded = decodeURIComponent(url);
    // Decodifica novamente se ainda estiver codificado (comum em YouTube)
    return decoded.includes('%') ? decodeUrl(decoded) : decoded;
  } catch (e) {
    return url;
  }
}

const SukySources = {
  // Padrões de regex para identificar plataformas
  patterns: [
    { name: 'youtube', regex: /^(https?:\/\/)?(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)[\w-]+/ },
    { name: 'tiktok', regex: /tiktok\.com\/@[\w.-]+\/video\/\d+/ },
    { name: 'instagram', regex: /instagram\.com\/(p|reel|tv)\/[\w-]+/ },
    { name: 'twitter', regex: /(twitter|x)\.com\/[\w]+\/status\/\d+/ },
    { name: 'facebook', regex: /facebook\.com\/.*\/videos\/\d+/ },
    { name: 'reddit', regex: /reddit\.com/r/[\w]+/ },
    { name: 'archive', regex: /archive\.org\/details\/[\w.-]+/ },
    { name: 'wikimedia', regex: /commons\.wikimedia\.org\/wiki\/[^:]+/ },
    { name: 'ccc', regex: /media\.ccc\.de\/[\w/-]+/ },
  ],

  async analyze(url, http) {
    let match = null;
    for (const p of this.patterns) {
      if (p.regex.test(url)) {
        match = p;
        break;
      }
    }

    if (!match) {
      throw new Error('Plataforma não reconhecida.');
    }

    // Se for uma das fontes "seguras" diretas, retorna o link direto
    if (match.name === 'archive' || match.name === 'wikimedia' || match.name === 'ccc') {
      // Lógica existente para essas fontes (mantida)
      try {
        if (match.name === 'archive') {
          // Tenta encontrar o item ID e o arquivo principal
          const idMatch = url.match(/archive\.org\/details\/([^?]+)/);
          if (idMatch) {
            const metaUrl = `https://archive.org/metadata/${idMatch[1]}`;
            const data = await http.json(metaUrl);
            const files = data.files || [];
            const mainFile = files.find(f => /\.(mp4|mkv|webm|mp3|wav|m4a)$/i.test(f.name));
            if (!mainFile) throw new Error('Nenhum arquivo de mídia encontrado neste item.');
            
            const directUrl = `https://archive.org/download/${idMatch[1]}/${mainFile.name}`;
            const info = await this.fetchMetadata(directUrl, match.name, mainFile.name);
            return {
              ...info,
              kind: 'remote',
              url: directUrl,
              availability: { label: 'Download Direto', downloadable: true, reason: 'Arquivo disponível para download.' },
              warnings: []
            };
          }
        } else if (match.name === 'wikimedia') {
           // Simplificado: assume que o usuário colou o link direto do arquivo ou tenta extrair
           // Para wikimedia, geralmente precisamos do link direto do ficheiro
           const wikiMatch = url.match(/wiki\/([^:]+):(.+)/);
           if(wikiMatch) {
               const title = wikiMatch[2];
               const fileUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=imageinfo&iiprop=url&format=json`;
               const data = await http.json(fileUrl);
               const pages = Object.values(data.query.pages)[0];
               if(!pages || !pages.imageinfo) throw new Error('Não foi possível encontrar o arquivo.');
               const directUrl = pages.imageinfo[0].url;
               const info = await this.fetchMetadata(directUrl, match.name, decodeURIComponent(title.split('/').pop()));
               return { ...info, kind: 'remote', url: directUrl, availability: { label: 'Download Direto', downloadable: true }, warnings: [] };
           }
        } else if (match.name === 'ccc') {
             // CCC geralmente tem links diretos nos metadados da página ou via API
             const cccId = url.match(/media\.ccc\.de\/(?:stream\/)?([\w-]+)/)?.[1];
             if(cccId) {
                 const apiData = await http.json(`https://api.media.ccc.de/public/events/${cccId}`);
                 if(apiData && apiData.tracks) {
                     const bestVideo = apiData.tracks.find(t => t.mime_type.startsWith('video/') && !t.tags?.includes('dash')) || apiData.tracks.find(t => t.mime_type.startsWith('video/'));
                     if(bestVideo) {
                         const info = await this.fetchMetadata(bestVideo.url, match.name, apiData.title || 'CCC Stream');
                         return { ...info, kind: 'remote', url: bestVideo.url, availability: { label: 'Download Direto', downloadable: true }, warnings: [] };
                     }
                 }
             }
        }
      } catch (e) {
        // Fallback para prévia se falhar
        return { kind: 'preview', title: 'Prévia', channel: match.name, duration: null, thumbnail: '', availability: { label: 'Prévia', downloadable: false, reason: 'Download direto indisponível.' }, warnings: [], audio: { formats: ['mp3'], bitrates: [192] }, video: { formats: ['mp4'], heights: [720] } };
      }
    }

    // --- NOVO: Suporte para Plataformas de Redes Sociais via API Pública (Piped) ---
    // Usamos a API do Piped porque ela é gratuita, open-source e não requer chave.
    // Ela retorna os links de download reais (MP4/WEBM) e áudio (OPUS/M4A).
    if (['youtube', 'tiktok', 'instagram', 'twitter', 'facebook', 'reddit'].includes(match.name)) {
      try {
        // Tenta buscar via Piped API
        // Nota: Piped suporta YouTube, Invidious, etc. Para TikTok/Insta, às vezes precisamos de fallback.
        let pipedData = null;
        
        if (match.name === 'youtube') {
            const vidId = url.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]+)/)?.[1];
            if (vidId) {
                const resp = await fetch(`https://pipedapi.kavin.rocks/videos/${vidId}`);
                if (resp.ok) pipedData = await resp.json();
            }
        } else {
            // Para outras redes, podemos tentar uma API genérica ou específica
            // Por enquanto, focamos no YouTube que é o mais crítico. 
            // Para as outras, vamos tentar extrair o link direto se possível ou avisar.
            // Aqui vamos retornar uma estrutura de "Prévia Melhorada" que tenta inferir.
            return this.getSocialPreview(match, url, http);
        }

        if (pipedData) {
            // Formatos disponíveis
            const videos = pipedData.streamingData?.adaptiveFormats?.filter(f => f.mimeType?.includes('video')) || [];
            const audios = pipedData.streamingData?.adaptiveFormats?.filter(f => f.mimeType?.includes('audio')) || [];
            
            // Melhores opções
            const bestVideo = videos.reduce((prev, curr) => prev.width > curr.width ? prev : curr, videos[0] || {});
            const bestAudio = audios.reduce((prev, curr) => prev.bitrate > curr.bitrate ? prev : curr, audios[0] || {});

            // Constrói URLs de download
            const videoUrl = bestVideo?.url ? decodeUrl(bestVideo.url) : null;
            const audioUrl = bestAudio?.url ? decodeUrl(bestAudio.url) : null;
            
            // Se tivermos vídeo e áudio separados, precisamos mesclar no celular (complexo)
            // Ou usar o formato combinado se disponível
            const combined = videos.find(v => v.itag === 22 || v.itag === 18) || bestVideo;
            const downloadUrl = combined?.url ? decodeUrl(combined.url) : videoUrl;

            const info = {
                title: pipedData.title || 'Vídeo',
                channel: pipedData.author || '',
                duration: pipedData.duration || 0,
                thumbnail: pipedData.thumbnailUrl || '',
                kind: 'remote',
                url: downloadUrl || videoUrl, // Fallback
                availability: { 
                    label: 'Download Disponível', 
                    downloadable: !!downloadUrl, 
                    reason: downloadUrl ? 'Formato otimizado para download.' : 'Áudio/Vídeo separados podem exigir conversão extra.'
                },
                warnings: pipedData.isLiveNow ? ['Transmissão ao vivo detectada.'] : []
            };

            // Se não tiver URL direta combinada, informamos que é necessário processamento
            if (!combined && videoUrl && audioUrl) {
                info.availability.reason += ' Áudio e vídeo separados.';
                // No app atual, o usuário pode ter que baixar o vídeo e depois converter (que não tem áudio)
                // Ou podemos tentar baixar o MP3 separado se for apenas áudio.
            }

            return info;
        }
      } catch (e) {
        console.warn('Falha ao buscar dados Piped:', e);
      }
    }

    // Fallback para prévia social
    return this.getSocialPreview(match, url, http);
  },

  async getSocialPreview(match, url, http) {
    // Tenta pegar oEmbed para título/thumbnail
    let oembed = null;
    try {
        if (match.name === 'youtube') {
            const vidId = url.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]+)/)?.[1];
            if (vidId) {
                const resp = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${vidId}&format=json`);
                if (resp.ok) oembed = await resp.json();
            }
        } else if (match.name === 'instagram') {
             // Instagram oEmbed é limitado
        } else if (match.name === 'twitter') {
             // Twitter oEmbed
        }
    } catch(e) {}

    return {
      kind: 'preview',
      title: oembed?.title || match.name.charAt(0).toUpperCase() + match.name.slice(1) + ' Link',
      channel: oembed?.author_name || '',
      duration: null,
      thumbnail: oembed?.thumbnail_url || '',
      availability: { 
          label: 'Prévia', 
          downloadable: false, 
          reason: 'Download direto requer integração avançada (yt-dlp).' 
      },
      warnings: [`Suporte a download completo para ${match.name} em desenvolvimento.`],
      // Mantém as opções de conversão caso o usuário queira tentar "converter" o link (mesmo que seja só prévia)
      audio: { formats: ['mp3'], bitrates: [192] },
      video: { formats: ['mp4'], heights: [720] }
    };
  },

  async fetchMetadata(url, source, defaultName) {
    // Tenta obter tamanho e duração sem baixar tudo todo
    // Para simplificar no mobile, vamos assumir que o download será feito diretamente
    return {
      title: defaultName || 'Mídia',
      channel: source,
      duration: null,
      thumbnail: '',
      size: null // Será estimado pelo header Content-Length se disponível
    };
  }
};

window.SukySources = SukySources;
