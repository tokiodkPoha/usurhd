export default async function handler(req, res) {
  const basic = Buffer.from(process.env.SPOTIFY_CLIENT_ID + ':' + process.env.SPOTIFY_CLIENT_SECRET).toString('base64');
  const t = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + basic, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code: req.query.code, redirect_uri: process.env.SPOTIFY_REDIRECT_URI })
  }).then(r => r.json());
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(t.refresh_token ? 'Copie para SPOTIFY_REFRESH_TOKEN:\n\n' + t.refresh_token : 'Erro: ' + JSON.stringify(t));
}
