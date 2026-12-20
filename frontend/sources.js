// frontend/sources.js

const ALLOWED = [
    'youtube.com', 'youtu.be', 
    'tiktok.com', 'vm.tiktok.com', 
    'instagram.com', 'www.instagram.com',
    'twitter.com', 'x.com'
];

function isAllowed(url) {
    try {
        const domain = new URL(url).hostname;
        return ALLOWED.some(d => domain.includes(d));
    } catch (e) {
        return false;
}

function classify(url) {
    if (url.includes('youtube') || url.includes('youtu.be')) return 'youtube';
    if (url.includes('tiktok')) return 'tiktok';
    if (url.includes('instagram')) return 'instagram';
    if (url.includes('twitter') || url.includes('x.com')) return 'twitter';
    return 'unknown';
}

async function resolveYoutube(url) {
    // Simulação de resolução para demonstração
    // Em produção, isso chamaria um backend ou yt-dlp via plugin
    return {
        title: "Vídeo do YouTube (Prévia)",
        duration: "03:45",
        thumbnail: "https://via.placeholder.com/320x180?text=YouTube+Thumb",
        format: "mp4",
        quality: "720p"
    };
}

async function resolveTikTok(url) {
    return {
        title: "TikTok Video (Sem Marca d'água)",
        duration: "00:30",
        thumbnail: "https://via.placeholder.com/320x180?text=TikTok+Thumb",
        format: "mp4",
        quality: "HD"
    };
}

const resolveFunctions = {
    youtube: resolveYoutube,
    tiktok: resolveTikTok,
    instagram: (url) => ({ title: "Instagram Post", format: "mp4" }),
    twitter: (url) => ({ title: "Tweet Video", format: "mp4" })
};

export async function analyze(url) {
    if (!isAllowed(url)) {
        throw new Error("Domínio não permitido.");
    }
    
    const type = classify(url);
    const resolver = resolveFunctions[type] || resolveYoutube;
    
    return await resolver(url);
}

export const AUDIO_FORMATS = ['mp3', 'wav', 'ogg'];
export const VIDEO_FORMATS = ['mp4', 'webm'];
