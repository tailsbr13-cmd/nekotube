export const platformConfigs = {
  youtube: {
    format: 'bv*+ba/b', // Vídeo + Áudio combinados
    postprocessors: [{ key: 'ffmpeg', format: 'mp4' }]
  },
  tiktok: {
    format: 'wv', // Melhor qualidade disponível
    addMetadata: true
  },
  instagram: {
    // Requer cookie para contas privadas ou alta qualidade
    extraArgs: ['--cookies-from-browser', 'chrome'] 
  }
};
