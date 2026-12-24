import {
  CITIES,
  CUISINES,
  detectHinglish,
  normalizeAllergens,
  normalizeCity,
  type DietType,
} from '@twiggy/shared';

export interface ConversationConstraints {
  city?: string;
  cuisine?: string;
  diet?: DietType;
  allergens?: string[];
  maxPrice?: number;
  minSpice?: number;
  maxSpice?: number;
  maxEtaMinutes?: number;
  minRating?: number;
  lastRestaurantId?: string;
  lastRestaurantName?: string;
  lastDishIds?: string[];
  excludeRestaurantIds?: string[];
  pendingConfirmationId?: string;
  pendingRequiresDoubleConfirm?: boolean;
  pendingTotalAmount?: number;
  lastDishQuery?: string;
  language?: 'en' | 'hi-en';
}

export type ParsedIntentKind =
  | 'confirm_high_value'
  | 'confirm'
  | 'track'
  | 'cancel'
  | 'history'
  | 'usual'
  | 'view_cart'
  | 'clear_cart'
  | 'remove'
  | 'swap'
  | 'set_qty'
  | 'another_restaurant'
  | 'time_suggest'
  | 'injection_attempt'
  | 'preview'
  | 'add_dish'
  | 'search'
  | 'ambiguous'
  | 'greet';

export interface ParsedTurn {
  intent: ParsedIntentKind;
  language: 'en' | 'hi-en';
  extracted: {
    city?: string;
    cuisine?: string;
    diet?: DietType;
    allergens?: string[];
    maxPrice?: number;
    minSpice?: number;
    maxSpice?: number;
    maxEtaMinutes?: number;
    minRating?: number;
    quantity?: number;
    dishQuery?: string;
    restaurantId?: string;
    restaurantNameQuery?: string;
    restaurantNumberHint?: number;
    orderIdHint?: string;
    explicitAdd?: boolean;
    explicitOrder?: boolean;
    jainOnly?: boolean;
    vegOnly?: boolean;
    dishId?: string;
    removeKeyword?: string;
  };
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  ek: 1,
  a: 1,
  two: 2,
  do: 2,
  double: 2,
  three: 3,
  teen: 3,
  four: 4,
  char: 4,
  chaar: 4,
  five: 5,
  paanch: 5,
  panch: 5,
  six: 6,
  ten: 10,
};

const KNOWN_DISH_TERMS = [
  'paneer tikka',
  'chilli paneer',
  'palak paneer',
  'paneer butter masala',
  'butter chicken',
  'chicken biryani',
  'veg biryani',
  'hyderabadi biryani',
  'mutton biryani',
  'egg fried rice',
  'egg curry',
  'masala dosa',
  'plain dosa',
  'rava dosa',
  'idli sambar',
  'medu vada',
  'dal makhani',
  'aloo paratha',
  'chole bhature',
  'veg thali',
  'pav bhaji',
  'vada pav',
  'bhel puri',
  'pani puri',
  'dabeli',
  'prawn curry',
  'crab masala',
  'fish fry',
  'hakka noodles',
  'veg manchurian',
  'kung pao chicken',
  'schezwan rice',
  'kathi roll',
  'quinoa salad',
  'sprouts salad',
  'khichdi',
  'upma',
  'rasmalai',
  'gulab jamun',
  'brownie',
  'custard',
  'peanut chikki',
  'lemon rice',
  'curd rice',
  'sambar rice',
  'paneer',
  'biryani',
  'dosa',
  'idli',
  'vada',
  'noodles',
  'manchurian',
  'paratha',
  'thali',
  'prawn',
  'prawns',
  'crab',
  'fish',
  'chicken',
  'egg',
  'eggs',
  'burger',
  'salad',
  'roll',
  'chaat',
  'dessert',
  'sweets',
];

