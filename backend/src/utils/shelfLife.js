// How many days a raw product usually keeps in a restaurant kitchen (fresh things in the fridge, dry ones closed), by its name.
// A careful guide, not a promise: the date on the packet always wins, and the admin can set other days on the ingredient.
// Chicken, fish, prawns, mutton and eggs follow the FoodSafety.gov chart (1-2, 1-2, 3-5 days, 3-5 weeks); paneer about 6 days in Indian studies.
// The first line that fits counts, so the narrow names come first (chilli powder before chilli, coconut milk before milk).
const USUAL = [
  [180, 'powder|masala|haldi|ajwain|amchur|asafoetida|hing|bay leaf|pepper|salt|cardamom|elaichi|cinnamon|cloves?|cumin|jeera|coriander seeds?|mustard seeds?|fennel|saunf|fenugreek seeds?|poppy|sesame|basil seeds?|dry red chilli|saffron|kesar|kasuri|italian herbs|oregano|kokum|yeast|tea|coffee|baking'],
  [3, 'coconut milk|mango pulp|puree'],
  [60, 'tamarind|jaggery|dry coconut|peanuts?|cashew|kaju|almonds?|badam|raisins?|pista|walnuts?|dark chocolate|chocolate bar|ice cream|frozen'],
  [30, 'sauce|ketchup|mayo|mayonnaise|olives|pickle|jam|syrup|rose water'],
  [2, 'chicken|fish|surmai|rohu|pomfret|prawns?|shrimps?|crab|squid|keema|mince'],
  [3, 'mutton|lamb|goat'],
  [21, 'eggs?'],
  [5, 'paneer|tofu|curd|dahi|yogh?urt'],
  [2, 'milk|doodh|khoya|mawa'],
  [3, 'cream|malai|bread|pav|buns?|pizza base'],
  [180, 'ghee|oil|vinegar|soda water|cold drink'],
  [30, 'butter'],
  [10, 'cheese'],
  [15, 'papdi|puri|sev|farsan|puffed rice'],
  [3, 'coriander|mint|pudina|basil|curry leaves|lettuce|spinach|palak|methi|fenugreek leaves|spring onion|mushrooms?|sprouts'],
  [3, 'watermelon|sweet corn|corn cobs?|green peas'],
  [4, 'okra|bhindi|beans|drumstick|brinjal|cucumber|bananas?|raw banana|tomato(es)?|cauliflower|gobi|broccoli'],
  [7, 'capsicum|green chilli|chilli|cabbage|carrots?|beetroot|apples?|mango|pineapple|grapes'],
  [14, 'lemons?|oranges?|pomegranate|ginger|fresh coconut|pumpkin|lauki|radish'],
  [21, 'onions?|potato(es)?|sweet potato|yam|garlic'],
  [90, 'atta|maida|besan|suji|rava|flour|cornflour|broken wheat|dalia|poha|noodles|pasta|vermicelli'],
  [180, 'rice|dal|chickpeas|chole|chana|rajma|moong|urad|toor|moth|sugar|soya'],
].map(([days, names]) => [days, new RegExp(`\\b(${names})\\b`, 'i')]);
// These words mean something else inside a longer name.
const EXACT = { 'surti papdi': 4, 'moth beans': 180, 'falooda sev': 90, 'peanut butter': 60, 'sweet potato': 14, 'cooking cream': 5, 'milk powder': 180 };

// null = not known, so no date is worked out.
const usualDays = (name) => EXACT[String(name).trim().toLowerCase()] ?? USUAL.find(([, re]) => re.test(name))?.[0] ?? null;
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

module.exports = { usualDays, shelfOf, freshUntil, inKitchen };
