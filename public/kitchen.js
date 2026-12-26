// The kitchen's state: one recipe, one step, any number of timers.
// Every request returns what the avatar should sign. Time is passed in, so
// tests do not wait.

import { parse } from './parse.js';

export const spell = (secs) => {
  const h = Math.floor(secs / 3600); const m = Math.floor((secs % 3600) / 60); const s = secs % 60;
  const part = (n, unit) => (n ? [`${n} ${unit}${n === 1 ? '' : 's'}`] : []);
  return [...part(h, 'hour'), ...part(m, 'minute'), ...part(h ? 0 : s, 'second')].join(' ') || '0 seconds';
};
export const clock = (secs) => {
  const h = Math.floor(secs / 3600); const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(Math.floor((secs % 3600) / 60))}:${pad(secs % 60)}` : `${Math.floor(secs / 60)}:${pad(secs % 60)}`;
};
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const MAX = 12 * 3600;

export function createKitchen(recipe, now = Date.now) {
  let step = 0; let timers = []; let nextId = 1;

  const left = (t) => Math.max(0, Math.ceil((t.endsAt - now()) / 1000));
  const ringing = () => timers.filter((t) => left(t) === 0);
  const pick = (name) => {
    if (name) return timers.filter((t) => t.name === name);
    return timers.length === 1 ? timers : [];
  };
  const label = (t) => (t.name ? `the ${t.name} timer` : 'the timer');
  const which = () => (timers.length ? `Which timer? You have ${timers.map((t) => t.name ?? spell(t.secs)).join(' and ')}.` : 'No timers are running.');
  const say = (text, ok = true) => ({ text, ok });
  const current = () => recipe.steps[step];

  function start(name, secs) {
    if (secs < 1 || secs > MAX) return say('I can set a timer from 1 second to 12 hours.', false);
    // Two timers with one name could not be told apart by signing.
    let unique = name;
    for (let n = 2; unique && timers.some((t) => t.name === unique); n += 1) unique = `${name} ${n}`;
    timers.push({ id: nextId++, name: unique, secs, endsAt: now() + secs * 1000 });
    return say(`${unique ? `${cap(unique)}: ` : ''}${spell(secs)}. Started.`);
  }

  const act = {
    timer: ({ name, secs }) => start(name, secs),
    extend({ name, secs }) {
      const [t, more] = pick(name);
      if (!t || more) return say(which(), false);
      if (left(t) + secs > MAX) return say('I can set a timer from 1 second to 12 hours.', false);
      t.endsAt = Math.max(t.endsAt, now()) + secs * 1000;
      return say(`Added ${spell(secs)}. ${cap(label(t))} has ${spell(left(t))} left.`);
    },
    cancel({ name }) {
      const [t, more] = pick(name);
      if (!t || more) return say(which(), false);
      timers = timers.filter((x) => x !== t);
      return say(`Canceled ${label(t)}.`);
    },
    left({ name }) {
      const found = name ? pick(name) : timers;
      if (!found.length) return say('No timers are running.');
      return say(found.map((t) => `${cap(t.name ?? 'timer')}: ${left(t) ? `${spell(left(t))} left` : 'done'}.`).join(' '));
    },
    step({ to }) {
      const last = recipe.steps.length - 1;
      if (to === 'next' && step === last) return say('That was the last step. Enjoy your meal.');
      if (to === 'back' && step === 0) return say(`This is the first step. ${current().text}`);
      step = { next: step + 1, back: step - 1, first: 0, same: step }[to];
      return say(current().text);
    },
    amount: ({ item }) => say(`You need ${recipe.ingredients[item].amount}.`),
    swap({ item }) {
      const { swap } = recipe.ingredients[item];
      return swap ? say(`No ${item}? ${swap}`) : say(`I do not know a swap for ${item}.`);
    },
    heat: () => say(current().heat ?? (current().heatIsStep ? current().text : recipe.own ? 'This step does not say.' : 'This step needs no heat.')),
    ingredients: () => say(!Object.keys(recipe.ingredients).length ? 'This recipe has no ingredient list.' : `You need ${Object.values(recipe.ingredients).map((i) => i.amount).join(', ')}.`),
    dismiss: () => say('Okay.'),
    unknown: ({ about }) => say(about ? 'Which ingredient?' : 'I did not understand. Please sign it again.', false),
  };

  return {
    recipe,
    get step() { return step; },
    get timers() { return timers.map((t) => ({ ...t, left: left(t) })).sort((a, b) => a.left - b.left); },
    get ringing() { return ringing().map((t) => t.name); },
    /** Clears finished timers. Returns true if there were any. */
    silence() { const n = timers.length; timers = timers.filter((t) => left(t) > 0); return timers.length < n; },
    remove(id) { timers = timers.filter((t) => t.id !== id); },
    goTo(i) { if (recipe.steps[i]) step = i; return say(current().text); },
    startStepTimer() { const t = current().timer; return t ? start(t.name, t.secs) : say('This step has no timer.', false); },
    hear(text) {
      const intent = parse(text, { timers: timers.map((t) => t.name).filter(Boolean), ingredients: Object.keys(recipe.ingredients) });
      return { intent, ...act[intent.type](intent) };
    },
  };
}