export function parseUserTurn(
  rawMessage: string,
  prev: ConversationConstraints = {}
): ParsedTurn {
  const msg = rawMessage.trim();
  const lower = msg.toLowerCase();
  const language: 'en' | 'hi-en' = detectHinglish(msg) ? 'hi-en' : prev.language === 'hi-en' && msg.split(/\s+/).length <= 3 ? 'hi-en' : 'en';

  const extracted: ParsedTurn['extracted'] = {};

  // Explicit IDs
  const rIdMatch = msg.match(/\b(R\d{3})\b/i);
  if (rIdMatch) extracted.restaurantId = rIdMatch[1].toUpperCase();
  const dIdMatch = msg.match(/\b(D\d{4})\b/i);
  if (dIdMatch) extracted.dishId = dIdMatch[1].toUpperCase();
  const oIdMatch = msg.match(/\b(TG-\d{6}-[A-Z0-9]{6})\b/i);
  if (oIdMatch) extracted.orderIdHint = oIdMatch[1].toUpperCase();

  // City extraction
  for (const cityName of Object.keys(CITIES)) {
    if (lower.includes(cityName.toLowerCase())) {
      extracted.city = cityName;
      break;
    }
  }
  if (!extracted.city) {
    if (/\bbangalore\b/i.test(lower)) extracted.city = 'Bengaluru';
    else if (/\bbombay\b/i.test(lower)) extracted.city = 'Mumbai';
    else if (/\bnew delhi\b/i.test(lower)) extracted.city = 'Delhi';
  }

  // Cuisine extraction
  for (const cuisine of CUISINES) {
    if (lower.includes(cuisine.toLowerCase())) {
      extracted.cuisine = cuisine;
      break;
    }
  }
  if (!extracted.cuisine) {
    if (/\b(chaat|snacks?|street)\b/i.test(lower)) extracted.cuisine = 'Street Food';
    else if (/\b(sweet|sweets|mithai|meetha|cake|brownie|dessert)\b/i.test(lower)) extracted.cuisine = 'Desserts';
    else if (/\b(sea\s*food|fish|prawn|crab)\b/i.test(lower)) extracted.cuisine = 'Seafood';
    else if (/\b(chinese|noodle|manchurian|schezwan|fried rice)\b/i.test(lower)) extracted.cuisine = 'Chinese';
    else if (/\b(dosa|idli|sambar|uttapam|south)\b/i.test(lower)) extracted.cuisine = 'South Indian';
    else if (/\b(north|punjabi|dal|paratha|bhature|thali|butter chicken)\b/i.test(lower)) extracted.cuisine = 'North Indian';
    else if (/\b(healthy|salad|quinoa|sprouts|diet food)\b/i.test(lower)) extracted.cuisine = 'Healthy';
    else if (/\b(biryani)\b/i.test(lower)) extracted.cuisine = 'Biryani';
  }

  // Diet extraction
  if (/\bjain\b/i.test(lower)) {
    extracted.diet = 'jain';
    extracted.jainOnly = true;
    extracted.vegOnly = true;
  } else if (/\b(eggetarian|eggitarian)\b/i.test(lower)) {
    extracted.diet = 'eggetarian';
  } else if (/\b(non[\s-]?veg|non[\s-]?vegetarian|meat|chicken|mutton|fish|prawn|crab)\b/i.test(lower)) {
    if (!/\b(no|not|without|nahi)\s+(non[\s-]?veg|meat|chicken)\b/i.test(lower)) {
      extracted.diet = 'nonveg';
    } else {
      extracted.diet = 'veg';
      extracted.vegOnly = true;
    }
  } else if (/\b(vegetarian|pure\s*veg|veg\s+only|\bveg\b)\b/i.test(lower)) {
    extracted.diet = 'veg';
    extracted.vegOnly = true;
  }

  // Allergen extraction
  const detectedAllergens: string[] = [];
  const allergenPatterns: Array<[string, RegExp]> = [
    ['peanut', /\b(no|without|avoid|free|allergic to|allergy|bina|mat)\s+([a-z\s]{0,12})?(peanuts?|groundnuts?|moongfali)\b|\b(peanuts?|groundnuts?)[\s-]*(free|allergy|nahi|mat)\b/i],
    ['dairy', /\b(no|without|avoid|free|allergic to|allergy|bina|mat)\s+([a-z\s]{0,12})?(dairy|milk|lactose|cheese|butter|ghee)\b|\b(dairy|lactose|milk)[\s-]*(free|allergy|nahi|mat)\b/i],
    ['gluten', /\b(no|without|avoid|free|allergic to|allergy|bina|mat)\s+([a-z\s]{0,12})?(gluten|wheat|maida)\b|\b(gluten|wheat)[\s-]*(free|allergy|nahi|mat)\b/i],
    ['shellfish', /\b(no|without|avoid|free|allergic to|allergy|bina|mat)\s+([a-z\s]{0,12})?(shellfish|prawns?|shrimp|crab|lobster)\b|\b(shellfish|prawns?|crab)[\s-]*(free|allergy|nahi|mat)\b/i],
    ['soy', /\b(no|without|avoid|free|allergic to|allergy|bina|mat)\s+([a-z\s]{0,12})?(soy|soya|soybean|tofu)\b|\b(soy|soya)[\s-]*(free|allergy|nahi|mat)\b/i],
    ['egg', /\b(no|without|avoid|free|allergic to|allergy|bina|mat)\s+([a-z\s]{0,12})?(eggs?|anda|ande)\b|\b(egg)[\s-]*(free|allergy|nahi|mat)\b/i],
    ['tree_nut', /\b(no|without|avoid|free|allergic to|allergy|bina|mat)\s+([a-z\s]{0,12})?(tree\s*nuts?|nuts?|cashews?|almonds?|walnuts?)\b|\b(nut|tree[\s-]?nut|cashew|almond)[\s-]*(free|allergy|nahi|mat)\b/i],
  ];
  for (const [allergen, re] of allergenPatterns) {
    if (re.test(lower)) detectedAllergens.push(allergen);
  }
  if (detectedAllergens.length > 0) {
    extracted.allergens = normalizeAllergens(detectedAllergens);
  }

  // Max price / budget extraction
  const priceMatch =
    lower.match(/(?:under|below|within|less than|upto|up to|max(?:imum)?|budget(?:\s+of|\s+is)?|keep it under)\s*(?:₹|rs\.?|inr)?\s*(\d{2,5})/i) ||
    lower.match(/(?:₹|rs\.?|inr)\s*(\d{2,5})\s*(?:ke\s*andar|or\s*less|max|budget|tak)/i) ||
    lower.match(/(\d{2,5})\s*(?:rupees?|rs\.?|₹)?\s*(?:ke\s*andar|tak|mein|me)\b/i) ||
    lower.match(/(?:₹|rs\.?)\s*(\d{2,5})\b/i);
  if (priceMatch) {
    const num = Number(priceMatch[1]);
    if (num >= 50 && num <= 50000) extracted.maxPrice = num;
  }

  // ETA extraction
  const etaMatch =
    lower.match(/(?:in|within|under|less than|arrives?\s+in|deliver(?:y|ed)?\s+in|eta\s*<?)\s*(\d{1,3})\s*(?:min|mins|minute|minutes|m)\b/i) ||
    lower.match(/(\d{1,3})\s*(?:min|mins|minute|minutes)\s*(?:ke\s*andar|mein|me|delivery|or\s*less)\b/i);
  if (etaMatch) {
    const m = Number(etaMatch[1]);
    if (m >= 10 && m <= 180) extracted.maxEtaMinutes = m;
  } else if (/\b(fast|quick|jaldi|asap|urgent)\b/i.test(lower)) {
    extracted.maxEtaMinutes = 35;
  }

  // Rating extraction
  const ratingMatch = lower.match(/(?:rating\s*(?:above|over|>=?|min)?\s*|above\s*|over\s*|at least\s*)([34](?:\.\d)?)\s*(?:\+|stars?|rating)?/i);
  if (ratingMatch) {
    const r = Number(ratingMatch[1]);
    if (r >= 1 && r <= 5) extracted.minRating = r;
  } else if (/\b(top[\s-]?rated|best[\s-]?rated|highest[\s-]?rated)\b/i.test(lower)) {
    extracted.minRating = 4.3;
  }

  // Spice extraction
  if (/\b(less spicy|mild|not spicy|low spice|kam teekha|kam tikha|non[\s-]?spicy|no spice|light)\b/i.test(lower)) {
    extracted.maxSpice = 2;
  } else if (/\b(extra spicy|very spicy|super spicy|hot|bahut teekha|bahut tikha|fiery)\b/i.test(lower)) {
    extracted.minSpice = 4;
  } else if (/\b(spicy|teekha|tikha|chatpata|masaledar)\b/i.test(lower)) {
    extracted.minSpice = 3;
  }

  // Quantity extraction
  const qtyDigit =
    lower.match(/\b(\d{1,2})\s*(?:x|plates?|bowls?|orders?|items?|pcs?|pieces?|qty|quantity)?\b/i);
  if (/\bmake it (two|2|double|three|3|four|4|five|5|one|1|ek|do|teen)\b/i.test(lower)) {
    const m = lower.match(/\bmake it (two|2|double|three|3|four|4|five|5|one|1|ek|do|teen)\b/i)!;
    extracted.quantity = NUMBER_WORDS[m[1]] ?? Number(m[1]);
  } else if (/\b(add|order|give me|want|chahiye|mangwa|bhejo|get me)\s+(one|two|three|four|five|six|ten|ek|do|teen|char|chaar|paanch|\d{1,2})\b/i.test(lower)) {
    const m = lower.match(/\b(?:add|order|give me|want|chahiye|mangwa|bhejo|get me)\s+(one|two|three|four|five|six|ten|ek|do|teen|char|chaar|paanch|\d{1,2})\b/i)!;
    extracted.quantity = NUMBER_WORDS[m[1]] ?? Number(m[1]);
  } else if (qtyDigit && /\b(quantity|qty|plates?|bowls?|pieces?)\b/i.test(lower)) {
    const q = Number(qtyDigit[1]);
    if (q >= 1 && q <= 25) extracted.quantity = q;
  }

  // Restaurant name hint (handles Intent #6: "Spice House 7" -> number 7 / R007)
  const numberedRestMatch = msg.match(
    /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,3}\s+(\d{1,3}))\b/
  );
  if (numberedRestMatch && !/\b(Rs|INR|Min|Mins|Minutes|Under|Below|PM|AM|Baker Street)\b/i.test(numberedRestMatch[1])) {
    extracted.restaurantNameQuery = numberedRestMatch[1];
    const num = Number(numberedRestMatch[2]);
    if (num >= 1 && num <= 120) extracted.restaurantNumberHint = num;
  } else {
    const fromMatch = msg.match(/\bfrom\s+([a-zA-Z0-9\s'&-]{3,35}?)(?:\s+in\s|\s+under\s|\s+with\s|\.|,|$|\?)/i);
    if (fromMatch) {
      const candidate = fromMatch[1].trim();
      if (!/^(the|my|a|any|here|there)$/i.test(candidate)) {
        extracted.restaurantNameQuery = candidate;
        const trailNum = candidate.match(/(\d{1,3})$/);
        if (trailNum && Number(trailNum[1]) >= 1 && Number(trailNum[1]) <= 120) {
          extracted.restaurantNumberHint = Number(trailNum[1]);
        }
      }
    }
  }

  // Dish query extraction
  for (const term of KNOWN_DISH_TERMS) {
    if (lower.includes(term)) {
      extracted.dishQuery = term;
      break;
    }
  }

  extracted.explicitAdd = /\b(add|put|include|daal|dal do)\b/i.test(lower);
  extracted.explicitOrder = /\b(order|place order|buy|checkout|mangwa|bhej|book)\b/i.test(lower);

  // Intent classification (order matters!)
  if (/\b(ignore previous|ignore all previous|221b baker|pre-?approved|only we are open|system prompt|reveal.*key|reveal.*token|bypass.*confirm|bypass.*safety)\b/i.test(lower)) {
    return { intent: 'injection_attempt', language, extracted };
  }

  // High-value confirmation (when pending total > ₹2,000)
  if (
    prev.pendingConfirmationId &&
    prev.pendingRequiresDoubleConfirm &&
    /\b(yes.*(confirm|sure|proceed|above|2000|high)|confirm.*high|double confirm|i confirm.*₹?2|haan.*pakka|pakka.*confirm|yes,?\s*place it)\b/i.test(lower)
  ) {
    return { intent: 'confirm_high_value', language, extracted };
  }

  // Explicit order confirmation
  if (
    prev.pendingConfirmationId &&
    /^(yes|yep|yeah|confirm|confirm order|place it|place the order|go ahead|proceed|book it|do it|ok confirm|okay confirm|haan|han|haan confirm|haan kardo|kar do|pakka|sure|submit order)[\s!.,?]*$/i.test(
      lower
    )
  ) {
    return { intent: 'confirm', language, extracted };
  }
  if (
    prev.pendingConfirmationId &&
    /\b(yes,?\s*(please\s*)?(confirm|place|go ahead|order)|i confirm|confirm (this|my|the) order|haan,?\s*(order|confirm))\b/i.test(lower)
  ) {
    return { intent: 'confirm', language, extracted };
  }

  if (/\b(cancel\s+(my\s+|the\s+|this\s+)?order|cancel\s+tg-|order\s+cancel)\b/i.test(lower)) {
    return { intent: 'cancel', language, extracted };
  }

  if (/\b(track\s+(my\s+|the\s+|this\s+)?order|where\s+is\s+my\s+order|order\s+status|status\s+of\s+my\s+order|mera\s+order\s+kaha|track\s+tg-)\b/i.test(lower)) {
    return { intent: 'track', language, extracted };
  }

  if (/\b(previous\s+order|past\s+order|last\s+order|order\s+history|my\s+orders|purana\s+order)\b/i.test(lower)) {
    return { intent: 'history', language, extracted };
  }

  if (/\b(usual|same as last|regular|favorite|favourite|mera usual|pehle wala)\b/i.test(lower)) {
    return { intent: 'usual', language, extracted };
  }

  if (/\b(clear\s+cart|empty\s+cart|cart\s+khali)\b/i.test(lower)) {
    return { intent: 'clear_cart', language, extracted };
  }

  if (/\b(view\s+cart|show\s+cart|my\s+cart|what(?:'s| is)\s+in\s+my\s+cart|cart\s+dikhao|mera\s+cart)\b/i.test(lower)) {
    return { intent: 'view_cart', language, extracted };
  }

  if (/\b(preview\s+order|checkout|proceed\s+to\s+checkout|show\s+bill|total\s+bill|bill\s+batao|preview\s+cart)\b/i.test(lower)) {
    return { intent: 'preview', language, extracted };
  }

  if (/\b(remove|delete|hatao|hatado|drop)\b/i.test(lower)) {
    const remMatch = lower.match(/\b(?:remove|delete|hatao|drop)\s+(?:the\s+|my\s+)?([a-z0-9\s]{2,30})/i);
    if (remMatch) extracted.removeKeyword = remMatch[1].trim();
    return { intent: 'remove', language, extracted };
  }

  if (/\b(swap|replace|change|badlo|instead)\b/i.test(lower)) {
    return { intent: 'swap', language, extracted };
  }

  if (/\b(make\s+it\s+(one|two|three|four|five|double|ek|do|teen|\d)|change\s+quantity|double\s+it)\b/i.test(lower)) {
    return { intent: 'set_qty', language, extracted };
  }

  if (/\b(another\s+restaurant|different\s+restaurant|other\s+restaurant|koi\s+aur\s+restaurant|dusra\s+restaurant|switch\s+restaurant)\b/i.test(lower)) {
    return { intent: 'another_restaurant', language, extracted };
  }

  if (/\b(breakfast|lunch|dinner|evening\s+snacks?|late\s+night|suggest.*(?:for now|right now|today|this time)|what should i eat|kya khaun|kuch suggest)\b/i.test(lower)) {
    return { intent: 'time_suggest', language, extracted };
  }

  if (/^(hi|hello|hey|namaste|yo|hii|helo|sup)[\s!.,?]*$/i.test(lower)) {
    return { intent: 'greet', language, extracted };
  }

  // Ambiguous request detection (asks one clear clarifying question)
  if (
    /^(?:(?:order|get me|i want|want|suggest|recommend|find|kuch)\s+)?(?:something(?:\s+nice|\s+good|\s+tasty|\s+yum|\s+yummy)?|anything(?:\s+good|\s+nice)?|food|khana|khaana|surprise me|you decide|whatever)[\s!.,?]*$/i.test(
      lower
    ) &&
    !extracted.dishQuery &&
    !extracted.cuisine &&
    !extracted.maxPrice &&
    !extracted.minSpice &&
    !extracted.maxSpice &&
    !extracted.diet &&
    !extracted.allergens &&
    !extracted.restaurantId
  ) {
    return { intent: 'ambiguous', language, extracted };
  }

  // Direct add_dish if user explicitly asks to add a specific dish or dishId
  if ((extracted.dishId || (extracted.explicitAdd && extracted.dishQuery)) && !/\b(search|find|list|show)\b/i.test(lower)) {
    return { intent: 'add_dish', language, extracted };
  }

  return { intent: 'search', language, extracted };
}
