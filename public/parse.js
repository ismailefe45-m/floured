// Turns the English that IRIS returns for a signed request into one intent.
// Plain rules, no model: the same words always do the same thing, and
// anything unclear comes back as "unknown" instead of a guess.

const ONES = { zero: 0, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const UNIT = { second: 1, sec: 1, minute: 60, min: 60, hour: 3600, hr: 3600 };

export const clean = (text) => String(text ?? '').toLowerCase().replace(/[’]/g, "'").replace(/-/g, ' ').replace(/[^a-z0-9'. ]/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();

/** "twenty five" -> 25. Leaves everything else as it was. */
export function digits(text) {
  const out = [];
  const words = clean(text).split(' ');
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    if (w in TENS) {
      const next = ONES[words[i + 1]];
      if (next >= 1 && next <= 9 && !/^an?$/.test(words[i + 1])) { out.push(TENS[w] + next); i += 1; } else out.push(TENS[w]);
    } else if (w in ONES && !(/^an?$/.test(w) && !/^(second|sec|minute|min|hour|hr)s?$/.test(words[i + 1] ?? ''))) out.push(ONES[w]);
    else out.push(w);
  }
  return out.join(' ');
}

/** Seconds named in a phrase, or null. */
export function duration(text) {
  let t = digits(text).replace(/\bhalf (an? |1 )?hour\b/g, '30 minute').replace(/\bhalf (an? |1 )?minute\b/g, '30 second');
  t = t.replace(/(\d+(?:\.\d+)?) (hour|minute)s? and (?:a |1 )?half\b/g, (_, n, u) => `${Number(n) + 0.5} ${u}`)
    .replace(/(\d+) and (?:a |1 )?half (hour|minute)s?/g, (_, n, u) => `${Number(n) + 0.5} ${u}`);
  t = t.replace(/(\d) (?:more|extra|additional|full) /g, '$1 ');
  let total = 0; let found = false;
  for (const [, n, unit] of t.matchAll(/(\d+(?:\.\d+)?) ?(second|sec|minute|min|hour|hr)s?\b/g)) { total += Number(n) * UNIT[unit]; found = true; }
  return found ? Math.round(total) : null;
}

const has = (t, pattern) => new RegExp(`\\b(?:${pattern})\\b`).test(t);

/** The thing in the kitchen a phrase is about: a timer's name or an ingredient. */
const finds = (t, name) => new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/y$/, '(?:y|ie)').replace(/s$/, '')}(?:s|es)?\\b`).test(t);
const mention = (t, names) => {
  const full = [...names].sort((a, b) => b.length - a.length).find((n) => finds(t, n));
  if (full) return full;
  // "tomatoes" is enough for "cherry tomato", unless two things end that way.
  const short = names.filter((n) => n.includes(' ') && finds(t, n.split(' ').at(-1)));
  return short.length === 1 ? short[0] : null;
};

const NOISE = /\b(set|start|put|make|give|me|please|can|could|you|i|want|need|to|timer|timers|alarm|for|the|my|on|in|of|a|an|and|half|it|is|will|be|cook|cooks|boil|boils|bake|bakes|now|hey|hi|ok|okay|remind|when|after|another|new|with|called|let's|let|us|hour|hours|hr|hrs|minute|minutes|min|mins|second|seconds|sec|secs|\d+(\.\d+)?)\b/g;
const leftover = (t) => { const words = t.replace(NOISE, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean); return words.length && words.length <= 2 ? words.join(' ') : null; };

export function parse(text, { timers = [], ingredients = [] } = {}) {
  const t = digits(text);
  if (!t) return { type: 'unknown' };
  const secs = duration(text);
  const timer = mention(t, timers);
  const item = mention(t, ingredients);

  if (has(t, "instead|substitute|substitution|replace|replacement|swap|don't have|do not have|ran out|run out|out of|without|no more")) return item ? { type: 'swap', item } : { type: 'unknown', about: 'swap' };
  if (has(t, 'cancel|delete|remove|turn off|stop') && (timer || has(t, 'timers?|alarm'))) return { type: 'cancel', name: timer };
  if (secs && has(t, 'add|more|extra|longer|extend')) return { type: 'extend', name: timer, secs };
  if (has(t, 'how long|how much time|time left|time is left|how much longer|how many (more )?minutes|check (the )?timers?|left on')) return { type: 'left', name: timer };
  if (secs) return { type: 'timer', secs, name: timer ?? item ?? leftover(t) };
  if (has(t, 'how much|how many|what amount')) return item ? { type: 'amount', item } : { type: 'unknown', about: 'amount' };
  if (has(t, 'how hot|temperature|what heat|degrees')) return { type: 'heat' };
  if (has(t, 'ingredients|what do i need|shopping list')) return { type: 'ingredients' };
  if (has(t, 'start over|from the beginning|first step|restart')) return { type: 'step', to: 'first' };
  if (has(t, 'back|previous|before that|last step')) return { type: 'step', to: 'back' };
  if (has(t, 'again|repeat|what was that|say that|pardon|this step|current step')) return { type: 'step', to: 'same' };
  if (has(t, "next|what now|then what|what's after|continue|move on|done with (this|that)|finished|keep going")) return { type: 'step', to: 'next' };
  if (has(t, 'ok|okay|got it|thanks|thank you|stop|done|yes|fine|i see it')) return { type: 'dismiss' };
  return { type: 'unknown' };
}
