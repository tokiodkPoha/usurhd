// Variáveis: SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, SPOTIFY_REFRESH_TOKEN, YOUTUBE_API_KEY
const cache = new Map();

async function findVideo(artist, title) {
  const key = artist + '|' + title;
  if (cache.has(key)) return cache.get(key);
  const u = new URL('https://www.googleapis.com/youtube/v3/search');
  u.search = new URLSearchParams({
    part: 'snippet', type: 'video', videoCategoryId: '10', videoEmbeddable: 'true',
    maxResults: '1', q: artist + ' ' + title + ' official audio', key: process.env.YOUTUBE_API_KEY
  });
  const r = await fetch(u).then(r => r.json()).catch(() => null);
  const id = r?.items?.[0]?.id?.videoId || null;
  if (id) cache.set(key, id);
  return id;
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
    videoId: await findVideo(d.item.artists[0].name, d.item.name)
  });
}
