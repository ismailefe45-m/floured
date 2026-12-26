import assert from 'node:assert/strict';
import test from 'node:test';
import { importRecipe, ingredientName, spellUnits } from '../public/import.js';
import { createKitchen } from '../public/kitchen.js';

test('ingredient names', () => {
  for (const [line, name] of [['2 large eggs, beaten', 'egg'], ['200g plain flour', 'flour'], ['1 1/2 cups all-purpose flour', 'flour'], ['½ cup unsalted butter, melted', 'butter'], ['3 cloves garlic, minced', 'garlic'], ['1 (14 oz) can chopped tomatoes', 'tomato'], ['2-3 tbsp olive oil', 'olive oil'], ['Salt to taste', 'salt'], ['1 tsp baking powder', 'baking powder'], ['250 g cherry tomatoes', 'cherry tomato'], ['a pinch of salt', 'salt'], ['100 g strawberries', 'strawberry'], ['1 cup lentils', 'lentil']]) assert.equal(ingredientName(line), name, line);
});

const SITE = `Banana bread
Prep time: 10 minutes

Ingredients
For the batter:
▢ 3 ripe bananas, mashed
▢ 1/3 cup melted butter
▢ 2 large eggs
▢ 1 1/2 cups all-purpose flour

Instructions
1. Preheat the oven to 350°F.
2. Mix the bananas and butter. Stir in the eggs and flour.
Step 3
Bake for 50 to 60 minutes.
Notes
Freezes well for 3 months.`;

test('a recipe copied from a site', () => {
  const r = importRecipe(SITE);
  assert.equal(r.title, 'Banana bread');
  assert.deepEqual(Object.keys(r.ingredients), ['banana', 'butter', 'egg', 'flour']);
  assert.deepEqual(r.steps.map((s) => s.text), ['Preheat the oven to 350°F.', 'Mix the bananas and butter. Stir in the eggs and flour.', 'Bake for 50 to 60 minutes.']);
  // The early end of a range: checking too soon is safe, too late is not.
  assert.equal(r.steps[2].timer.secs, 3000);
  const k = createKitchen(r);
  assert.match(k.hear('How many eggs do I need?').text, /2 large eggs/); assert.match(k.hear("I don't have butter").text, /oil/);
  assert.match(k.hear('I have no bananas, what can I use instead?').text, /do not know a swap/); assert.match(k.hear('How hot?').text, /350/);
});

test('no headings, one paragraph, and nothing useful', () => {
  const plain = importRecipe('Rice\n1 cup rice\n2 cups water\n1. Boil the water.\n2. Add the rice and simmer for 12 minutes on low heat.');
  assert.deepEqual([Object.keys(plain.ingredients).length, plain.steps.length, plain.steps[1].timer.secs], [2, 2, 720]);
  const long = importRecipe(`Ingredients\n2 eggs\nMethod\n${'Whisk the eggs well in a wide bowl until they are pale. Pour them into a warm pan with 1.5 tablespoons of oil. Stir slowly for 2 minutes. Take them off the heat while they are still a little wet, then serve.'}`);
  assert.equal(long.steps.length, 4); assert.match(long.steps[1].text, /1\.5 tablespoons/);
  assert.throws(() => importRecipe('hello'), /No steps/);
});

test('part of a name is enough, unless it is unclear', () => {
  const k = createKitchen(importRecipe('Ingredients\n250 g cherry tomatoes\n1 tbsp olive oil\n1 tbsp sesame oil\nSteps\nMix.'));
  assert.match(k.hear('How many tomatoes?').text, /250 grams cherry/); assert.equal(k.hear('How much oil?').text, 'Which ingredient?');
});

test('short units are written out for the avatar', () => {
  for (const [a, b] of [['2 tbsp butter', '2 tablespoons butter'], ['1 tsp cumin', '1 teaspoon cumin'], ['200g flour', '200 grams flour'], ['1.5 l water', '1.5 litres water'], ['11 g salt', '11 grams salt'], ['½ tsp salt', '½ teaspoon salt'], ['2 large eggs', '2 large eggs'], ['1/2 tsp salt', '1/2 teaspoon salt'], ['1 1/2 tsp salt', '1 1/2 teaspoons salt'], ['2-3 tbsp oil', '2-3 tablespoons oil'], ['1 leek', '1 leek']]) assert.equal(spellUnits(a), b, a);
});
