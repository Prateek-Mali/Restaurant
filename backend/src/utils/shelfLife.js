// How many days a raw product usually keeps in a restaurant kitchen (fresh things in the fridge, dry ones closed), by its name.
// Where each number comes from, shown to the admin. Of a published range the shorter part is used: a kitchen fridge is opened all day.
// The date on the packet always wins, and the admin can set other days on the ingredient.
const GOV = 'Indian government storage list (WDRA)'; // wdra.gov.in "shelf life as on 28.10.26", conventional storage, first period
const STUDY = 'Indian dairy studies'; // paneer 5-6 days in the fridge, curd 7.3, khoya up to 10 at 5 degrees
const CHART = 'food safety charts'; // university charts made from the USDA FoodKeeper: Nebraska, Virginia Tech FN 348-960, NDSU FN579, Ohio HYG-5401/5403, Kansas MF3131, Washington WSDA
const GUESS = 'our careful guess'; // nothing published was found, or it does not fit India
// The first line that fits counts, so the narrow names come first (chilli powder before chilli, coconut milk before milk).
const USUAL = [
  [90, 'milk powder', GOV],
  [365, 'baking|cocoa|dark chocolate|chocolate bar|vinegar|cinnamon', CHART],
  [365, 'cloves?', GOV],
  [90, 'cardamom|elaichi|saffron|kesar|amchur|tea|coffee|jaggery|cashew|kaju|almonds?|badam|raisins?|walnuts?|ghee', GOV],
  [30, 'soy sauce', CHART],
  [180, 'cornflour|corn flour|pepper|bay leaf|asafoetida|hing|ajwain|cumin|jeera|coriander seeds?|mustard seeds?|fennel|saunf|fenugreek seeds?|poppy|sesame|curry powder|dry coconut|copra|peanuts?|tamarind', GOV],
  [180, 'powder|masala|haldi|dry red chilli|kasuri|italian herbs|oregano', CHART],
  [180, 'salt|basil seeds?|kokum|yeast|soda water|cold drink', GUESS],
  [5, 'coconut milk', GUESS],
  [5, 'mango pulp|puree', CHART],
  [60, 'ice cream|mayo|mayonnaise|peanut butter', CHART],
  [90, 'frozen|pista', GUESS],
  [30, 'sauce|ketchup|olives|pickle', CHART],
  [180, 'syrup|jam', CHART],
  [30, 'rose water', GUESS],
  [2, 'chicken|fish|surmai|rohu|pomfret|prawns?|shrimps?|crab|squid|keema|mince', CHART],
  [3, 'mutton|lamb|goat', CHART],
  [21, 'eggs?', CHART],
  [6, 'paneer', STUDY],
  [7, 'curd|dahi|yogh?urt|khoya|mawa', STUDY],
  [5, 'tofu', GUESS],
  [90, 'olive oil', CHART],
  [180, 'oil', GOV],
  [30, 'butter', CHART],
  [10, 'feta', GUESS],
  [10, 'cheese', CHART],
  [3, 'cream|malai|bread|pav|buns?|pizza base', CHART],
  [2, 'milk|doodh', GUESS], // charts say 5 to 7, but Indian pouch milk is dated about 2
  [15, 'papdi|puri|sev|farsan|puffed rice', GUESS],
  [7, 'spring onion', CHART],
  [4, 'spinach|palak|methi|fenugreek leaves|mushrooms?|green peas|beans|cauliflower|gobi', CHART],
  [3, 'coriander|mint|pudina|basil|curry leaves|sprouts', GUESS],
  [5, 'lettuce|brinjal|cucumber|tomato(es)?|pineapple|lauki', CHART],
  [2, 'sweet corn|corn cobs?', CHART],
  [3, 'raw banana', GUESS],
  [3, 'okra|bhindi|bananas?', CHART],
  [6, 'drumstick', 'a storage study'],
  [4, 'broccoli', GUESS],
  [5, 'mango', GUESS],
  [7, 'capsicum|green chilli|chilli|watermelon|grapes', CHART],
  [10, 'cabbage|sweet potato', CHART],
  [14, 'carrots?|beetroot|oranges?|lemons?|pumpkin|radish', CHART],
  [14, 'pomegranate|fresh coconut', GUESS],
  [21, 'ginger|yam', GUESS],
  [21, 'apples?|onions?|potato(es)?', CHART],
  [30, 'garlic', CHART],
  [90, 'atta|maida|besan|suji|rava|flour', GOV],
  [180, 'noodles', CHART],
  [365, 'pasta', CHART],
  [90, 'broken wheat|dalia|poha|vermicelli', GUESS],
  [180, 'rice|dal|chickpeas|chole|chana|rajma|moong|urad|toor|moth|sugar|soya', GOV],
].map(([days, names, from]) => ({ days, from, re: new RegExp(`\\b(${names})\\b`, 'i') }));
// These words mean something else inside a longer name.
const EXACT = { 'surti papdi': { days: 4, from: CHART }, 'moth beans': { days: 180, from: GOV }, 'falooda sev': { days: 90, from: GUESS }, 'peanut butter': { days: 60, from: CHART } };

// { days, from }, or undefined = not known, so no date is worked out.
const usual = (name) => EXACT[String(name).trim().toLowerCase()] ?? USUAL.find(({ re }) => re.test(name));
const usualDays = (name) => usual(name)?.days ?? null;
// 0 = does not expire.
const shelfOf = (i) => i.shelfDays ?? usualDays(i.name);

const today = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10); // India time
// The use-before day of goods that came today: YYYY-MM-DD, or '' when it is not known or never.
const freshUntil = (i) => (shelfOf(i) ? new Date(Date.parse(today()) + shelfOf(i) * 86400000).toISOString().slice(0, 10) : '');

// The old goods are used first, so what is left is the newest deliveries (batches). What they do not cover is older stock, dated by useBy.
function inKitchen(i) {
  let left = i.stock;
  const dates = [];
  for (const b of [...(i.batches || [])].reverse()) {
    if (left <= 0.0005) break;
    dates.push(b.useBy);
    left -= b.qty;
  }
  const older = left > 0.0005;
  if (older) dates.push(i.useBy);
  return { older, soonest: dates.filter(Boolean).sort()[0] || '' };
}

module.exports = { usual, usualDays, shelfOf, freshUntil, inKitchen };
