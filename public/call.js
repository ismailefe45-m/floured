// One live Sign-Speak call: camera or sample clip in, recognised English and
// a signing avatar out.

const API = 'https://api.sign-speak.com/v1/realtime/calls';

export async function openCall({ mode, track, on }) {
  const minted = await fetch(`/api/session?mode=${mode}`, { method: 'POST' });
  const session = await minted.json();
  if (!minted.ok) throw new Error(session.error);

  const auth = { Authorization: `Bearer ${session.secret}` };
  const pc = new RTCPeerConnection({ iceServers: session.iceServers });
  const channel = pc.createDataChannel('sign-speak-events');
  let callUrl = null; let closed = false; let ready = false;

  const close = (reason) => {
    if (closed) return;
    closed = true;
    if (callUrl) fetch(callUrl, { method: 'DELETE', headers: auth, keepalive: true }).catch(() => {}).finally(() => pc.close());
    else pc.close();
    on.closed?.(reason);
  };
  const send = (event) => { if (channel.readyState === 'open') channel.send(JSON.stringify({ event_id: crypto.randomUUID(), ...event })); };

  // The offer needs an audio section first, even with no microphone.
  pc.addTransceiver('audio', { direction: 'recvonly' });
  pc.addTransceiver(track, { direction: 'sendrecv' });
  pc.ontrack = ({ track: incoming }) => { if (incoming.kind === 'video') on.avatar?.(new MediaStream([incoming])); };
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') close('The connection dropped.'); };

  channel.onmessage = ({ data }) => {
    const e = JSON.parse(data);
    if (e.type === 'session.waiting') on.waiting?.(e.queue_position);
    else if (e.type === 'session.admitted') { ready = true; on.ready?.(); }
    else if (e.type === 'sign_activity_detection.activity') on.signing?.(e.state === 'signing');
    else if (e.type === 'slr.transcript.delta') on.partial?.(e.text);
    else if (e.type === 'slr.transcript.done') on.heard?.(e.text, e.confidence);
    else if (e.type === 'slg.render.started') on.replying?.(true);
    else if (e.type === 'slg.render.done') on.replying?.(false);
    else if (e.type === 'error') { console.error('Sign-Speak', e.error); if (e.error?.fatal ?? e.fatal) close('The signing session ended.'); }
    else if (e.type === 'session.ended') close('The signing session ended.');
  };

  try {
    await pc.setLocalDescription(await pc.createOffer());
    await new Promise((done) => {
      if (pc.iceGatheringState === 'complete') { done(); return; }
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') done(); });
      setTimeout(done, 2500);
    });
    const answer = await fetch(API, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/sdp' }, body: pc.localDescription.sdp });
    if (answer.status !== 201) throw new Error('Sign-Speak did not answer the call. Try again.');
    callUrl = new URL(answer.headers.get('Location'), API).href;
    await pc.setRemoteDescription({ type: 'answer', sdp: await answer.text() });
  } catch (error) { on.closed = null; close(); throw error; }

  return {
    close,
    get ready() { return ready && !closed; },
    start: (preroll) => send({ type: 'slr.start', ...(preroll && { preroll_frames: preroll }) }),
    stop: () => send({ type: 'slr.stop' }),
    say: (text) => send({ type: 'slg.render', text }),
    hush: () => send({ type: 'slg.cancel' }),
  };
}
