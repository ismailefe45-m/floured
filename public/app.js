import { RECIPES } from './recipes.js';
import { clock, createKitchen } from './kitchen.js';
import { openCall } from './call.js';
import { importRecipe } from './import.js';

const $ = (id) => document.getElementById(id);
const IDLE_MS = 4 * 60_000; // Detection is billed while connected, so a forgotten tab hangs up.
const LONGEST = 12_000; // ms. Detection can miss the end of signing, so a request is closed after this.
const PREROLL = 30; // frames, 2 seconds at the default 15 a second
let kitchen = createKitchen(RECIPES[0]);
let call = null; let camera = null; let lastUse = Date.now(); let replying = false; let rung = new Set(); let wake = null; let opening = false;

const state = (text, on = false) => { $('state').textContent = text; $('state').classList.toggle('on', on); };
const signing = (yes) => $('me').parentElement.classList.toggle('signing', yes);

function drawRecipe() {
  const { recipe, step } = kitchen; const now = recipe.steps[step];
  $('count').textContent = `${recipe.title}, step ${step + 1} of ${recipe.steps.length}`;
  $('step').textContent = now.text; $('step').classList.toggle('long', now.text.length > 100);
  $('remove').hidden = !recipe.own;
  $('heat').textContent = now.heat ?? '';
  $('back').disabled = step === 0; $('next').disabled = step === recipe.steps.length - 1;
  $('steptimer').hidden = !now.timer;
  if (now.timer) $('steptimer').textContent = `Start ${now.timer.name ? `${now.timer.name} ` : ''}timer, ${clock(now.timer.secs)}`;
}

const cards = new Map();
function drawTimers() {
  const timers = kitchen.timers;
  for (const [id, card] of cards) if (!timers.some((t) => t.id === id)) { card.remove(); cards.delete(id); }
  for (const t of timers) {
    let card = cards.get(t.id);
    if (!card) {
      card = document.createElement('div');
      const time = document.createElement('b'); const name = document.createElement('span'); const button = document.createElement('button');
      name.textContent = t.name ?? 'Timer'; button.type = 'button';
      button.addEventListener('click', () => { kitchen.remove(t.id); drawTimers(); });
      card.append(time, name, button); $('timers').append(card); cards.set(t.id, card);
    }
    const done = t.left === 0;
    card.className = `timer${done ? ' done' : ''}`;
    card.children[0].textContent = done ? 'Done' : clock(t.left);
    card.children[2].textContent = done ? 'OK' : 'Cancel';
    card.children[2].setAttribute('aria-label', `${done ? 'Clear' : 'Cancel'} ${t.name ?? 'timer'}`);
  }
  let empty = $('notimers');
  if (!timers.length && !empty) { empty = document.createElement('p'); empty.id = 'notimers'; empty.textContent = 'No timers yet. Sign something like “pasta, 10 minutes”.'; $('timers').append(empty); }
  if (timers.length) empty?.remove();
  document.body.classList.toggle('ringing', timers.some((t) => t.left === 0));
}

function answer(text) {
  $('reply').textContent = text;
  if (!call?.ready) return;
  if (replying) call.hush();
  call.say(text);
}

function hear(text) {
  lastUse = Date.now();
  if (!text?.trim()) return;
  $('you').textContent = `You: ${text}`;
  const result = kitchen.hear(text);
  // People also sign to each other in a kitchen. Unclear signing gets a line of
  // text, not an avatar that interrupts them.
  if (result.intent.type === 'unknown' && !result.intent.about) $('reply').textContent = result.text;
  else { kitchen.silence(); answer(result.text); }
  drawRecipe(); drawTimers();
}

setInterval(() => {
  const ended = kitchen.timers.filter((t) => t.left === 0 && !rung.has(t.id));
  for (const t of ended) rung.add(t.id);
  if (ended.length) {
    navigator.vibrate?.([400, 200, 400]);
    answer(`${ended.map((t) => t.name ?? 'Your timer').join(' and ')} ${ended.length > 1 ? 'are' : 'is'} done.`.replace(/^./, (c) => c.toUpperCase()));
    lastUse = Date.now();
  }
  drawTimers();
  if (call && Date.now() - lastUse > IDLE_MS && !kitchen.timers.length) call.close('Paused after 4 quiet minutes.');
}, 250);

/* ---------- live signing ---------- */
const sampleVideo = Object.assign(document.createElement('video'), { muted: true, playsInline: true });
// Drawing the clips on a canvas gives one steady track, and works in browsers
// where a video element cannot be captured.
const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 480 });
let painter = null; let clips = [];
const paint = () => { if (sampleVideo.readyState >= 2) canvas.getContext('2d').drawImage(sampleVideo, 0, 0, 640, 480); };

let cutoff = null; let still = false; let cut = false;
const listen = (preroll) => { call?.start(preroll); cutoff = setTimeout(() => { cut = true; call?.stop(); }, LONGEST); };

function release() {
  clearTimeout(cutoff); still = false; cut = false;
  clearInterval(painter); painter = null;
  camera?.getTracks().forEach((t) => t.stop()); camera = null; call = null; replying = false;
  $('me').srcObject = null; $('avatar').srcObject = null; $('menote').hidden = false; $('avatarnote').hidden = false;
  $('camera').hidden = false; $('sample').hidden = !clips.length; $('end').hidden = true; $('clips').hidden = true;
  signing(false); wake?.release().catch(() => {}); wake = null;
}

