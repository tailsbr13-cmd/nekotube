import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const S = createRequire(import.meta.url)('../sources.js');
const http = (map) => ({ json: async (u) => { for (const [k, v] of Object.entries(map)) if (u.startsWith(k)) return typeof v === 'function' ? v(u) : v; throw new Error('sem resposta para ' + u); } });

test('classifica links aceitos', () => {
  assert.equal(S.classify('https://archive.org/details/abc').type, 'archive');
  assert.equal(S.classify('archive.org/download/abc/file%20one.mp4').file, 'file one.mp4');
  assert.equal(S.classify('https://commons.wikimedia.org/wiki/File:Foo_bar.webm').title, 'File:Foo_bar.webm');
  assert.equal(S.classify('https://media.ccc.de/v/36c3-1234-talk').slug, '36c3-1234-talk');
  assert.equal(S.classify('https://upload.wikimedia.org/wikipedia/commons/a/ab/Foo.ogv').type, 'direct');
});

test('plataformas comerciais viram só prévia, nunca download', () => {
  for (const u of ['https://youtu.be/abc', 'https://www.youtube.com/watch?v=x', 'https://www.tiktok.com/@a/video/1', 'https://instagram.com/reel/x', 'https://x.com/a/status/1', 'https://twitter.com/a/status/1'])
    assert.equal(S.classify(u).type, 'preview', u);
});

test('rejeita endereços fora da lista, IPs, hosts locais e domínios parecidos', () => {
  for (const u of ['http://localhost/a.mp4', 'https://192.168.0.1/a.mp4', 'https://127.0.0.1:3000/x', 'https://evil.com/a.mp4', 'https://archive.org.evil.com/details/x', 'https://notarchive.org/details/x', 'ftp://archive.org/x', 'javascript:alert(1)', '', 'abc'])
    assert.ok(['invalid', 'unsupported'].includes(S.classify(u).type), u);
});

test('archive.org: escolhe MP4 leve e bloqueia item restrito', async () => {
  const meta = { metadata: { title: 'Filme <b>Livre</b>', creator: 'Autor', licenseurl: 'https://creativecommons.org/publicdomain/zero/1.0/' }, files: [
    { name: 'filme.ogv', format: 'Ogg Video', size: '500' }, { name: 'filme.mp4', format: 'h.264', size: '900', length: '61.5' },
    { name: 'filme.thumbs/x.gif', format: 'Animated GIF' }, { name: '__ia_thumb.jpg', format: 'Item Tile' }] };
  const r = await S.analyze('https://archive.org/details/filme', http({ 'https://archive.org/metadata/filme': meta }));
  assert.equal(r.kind, 'remote'); assert.equal(r.title, 'Filme Livre'); assert.equal(r.duration, 61.5);
  assert.equal(r.url, 'https://archive.org/download/filme/filme.mp4');
  await assert.rejects(S.analyze('https://archive.org/details/emprestimo', http({ 'https://archive.org/metadata/': { metadata: { 'access-restricted-item': 'true' }, files: [] } })), /acesso restrito/);
  await assert.rejects(S.analyze('https://archive.org/details/x', http({ 'https://archive.org/metadata/': { metadata: { title: 'só imagem' }, files: [{ name: 'a.jpg' }] } })), /baixável/);
});

test('commons: lê URL, licença e recusa arquivo que não é mídia', async () => {
  const ok = { query: { pages: { 1: { imageinfo: [{ url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Foo.webm', size: 1234, mime: 'video/webm', extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, Artist: { value: '<a>Maria</a>' } } }] } } } };
  const r = await S.analyze('https://commons.wikimedia.org/wiki/File:Foo.webm', http({ 'https://commons.wikimedia.org/w/api.php': ok }));
  assert.equal(r.url, 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Foo.webm'); assert.equal(r.channel, 'Maria'); assert.match(r.availability.reason, /CC BY-SA 4.0/);
  const img = { query: { pages: { 1: { imageinfo: [{ url: 'https://upload.wikimedia.org/x.jpg', mime: 'image/jpeg' }] } } } };
  await assert.rejects(S.analyze('https://commons.wikimedia.org/wiki/File:x.jpg', http({ 'https://commons.wikimedia.org/w/api.php': img })), /não é áudio nem vídeo/);
});

test('ccc.de: prefere até 720p e aceita só hosts permitidos', async () => {
  const ev = { slug: 'talk', url: 'https://api.media.ccc.de/public/events/1' };
  const full = { title: 'Palestra', length: 3600, persons: ['A', 'B'], recordings: [
    { mime_type: 'video/mp4', height: 1080, recording_url: 'https://cdn.media.ccc.de/1080.mp4' }, { mime_type: 'video/mp4', height: 720, recording_url: 'https://cdn.media.ccc.de/720.mp4' }, { mime_type: 'audio/mpeg', recording_url: 'https://cdn.media.ccc.de/a.mp3' }] };
  const r = await S.analyze('https://media.ccc.de/v/talk', http({ 'https://api.media.ccc.de/public/events/search': { events: [ev] }, 'https://api.media.ccc.de/public/events/1': full }));
  assert.equal(r.url, 'https://cdn.media.ccc.de/720.mp4'); assert.equal(r.duration, 3600);
  const bad = { ...full, recordings: [{ mime_type: 'video/mp4', height: 720, recording_url: 'https://evil.example/720.mp4' }] };
  await assert.rejects(S.analyze('https://media.ccc.de/v/talk', http({ 'https://api.media.ccc.de/public/events/search': { events: [ev] }, 'https://api.media.ccc.de/public/events/1': bad })), /não é permitido/);
});

test('YouTube: prévia com título do oEmbed e orientação, sem opção de download', async () => {
  const r = await S.analyze('https://youtu.be/abc', http({ 'https://www.youtube.com/oembed': { title: 'Meu vídeo', author_name: 'Canal', thumbnail_url: 'https://i.ytimg.com/x.jpg' } }));
  assert.equal(r.kind, 'preview'); assert.equal(r.availability.downloadable, false); assert.match(r.availability.reason, /YouTube Studio/);
  const r2 = await S.analyze('https://www.tiktok.com/@a/video/1', http({}));
  assert.equal(r2.kind, 'preview'); assert.equal(r2.title.startsWith('Vídeo do TikTok'), true);
});

test('erro de rede vira mensagem amigável', async () => {
  await assert.rejects(S.analyze('https://archive.org/details/x', { json: async () => { throw new Error('boom'); } }), /Não consegui consultar a fonte/);
});
