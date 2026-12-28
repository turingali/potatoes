import type { FoodSprite } from './food-sprites';

/**
 * Which sprite an ingredient gets, from whole words in its name (English and common Hindi
 * names). The first match wins, so specific foods come before general ones: "coconut milk"
 * before "milk", "peanut butter" before "butter", "chicken stock" before "chicken".
 */
export const RULES: [FoodSprite, string][] = [
  // Things named after another food
  ['stock', 'stock|broth|bouillon|soup'],
  ['vinegar', 'vinegar|sirka'],
  ['soysauce', '(soy|soya|fish|oyster|worcestershire|teriyaki|hoisin) sauce|tamari'],
  ['ketchup', 'ketchup|sriracha|(hot|chill?i|tomato|pizza|pasta|schezwan) sauce|passata|marinara|salsa'],
  ['coconut', 'coconuts?|nariyal'],
  ['oil', '.*\\boil|oil spray|cooking spray'],
  ['nuts', '(peanut|almond|cashew|nut) butter|peanuts?|almonds?|cashews?|walnuts?|pistachios?|pecans?|hazelnuts?|nuts?|badam|kaju|moongphali'],
  ['flour', '.*\\bflour|cornstarch|corn ?flour|atta|maida|besan|semolina|suji|sooji|rava|baking (powder|soda)|yeast|bread ?crumbs?|panko'],
  ['turmeric', 'turmeric|haldi|curry powder|mustard'],
  ['cinnamon', 'cinnamon|dalchini'],
  ['spice', '.*\\b(powder|masala|seasoning|spices?)|paprika|cayenne|cumin|jeera|cardamom|elaichi|cloves? powder|nutmeg|saffron|kesar|garam|(chill?i|pepper|red pepper) flakes|sumac|zaatar|gochugaru|coriander seeds?|fennel|saunf|ajwain|hing|asafoetida|sesame|til|(mustard|chia|flax|poppy) seeds?'],
  ['cheese', '.*\\bcheese|cheddar|mozzarella|parmesan|feta|ricotta|gouda|halloumi|mascarpone|parmigiano|pecorino'],
  ['yogurt', '.*\\b(yogh?urt|curd|dahi|cream|raita|labneh|mayo|mayonnaise)|tahini'],
  ['berries', 'blueberr(y|ies)|blackberr(y|ies)|mixed berries|berries|grapes?|raisins?|kishmish|currants?|cranberr(y|ies)|cherr(y|ies)'],
  ['lemon', 'lemons?|nimbu|lemon juice|lemongrass'],
  ['lime', 'limes?'],
  ['orange', 'oranges?|clementines?|mandarins?|tangerines?|santra|peach(es)?|apricots?|pumpkin|kaddu|butternut squash|squash'],
  ['pasta', 'pasta|penne|macaroni|rigatoni|fusilli|lasagn[ae]|ziti'],
  ['noodles', '.*\\bnoodles?|ramen|spaghetti|udon|soba|vermicelli|linguine|fettuccine|maggi'],
  ['roti', 'roti|rotis|chapatis?|naans?|tortillas?|pita|parathas?|wraps?|flatbreads?|pancakes?|dosa'],
  ['bread', '.*\\bbread|buns?|toast|baguette|brioche|bagels?|sourdough|pav|rolls?|croutons?'],
  // Vegetables
  ['sweetpotato', 'sweet potato(es)?|yams?|shakarkandi|beetroots?|beets?'],
  ['potato', 'potato(es)?|aloo'],
  ['springonion', 'spring onions?|scallions?|green onions?|chives?|leeks?|asparagus'],
  ['onion', 'onions?|shallots?|pyaa?z'],
  ['garlic', 'garlic|lehsun|lahsun'],
  ['ginger', 'ginger|adrak|galangal'],
  ['pepper', '(black|white|ground|crushed|cracked) pepper|peppercorns?|kali mirch'],
  ['bellpepper', 'bell peppers?|capsicums?|shimla mirch|(red|yellow|green|orange|sweet) peppers?'],
  ['greenchilli', '(green|thai) chill?i(es|s)?|(green|thai) chil[ei]s?|jalape[nñ]os?|serranos?|hari mirch'],
  ['chilli', 'chill?i(es|s)?|chil[ei]s?|lal mirch|mirch|gochujang|harissa'],
  ['tomato', 'tomato(es)?|tamatar'],
  ['carrot', 'carrots?|gajar'],
  ['corn', '(sweet ?|baby )?corn|maize|makk?i|bhutta|popcorn'],
  ['broccoli', 'broccoli'],
  ['cauliflower', 'cauliflowers?|gobh?i'],
  ['cucumber', 'cucumbers?|zucchinis?|courgettes?|kheera|gherkins?|pickles?|lauki|okra|bhindi'],
  ['eggplant', 'eggplants?|aubergines?|brinjals?|baingan'],
  ['mushroom', 'mushrooms?|shiitake|portobello'],
  ['avocado', 'avocados?|guacamole'],
  ['cabbage', 'cabbages?|patta gobh?i|lettuce|brussels sprouts?'],
  ['leafy', 'spinach|palak|kale|bok choy|pak choi|chard|celery|arugula|rocket|greens|saag|salad'],
  ['herbs', 'coriander|cilantro|dhania|parsley|mint|pudina|basil|tulsi|thyme|rosemary|oregano|dill|sage|methi|fenugreek|curry (leaf|leaves)|bay (leaf|leaves)|herbs?|kasuri methi'],
  ['peas', 'peas?|matar|edamame|green beans?|french beans?|snow peas?'],
  ['chickpeas', 'chick ?peas?|chana|chole|garbanzos?|hummus|soy(a)? chunks?'],
  ['lentils', 'lentils?|dal|daal|dhal|moong|masoor|toor|urad'],
  ['beans', '.*\\bbeans?|rajma|lobia'],
  // Fruit
  ['banana', 'bananas?|kela|plantains?'],
  ['pineapple', 'pineapples?|ananas'],
  ['mango', 'mango(es)?|aam|papaya'],
  ['strawberry', 'strawberr(y|ies)|raspberr(y|ies)'],
  ['apple', 'apples?|pears?|pomegranates?|plums?'],
  ['nuts', 'dates?|khajoor|dry fruits?'],
  // Protein
  ['egg', 'eggs?|egg (whites?|yolks?)|anda'],
  ['bacon', 'bacon|ham|prosciutto|pancetta'],
  ['chicken', 'chicken|turkey|murgh?|duck'],
  ['shrimp', 'shrimps?|prawns?|jhinga|lobster|crab'],
  ['fish', 'fish|salmon|tuna|cod|tilapia|machh?li|sardines?|anchov(y|ies)|mackerel'],
  ['meat', 'beef|mutton|lamb|goat|keema|mince|steak|pork|meat|sausages?|chorizo|gosht|meatballs?|pepperoni|salami'],
  ['paneer', 'paneer|tofu|tempeh'],
  // Dairy, grains, cupboard
  ['butter', 'butter|ghee|margarine'],
  ['chocolate', 'chocolate|cocoa|cacao|nutella'],
  ['milk', 'milk|doodh|buttermilk|chaas'],
  ['rice', 'rice|chawal|basmati|poha|quinoa|couscous|bulgur|millet'],
  ['oats', 'oats?|oatmeal|granola|muesli|barley|dalia'],
  ['honey', 'honey|shahad|syrup|jam|jelly|molasses|agave'],
  ['sugar', 'sugar|jaggery|gur|stevia|sweetener|cheeni'],
  ['salt', 'salt|namak|msg'],
  ['pepper', 'pepper'],
  ['garlic', 'cloves?'],
  ['wine', 'wine|beer|rum|vodka|brandy|mirin|sake'],
  ['coffee', 'coffee|espresso'],
  ['tea', 'tea|chai|matcha'],
  ['ice', 'ice( cubes?)?'],
  ['water', 'water|paani|juice'],
];

const COMPILED = RULES.map(([sprite, words]) => [sprite, new RegExp(`\\b(?:${words})(?![a-z])`)] as const);

/** Unknown foods get a mixing bowl. */
export function ingredientSprite(name: string): FoodSprite {
  const n = name.toLowerCase();
  return COMPILED.find(([, re]) => re.test(n))?.[0] ?? 'bowl';
}

/** The food mentioned first in a lowercase name, or undefined if none is known. */
export function firstFood(name: string): FoodSprite | undefined {
  let first: { sprite: FoodSprite; at: number } | undefined;
  for (const [sprite, re] of COMPILED) {
    const at = name.search(re);
    if (at >= 0 && (!first || at < first.at)) first = { sprite, at };
  }
  return first?.sprite;
}

export const RULE_SPRITES = RULES.map(([sprite]) => sprite);
