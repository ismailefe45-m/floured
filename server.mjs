// Serves the page and mints one-use client secrets. The API key never leaves
// this process. No dependencies.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUBLIC = fileURLToPath(new URL('./public/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.mp4': 'video/mp4', '.svg': 'image/svg+xml' };
const API = 'https://api.sign-speak.com/v1';

/** The camera uses Sign Activity Detection. The page starts and stops recognition itself, so it can include the frames just before detection. */
export function sessionConfig(mode) {
  return {
    modalities: ['slr', 'slg'],
    slr: {
      model: 'iris.5.glance',
      interim: { model: 'iris.5.glimpse', rate_hz: 3 },
      ...(mode === 'camera' && { sign_activity_detection: { enabled: true, autotrigger: false } }),
    },
    // Discourse management may shorten a sentence. An amount or a time must not be shortened.
    slg: { avatar: 'v2-subject-2', background: 'solid', background_color: '#DCE9F2', quality: 'fast', discourse_management: false },
  };
}

export function createApp({ key, fetch = globalThis.fetch, perIpHourly = 12, perDay = 200, now = Date.now, trustProxy = false } = {}) {
  const recent = new Map(); let day = ''; let today = 0;
  const admit = (ip) => {
    const date = new Date(now()).toISOString().slice(0, 10);
    if (date !== day) { day = date; today = 0; recent.clear(); }
    const mine = (recent.get(ip) ?? []).filter((t) => now() - t < 3_600_000);
    if (mine.length >= perIpHourly || today >= perDay) return false;
    recent.set(ip, [...mine, now()]); today += 1;
    return true;
  };

  return createServer(async (req, res) => {
    const json = (status, body) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { return json(400, { error: 'Bad address' }); }

    if (url.pathname === '/api/status') return json(200, { live: Boolean(key) });
    if (url.pathname === '/api/session') {
      if (req.method !== 'POST') return json(405, { error: 'Use POST' });
      if (!key) return json(503, { error: 'Signing is not set up on this server. You can still type.' });
      const forwarded = trustProxy && req.headers['x-forwarded-for']?.split(',').at(-1).trim();
      if (!admit(forwarded || req.socket.remoteAddress)) return json(429, { error: 'Too many sessions from here. Try again in an hour, or type.' });
      const mode = url.searchParams.get('mode') === 'sample' ? 'sample' : 'camera';
      try {
        const reply = await fetch(`${API}/realtime/client_secrets`, {
          method: 'POST',
          headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', ...(mode === 'camera' && { 'sign-speak-beta': 'sign-activity-detection' }) },
          body: JSON.stringify({ expires_after_seconds: 60, session: sessionConfig(mode) }),
          signal: AbortSignal.timeout(15_000),
        });
        const body = await reply.json();
        if (!reply.ok) { console.error('Sign-Speak', reply.status, body?.error?.code, body?.error?.message); return json(502, { error: 'Sign-Speak did not open a session. Try again.' }); }
        return json(200, { secret: body.client_secret.value, iceServers: body.ice_servers ?? [] });
      } catch (error) { console.error('Sign-Speak', error.message); return json(502, { error: 'Sign-Speak could not be reached. Try again.' }); }
    }

    let path;
    try { path = normalize(join(PUBLIC, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname))); } catch { return json(400, { error: 'Bad address' }); }
    if (!path.startsWith(PUBLIC)) return json(403, { error: 'Not allowed' });
    try {
      const body = await readFile(path);
      res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'x-content-type-options': 'nosniff', 'permissions-policy': 'camera=(self), microphone=()' });
      return res.end(body);
    } catch { return json(404, { error: 'Not found' }); }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8090); const key = process.env.SIGN_SPEAK_API_KEY;
  createApp({ key, trustProxy: process.env.TRUST_PROXY === '1' }).listen(port, () => console.log(`http://localhost:${port}  signing: ${key ? 'on' : 'off, no key'}`));
}
