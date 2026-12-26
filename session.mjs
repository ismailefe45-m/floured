// Shared by the Node server and the Cloudflare Worker.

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

/** Counts one session for this address. Returns false once a limit is reached. `state` is a plain object, so it can be stored. */
export function admit(state, ip, now, { perIpHourly = 30, perDay = 200 } = {}) {
  const date = new Date(now).toISOString().slice(0, 10);
  if (date !== state.date) Object.assign(state, { date, total: 0, recent: {} });
  const mine = (state.recent[ip] ?? []).filter((t) => now - t < 3_600_000);
  if (mine.length >= perIpHourly || state.total >= perDay) return false;
  state.recent[ip] = [...mine, now]; state.total += 1;
  return true;
}

/** Answers POST /api/session as { status, body }. `allow` says whether this visitor may open another session. */
export async function openSession({ method, mode, key, allow, fetch = globalThis.fetch }) {
  if (method !== 'POST') return { status: 405, body: { error: 'Use POST' } };
  if (!key) return { status: 503, body: { error: 'Signing is not set up on this server. You can still type.' } };
  if (!await allow()) return { status: 429, body: { error: 'Too many sessions from here. Try again in an hour, or type.' } };
  try {
    const reply = await fetch(`${API}/realtime/client_secrets`, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', ...(mode === 'camera' && { 'sign-speak-beta': 'sign-activity-detection' }) },
      body: JSON.stringify({ expires_after_seconds: 60, session: sessionConfig(mode) }),
      signal: AbortSignal.timeout(15_000),
    });
    const body = await reply.json();
    if (!reply.ok) { console.error('Sign-Speak', reply.status, body?.error?.code, body?.error?.message); return { status: 502, body: { error: 'Sign-Speak did not open a session. Try again.' } }; }
    return { status: 200, body: { secret: body.client_secret.value, iceServers: body.ice_servers ?? [] } };
  } catch (error) { console.error('Sign-Speak', error.message); return { status: 502, body: { error: 'Sign-Speak could not be reached. Try again.' } }; }
}
