// Variáveis: SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, SPOTIFY_REFRESH_TOKEN, YOUTUBE_API_KEY
const cache = new Map();
const BAD = /\b(live|ao vivo|cover|remix|reaction|react|karaoke|instrumental|slowed|sped|8d|nightcore|tutorial|acoustic|ac[uú]stico)\b/i;
const dur = iso => {
  const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || '');
  return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
};
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

async function findVideo(artist, title, seconds) {
  const key = artist + '|' + title;
  if (cache.has(key)) return cache.get(key);
  const k = process.env.YOUTUBE_API_KEY;
  const s = new URL('https://www.googleapis.com/youtube/v3/search');
  s.search = new URLSearchParams({
    part: 'snippet', type: 'video', videoCategoryId: '10', videoEmbeddable: 'true',
    maxResults: '8', q: artist + ' ' + title, key: k
  });
  const found = await fetch(s).then(r => r.json()).catch(() => null);
  const ids = (found?.items || []).map(i => i.id.videoId).filter(Boolean);
  if (!ids.length) return null;
  const v = new URL('https://www.googleapis.com/youtube/v3/videos');
  v.search = new URLSearchParams({ part: 'snippet,contentDetails', id: ids.join(','), key: k });
  const det = await fetch(v).then(r => r.json()).catch(() => null);
  const t = norm(title), a = norm(artist);
  let best = null, bestScore = -99;
  for (const it of det?.items || []) {
    const vt = norm(it.snippet.title), ch = norm(it.snippet.channelTitle);
    const diff = Math.abs(dur(it.contentDetails.duration) - seconds);
    let sc = diff <= 2 ? 12 : diff <= 5 ? 8 : diff <= 10 ? 3 : -6;
    if (/topic$/.test(ch)) sc += 5;
    if (ch && a && (ch.includes(a) || a.includes(ch))) sc += 3;
    if (t && vt.includes(t)) sc += 3;
    if (BAD.test(it.snippet.title) && !BAD.test(title)) sc -= 8;
    if (sc > bestScore) { bestScore = sc; best = it.id; }
  }
  if (best) cache.set(key, best);
  return best;
}

export default async function handler(req, res) {
  const basic = Buffer.from(process.env.SPOTIFY_CLIENT_ID + ':' + process.env.SPOTIFY_CLIENT_SECRET).toString('base64');
  const tk = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + basic, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: process.env.SPOTIFY_REFRESH_TOKEN })
  }).then(r => r.json());
  const r = await fetch('https://api.spotify.com/v1/me/player/currently-playing', {
    headers: { Authorization: 'Bearer ' + tk.access_token }
  });
  res.setHeader('Cache-Control', 's-maxage=4, stale-while-revalidate=4');
  if (r.status === 204 || r.status > 400) return res.status(200).json({ isPlaying: false, debug: { spotify: r.status, token: !!tk.access_token, erro: tk.error } });
  const d = await r.json();
  if (!d.item) return res.status(200).json({ isPlaying: false });
  res.status(200).json({
    isPlaying: d.is_playing,
    title: d.item.name,
    artist: d.item.artists.map(a => a.name).join(', '),
    cover: d.item.album.images[1]?.url || d.item.album.images[0]?.url,
    progress: d.progress_ms / 1000,
    duration: d.item.duration_ms / 1000,
    videoId: await findVideo(d.item.artists[0].name, d.item.name, d.item.duration_ms / 1000)
  });
}
