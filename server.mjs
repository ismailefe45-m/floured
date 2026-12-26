// Serves the page and mints one-use client secrets. The API key never leaves
// this process. No dependencies.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { admit, openSession, sessionConfig } from './session.mjs';

const PUBLIC = fileURLToPath(new URL('./public/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.mp4': 'video/mp4', '.svg': 'image/svg+xml' };

export { sessionConfig };

export function createApp({ key, fetch = globalThis.fetch, perIpHourly = 30, perDay = 200, now = Date.now, trustProxy = false } = {}) {
  const state = {};

  return createServer(async (req, res) => {
    const json = (status, body) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { return json(400, { error: 'Bad address' }); }

    if (url.pathname === '/api/status') return json(200, { live: Boolean(key) });
    if (url.pathname === '/api/session') {
      const forwarded = trustProxy && req.headers['x-forwarded-for']?.split(',').at(-1).trim();
      const mode = url.searchParams.get('mode') === 'sample' ? 'sample' : 'camera';
      const allow = () => admit(state, forwarded || req.socket.remoteAddress, now(), { perIpHourly, perDay });
      const { status, body } = await openSession({ method: req.method, mode, key, allow, fetch });
      return json(status, body);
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
