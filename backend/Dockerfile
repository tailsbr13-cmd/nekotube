# backend/Dockerfile
FROM node:20-bookworm-slim

# Instala dependências do sistema necessárias para o yt-dlp e processamento de vídeo
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg python3-pip make g++ curl unzip \
    && pip3 install --break-system-packages yt-dlp \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copia apenas o package.json primeiro para aproveitar o cache do Docker
COPY package*.json ./
RUN npm install --omit=dev

# Copia o restante do código
COPY . .

# Garante que o usuário node tenha permissão de escrita em pastas temporárias se necessário
RUN chown -R node:node /app

EXPOSE 3000

ENV NODE_ENV=production PORT=3000

# Comando final para iniciar o servidor
CMD ["node", "server.js"]