async function begin(mode) {
  if (opening || call) return;
  opening = true; $('camera').disabled = true; $('sample').disabled = true;
  try {
    if (mode === 'camera') {
      state('Asking for your camera');
      camera = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' } })
        .catch(() => { throw new Error('The camera is blocked. Allow it in the browser, or type below.'); });
    } else {
      sampleVideo.src = clips[0].file; await sampleVideo.play(); sampleVideo.pause();
      paint(); painter = setInterval(paint, 33); camera = canvas.captureStream(30);
    }
    $('me').srcObject = camera; $('me').classList.toggle('mirror', mode === 'camera'); $('menote').hidden = true;
    state('Connecting');
    call = await openCall({
      mode, track: camera.getVideoTracks()[0],
      on: {
        waiting: (n) => state(n ? `Waiting, number ${n} in line` : 'Waiting for a free line'),
        ready: () => { state(mode === 'camera' ? 'Watching. Just sign.' : 'Pick a sample request', true); $('clips').hidden = mode === 'camera'; lastUse = Date.now(); },
        signing: (yes) => {
          signing(yes);
          if (yes && replying) call?.hush();
          // Detection notices signing a moment late. Without the earlier frames the first sign is lost.
          clearTimeout(cutoff); still = yes;
          if (yes) listen(PREROLL); else call?.stop();
        },
        partial: (text) => { $('you').textContent = `You: ${text}…`; },
        heard: (text) => { signing(false); hear(text); if (cut && still) { signing(true); listen(); } cut = false; },
        replying: (yes) => { replying = yes; },
        avatar: (stream) => { $('avatar').srcObject = stream; $('avatarnote').hidden = true; },
        closed: (reason) => { release(); state(reason ?? 'Camera off'); },
      },
    });
    $('camera').hidden = true; $('sample').hidden = true; $('end').hidden = false; $('end').textContent = mode === 'camera' ? 'Stop camera' : 'Stop sample';
    wake = await navigator.wakeLock?.request('screen').catch(() => null);
  } catch (error) { release(); state('Not connected'); $('reply').textContent = error.message; }
  opening = false; $('camera').disabled = false; $('sample').disabled = false;
}

async function playClip(clip) {
  if (!call?.ready) return;
  const buttons = [...$('clips').children]; buttons.forEach((b) => { b.disabled = true; });
  try {
    sampleVideo.src = clip.file; await sampleVideo.play();
    signing(true); call.start();
    await new Promise((done) => { sampleVideo.onended = done; sampleVideo.onerror = done; });
    call?.stop();
  } finally { signing(false); buttons.forEach((b) => { b.disabled = false; }); }
}

/* ---------- controls ---------- */
// Pasted recipes stay in this browser.
const STORE = 'floured.recipes';
let own = [];
try { own = JSON.parse(localStorage.getItem(STORE)) ?? []; } catch { /* storage is blocked or damaged: start empty */ }
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(own)); } catch { /* the recipe still works until the page closes */ } };

function cook(recipe) {
  kitchen = createKitchen(recipe); rung = new Set(); cards.forEach((c) => c.remove()); cards.clear();
  $('reply').textContent = ''; $('you').textContent = ''; mark();
}
function mark() {
  const tab = (text, pressed, click) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text }); if (pressed !== null) b.setAttribute('aria-pressed', pressed); b.addEventListener('click', click); return b; };
  $('recipes').replaceChildren(...[...RECIPES, ...own].map((r) => tab(r.title, r === kitchen.recipe, () => { if (r !== kitchen.recipe) cook(r); })), tab('Add recipe', null, () => { preview(); $('paste').showModal(); }));
  drawRecipe(); drawTimers();
}
function preview() {
  const text = $('ptext').value.trim(); $('psave').disabled = true;
  if (!text) { $('pfound').textContent = ''; return null; }
  try {
    const r = importRecipe(text, $('ptitle').value); const n = Object.keys(r.ingredients).length; const timers = r.steps.filter((s) => s.timer).length;
    $('pfound').textContent = `Found ${n} ingredient${n === 1 ? '' : 's'}, ${r.steps.length} step${r.steps.length === 1 ? '' : 's'} and ${timers} timer${timers === 1 ? '' : 's'}.`;
    $('psave').disabled = false; return r;
  } catch (error) { $('pfound').textContent = error.message; return null; }
}
$('ptext').addEventListener('input', preview);
$('pcancel').addEventListener('click', () => $('paste').close());
$('pasteform').addEventListener('submit', (e) => {
  const recipe = preview(); if (!recipe) { e.preventDefault(); return; }
  own.push(recipe); save(); $('ptext').value = ''; $('ptitle').value = ''; cook(recipe);
});
$('remove').addEventListener('click', () => {
  if (!confirm(`Delete ${kitchen.recipe.title}?`)) return;
  own = own.filter((r) => r !== kitchen.recipe); save(); cook(RECIPES[0]);
});

$('next').addEventListener('click', () => { kitchen.goTo(kitchen.step + 1); drawRecipe(); });
$('back').addEventListener('click', () => { kitchen.goTo(kitchen.step - 1); drawRecipe(); });
$('steptimer').addEventListener('click', () => { answer(kitchen.startStepTimer().text); drawTimers(); });
$('form').addEventListener('submit', (e) => { e.preventDefault(); hear($('text').value); $('text').value = ''; });
$('camera').addEventListener('click', () => begin('camera'));
$('sample').addEventListener('click', () => begin('sample'));
$('end').addEventListener('click', () => call?.close('Camera off'));
addEventListener('pagehide', () => call?.close());

mark();
const { live } = await fetch('/api/status').then((r) => r.json()).catch(() => ({ live: false }));
if (!live) { $('camera').disabled = true; state('Signing is off on this server. Typing works.'); }
else {
  clips = await fetch('/clips/clips.json').then((r) => (r.ok ? r.json() : [])).catch(() => []);
  $('sample').hidden = !clips.length;
  for (const clip of clips) { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: clip.text }); b.addEventListener('click', () => playClip(clip)); $('clips').append(b); }
}
