const cache = new Map(); // "artista|título"

async function findVideo(artist, title) {
  const key = artist + '|' + title;
  if (cache.has(key)) return cache.get(key);
  const u = new URL('https://www.googleapis.com/youtube/v3/search');
  u.search = new URLSearchParams({
    part: 'snippet', type: 'video', videoCategoryId: '10', videoEmbeddable: 'true',
    maxResults: '1', q: artist + ' ' + title + ' official audio', key: process.env.YOUTUBE_API_KEY
  });
  const r = await fetch(u).then(r => r.json()).catch(() => null);
  const it = r?.items?.[0];
  const out = { id: it?.id?.videoId || null, cover: it?.snippet?.thumbnails?.medium?.url || '' };
  if (out.id) cache.set(key, out);
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=5, stale-while-revalidate=5');
  const base = 'https://api.listenbrainz.org/1/user/' + encodeURIComponent(process.env.LISTENBRAINZ_USER);
  const get = p => fetch(base + p).then(r => r.json()).catch(() => null);

  let l = (await get('/playing-now'))?.payload?.listens?.[0];
  let playing = !!l;
  if (!l) l = (await get('/listens?count=1'))?.payload?.listens?.[0];
  if (!l) return res.status(200).json({ isPlaying: false });

  const m = l.track_metadata, artist = m.artist_name, title = m.track_name;
  const v = await findVideo(artist, title);
  res.status(200).json({
    isPlaying: playing, last: !playing,
    title, artist, cover: v.cover, videoId: v.id
  });
}
