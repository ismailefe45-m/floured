// Amounts, heat and swaps live here as data, so every answer the avatar signs
// can be read and checked. Nothing is made up at run time.

export const RECIPES = [
  {
    id: 'pancakes', title: 'Pancakes', serves: 'Makes 8',
    ingredients: {
      flour: { amount: '200 grams of flour', swap: 'Use oat flour, the same amount. The pancakes will be softer.' },
      'baking powder': { amount: '2 teaspoons of baking powder', swap: 'Use half a teaspoon of baking soda and a tablespoon of lemon juice.' },
      sugar: { amount: '1 tablespoon of sugar', swap: 'Use 1 tablespoon of honey.' },
      salt: { amount: 'a pinch of salt', swap: 'Leave it out.' },
      egg: { amount: '1 egg', swap: 'Use half a mashed banana.' },
      milk: { amount: '300 millilitres of milk', swap: 'Use oat milk, the same amount.' },
      butter: { amount: '30 grams of melted butter', swap: 'Use 2 tablespoons of vegetable oil.' },
    },
    steps: [
      { text: 'Mix the flour, baking powder, sugar and salt in a big bowl.', uses: ['flour', 'baking powder', 'sugar', 'salt'] },
      { text: 'Add the egg, milk and melted butter. Stir until just mixed. Lumps are fine.', uses: ['egg', 'milk', 'butter'] },
      { text: 'Let the batter rest for 10 minutes.', timer: { name: 'batter', secs: 600 } },
      { text: 'Heat a pan. Pour in a small ladle of batter for each pancake.', heat: 'Medium heat. A drop of water should sizzle.' },
      { text: 'Flip when you see bubbles on top, after about 2 minutes.', timer: { name: 'pancake', secs: 120 }, heat: 'Medium heat. Turn it down if they brown too fast.' },
      { text: 'Cook the other side for 1 minute, then serve.', timer: { name: 'pancake', secs: 60 }, heat: 'Medium heat.' },
    ],
  },
  {
    id: 'pasta', title: 'Tomato pasta', serves: 'For 2',
    ingredients: {
      pasta: { amount: '200 grams of pasta', swap: 'Use rice noodles. Follow the time on their packet.' },
      'olive oil': { amount: '2 tablespoons of olive oil', swap: 'Use butter, the same amount.' },
      garlic: { amount: '2 cloves of garlic', swap: 'Use half a teaspoon of garlic powder.' },
      tomato: { amount: '1 can of chopped tomatoes, 400 grams', swap: 'Use 5 ripe tomatoes, chopped.' },
      salt: { amount: '1 tablespoon of salt for the water', swap: 'Use a stock cube in the water.' },
      basil: { amount: 'a handful of basil', swap: 'Use 1 teaspoon of dried oregano.' },
      cheese: { amount: '30 grams of grated cheese', swap: 'Use toasted breadcrumbs.' },
    },
    steps: [
      { text: 'Bring a large pot of water to a boil. Add the salt.', uses: ['salt'], heat: 'High heat, until the water boils.' },
      { text: 'Slice the garlic. Warm it in the olive oil for 1 minute.', uses: ['garlic', 'olive oil'], timer: { name: 'garlic', secs: 60 }, heat: 'Low heat. Garlic burns quickly.' },
      { text: 'Add the tomatoes and simmer for 15 minutes.', uses: ['tomato'], timer: { name: 'sauce', secs: 900 }, heat: 'Medium-low heat. Small bubbles, not a boil.' },
      { text: 'Cook the pasta for 10 minutes.', uses: ['pasta'], timer: { name: 'pasta', secs: 600 }, heat: 'High heat. Keep the water boiling.' },
      { text: 'Drain the pasta and stir it into the sauce.' },
      { text: 'Top with basil and cheese, then serve.', uses: ['basil', 'cheese'] },
    ],
  },
];
