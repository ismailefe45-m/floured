// Makes the sample signer's clips with Sign-Speak's avatar, then sends each one
// back through IRIS and checks that the kitchen understands it. Existing clips
// are kept, so a rerun only pays for what is new.

import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, promisify } from 'node:util';
import { parse } from '../public/parse.js';
import { RECIPES } from '../public/recipes.js';

const run = promisify(execFile);
const API = 'https://api.sign-speak.com/v1'; const key = process.env.SIGN_SPEAK_API_KEY;
if (!key) throw new Error('Put SIGN_SPEAK_API_KEY in .env first');
const LINES = [
  ['timer', 'Set a timer for ten minutes for the pasta.', { type: 'timer', secs: 600, name: 'pasta' }],
  ['sauce', 'Set the sauce timer for fifteen minutes.', { type: 'timer', secs: 900, name: 'sauce' }],
  ['next', 'What is the next step?', { type: 'step', to: 'next' }],
  ['left', 'How much time is left?', { type: 'left', name: null }],
  ['swap', 'I have no eggs. What can I use instead?', { type: 'swap', item: 'egg' }],
  ['amount', 'How much milk do I need?', { type: 'amount', item: 'milk' }],
  ['cancel', 'Cancel the sauce timer.', { type: 'cancel', name: 'sauce' }],
  ['thanks', 'Okay, thank you.', { type: 'dismiss' }],
];
const dir = new URL('../public/clips/', import.meta.url); mkdirSync(dir, { recursive: true });
const call = async (path, body) => {
  const r = await fetch(API + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  const j = await r.json(); if (!r.ok) throw new Error(`${path} ${r.status} ${j.error?.code}: ${j.error?.message}`); return j;
};
const finish = async (path, job) => {
  for (let i = 0; i < 120 && !['completed', 'failed', 'canceled'].includes(job.status); i += 1) { await new Promise((d) => setTimeout(d, 2000)); job = await call(`${path}/${job.id}`); }
  if (job.status !== 'completed') throw new Error(`${path} ${job.status}: ${job.error?.message ?? 'took too long'}`); return job;
};
const context = { timers: ['pasta', 'sauce'], ingredients: RECIPES.flatMap((r) => Object.keys(r.ingredients)) };
const results = await Promise.all(LINES.map(async ([id, text, want]) => {
  const name = `${id}.mp4`; const file = new URL(name, dir);
  try {
    if (!existsSync(file)) {
      const made = await finish('/sign/generations', await call('/sign/generations', { model: 'slg.3.md', input: { text }, avatar: 'v2-subject-1' }));
      const raw = join(tmpdir(), `floured-${process.pid}-${name}`);
      writeFileSync(raw, Buffer.from(await (await fetch(made.output.url)).arrayBuffer()));
      // Avatar files are around 10 MB. The page sends 640x480 anyway.
      await run('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-an', '-vf', 'scale=640:480:force_original_aspect_ratio=increase,crop=640:480', '-c:v', 'libx264', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', fileURLToPath(file)]);
      rmSync(raw);
    }
    const read = await finish('/sign/translations', await call('/sign/translations', { model: 'iris.5.glance', input: { data: readFileSync(file).toString('base64'), mime_type: 'video/mp4' } }));
    const got = parse(read.text, context); return { text, file: `/clips/${name}`, want, read: read.text, got, ok: isDeepStrictEqual(got, want) };
  } catch (error) { return { text, want, ok: false, read: `ERROR ${error.message}` }; }
}));
for (const r of results) console.log(r.ok ? 'ok  ' : 'FAIL', JSON.stringify(r.text), '->', JSON.stringify(r.read), JSON.stringify(r.got ?? ''));
writeFileSync(new URL('clips.json', dir), JSON.stringify(results.filter((r) => r.ok).map(({ text, file }) => ({ text, file })), null, 1));
