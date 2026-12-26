// The Cloudflare version of server.mjs. Files in public/ are served by Cloudflare itself.

import { DurableObject } from 'cloudflare:workers';
import { admit, openSession } from './session.mjs';

/** One shared counter, so the limits hold across every Worker instance. */
export class Limiter extends DurableObject {
  async admit(ip) {
    const state = (await this.ctx.storage.get('state')) ?? {};
    const ok = admit(state, ip, Date.now());
    if (ok) await this.ctx.storage.put('state', state);
    return ok;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url); const key = env.SIGN_SPEAK_API_KEY;
    const json = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
    if (url.pathname === '/api/status') return json(200, { live: Boolean(key) });
    if (url.pathname !== '/api/session') return json(404, { error: 'Not found' });
    const mode = url.searchParams.get('mode') === 'sample' ? 'sample' : 'camera';
    const allow = () => env.LIMITER.get(env.LIMITER.idFromName('all')).admit(request.headers.get('cf-connecting-ip') ?? 'unknown');
    const { status, body } = await openSession({ method: request.method, mode, key, allow });
    return json(status, body);
  },
};
