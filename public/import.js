// Turns a recipe pasted from anywhere into the shape in recipes.js. Rules only:
// steps keep the cook's own words. Amounts do too, except that short units are
// written out, because the avatar has to sign them.

import { clean, duration } from './parse.js';
import { SWAPS } from './swaps.js';

const INGREDIENTS = /^(the )?ingredients?( list)?\b.{0,20}$/i;
const STEPS = /^((the )?(steps?|method|directions?|instructions?|preparation|how to make( it)?))\b.{0,20}$/i;
const STOP = /^(notes?|nutrition( facts| information)?|tips?|storage|equipment|faqs?|reviews?|comments?)\s*:?$/i;
const FRACTION = '¼½¾⅓⅔⅛⅜⅝⅞';
const QUANTITY = new RegExp(`^(?:about |around )?(?:\\d|[${FRACTION}]|(?:an?|one|two|three|four|five|six|half|pinch|handful|dash|few)\\b)`, 'i');
const UNITS = /^(?:(?:x|of|an?|the|g|gr|grams?|kg|kilos?|kilograms?|mg|ml|millilit(?:er|re)s?|cl|dl|l|lit(?:er|re)s?|oz|ounces?|fl|lbs?|pounds?|cups?|tbsps?|tbs|tablespoons?|tsps?|teaspoons?|sticks?|cloves?|cans?|tins?|jars?|packets?|packs?|packages?|slices?|pieces?|bunch(?:es)?|sprigs?|stalks?|heads?|pinch(?:es)?|dash(?:es)?|handfuls?|knobs?|large|medium|small|big|heaped|level|about|around|few|half|one|two|three|four|five|six|to|or|plus|and)\b\.?|[\d.,/\-– ×]+|\([^)]*\))\s*/i;
const PREP = /\b(freshly|fresh|finely|roughly|thinly|coarsely|chopped|sliced|diced|minced|grated|melted|softened|crushed|peeled|ground|beaten|cooked|dried|ripe|unsalted|salted|extra virgin|all purpose|plain|self raising|whole|boneless|skinless|warm|cold|hot|optional|raw|canned|tinned|shredded)\b/g;

const single = (word) => (/(ss|us|breadcrumbs|oats|greens)$/.test(word) ? word : word.replace(/ies$/, 'y').replace(/(o|sh|ch|x)es$/, '$1').replace(/s$/, ''));

/** "2 large eggs, beaten" -> "egg" */
export function ingredientName(line) {
  let rest = line.replace(new RegExp(`[${FRACTION}]`, 'g'), ' ').trim();
  for (let before = null; before !== rest;) { before = rest; rest = rest.replace(UNITS, '').trim(); }
  rest = clean(rest.split(/,|\(| - | – |;| for | to taste| or /i)[0].replace(/-/g, ' ')).replace(PREP, ' ').replace(/\s+/g, ' ').trim();
  const words = rest.split(' ').filter(Boolean).slice(-3);
  if (words.length) words[words.length - 1] = single(words.at(-1));
  return words.join(' ');
}

const FULL = { tbsp: 'tablespoon', tbs: 'tablespoon', tsp: 'teaspoon', g: 'gram', gr: 'gram', kg: 'kilogram', ml: 'millilitre', l: 'litre', oz: 'ounce', lb: 'pound' };
export const spellUnits = (line) => line.replace(/((?:\d+ )?(?:[\d.,/]*\d|\d*[¼½¾⅓⅔⅛]))\s*(tbsp|tbs|tsp|gr?|kg|ml|l|oz|lb)s?\b\.?/gi, (_, n, unit) => `${n} ${FULL[unit.toLowerCase()]}${/^(?:1|\d\/\d|[¼½¾⅓⅔⅛])$/.test(n) ? '' : 's'}`);

const swapFor = (name) => SWAPS[name] ?? SWAPS[name.split(' ').slice(-2).join(' ')] ?? SWAPS[name.split(' ').at(-1)] ?? null;
const sentences = (text) => text.match(/[^.!?]+(?:[.!?](?=\d)[^.!?]*)*[.!?]*\s*/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];

function toStep(text, names) {
  const words = clean(text);
  const uses = names.filter((n) => new RegExp(`\\b${n.split(' ').at(-1)}`).test(words));
  const secs = duration(text.replace(/(\d+)\s*(?:-|–|to)\s*\d+(?=\s*(?:second|sec|minute|min|hour|hr))/gi, '$1'));
  const heat = sentences(text).find((s) => /\b(low|medium|high|gentle)\b[^.]*\bheat\b|\bheat\b[^.]*\b(low|medium|high)\b|°|\bdegrees\b|\b\d{3} ?[cf]\b|\bpreheat\b/i.test(s));
  return { text, uses, ...(secs && secs <= 12 * 3600 && { timer: { name: uses.length === 1 ? uses[0] : null, secs } }), ...(heat && heat !== text && { heat }), ...(heat === text && { heatIsStep: true }) };
}

/** Throws a message the page can show when there is nothing to cook. */
export function importRecipe(raw, title = '') {
  const lines = String(raw).slice(0, 20_000).split(/\r?\n/).map((l) => l.replace(/^[\s•*▢☐□·–-]+/, '').trim()).filter(Boolean);
  const numbered = /^(?:step\s*)?\d{1,2}\s*[.):]\s+/i;
  let section = null; let name = title.trim(); const items = []; const steps = [];
  lines.forEach((line, i) => {
    const bare = line.replace(/[:#*]+/g, '').trim();
    if (INGREDIENTS.test(bare)) { section = 'items'; return; }
    if (STEPS.test(bare) && !/[.!]$/.test(bare)) { section = 'steps'; return; }
    if (STOP.test(bare)) { section = 'skip'; return; }
    if (section === 'skip') return;
    if (section === 'items') { if (!/:$/.test(line)) items.push(line); return; }
    if (section === 'steps') { if (!/^(?:step\s*)?\d{1,2}[.):]?$/i.test(line)) steps.push(line.replace(numbered, '')); return; }
    // No headings: an amount means an ingredient, a number with a dot means a step.
    if (numbered.test(line)) steps.push(line.replace(numbered, ''));
    else if (QUANTITY.test(line) && line.length < 80 && !/[.!]$/.test(line)) items.push(line);
    else if (i === 0 && line.length < 70 && !/[.!]$/.test(line)) name ||= line;
    else if (items.length) steps.push(line);
  });
  const ingredients = {};
  for (const item of items.slice(0, 40)) {
    const key = ingredientName(item); const line = spellUnits(item);
    if (!key) continue;
    // "Butter" can be listed twice, for the dough and for the pan.
    if (ingredients[key]) ingredients[key].amount += `, and ${line}`; else ingredients[key] = { amount: line, swap: swapFor(key) };
  }
  // One long paragraph is hard to follow by eye, so it becomes one step per sentence.
  const split = steps.flatMap((s) => (s.length > 180 ? sentences(s) : [s])).slice(0, 60);
  if (!split.length) throw new Error('No steps found. Put the word “Steps” on the line above the first one.');
  return { id: `own-${Date.now()}`, own: true, title: (name || 'My recipe').slice(0, 40), ingredients, steps: split.map((s) => toStep(s, Object.keys(ingredients))) };
}
