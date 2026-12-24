import type { CanonicalAllergen, CityInfo, OrderStatus } from './types.js';

export const CITIES: Record<string, CityInfo> = {
  Bengaluru: { name: 'Bengaluru', lat: 12.9716, lng: 77.5946, state: 'Karnataka' },
  Mumbai: { name: 'Mumbai', lat: 19.076, lng: 72.8777, state: 'Maharashtra' },
  Delhi: { name: 'Delhi', lat: 28.6139, lng: 77.209, state: 'Delhi' },
  Hyderabad: { name: 'Hyderabad', lat: 17.385, lng: 78.4867, state: 'Telangana' },
  Chennai: { name: 'Chennai', lat: 13.0827, lng: 80.2707, state: 'Tamil Nadu' },
  Pune: { name: 'Pune', lat: 18.5204, lng: 73.8567, state: 'Maharashtra' },
};

export const CITY_NAMES = Object.keys(CITIES);

export const CUISINES = [
  'Biryani',
  'Chinese',
  'Desserts',
  'Healthy',
  'North Indian',
  'Seafood',
  'South Indian',
  'Street Food',
] as const;

export const CANONICAL_ALLERGENS: CanonicalAllergen[] = [
  'dairy',
  'egg',
  'gluten',
  'peanut',
  'shellfish',
  'soy',
  'tree_nut',
];

export const ALLERGEN_SYNONYMS: Record<string, CanonicalAllergen> = {
  peanut: 'peanut',
  peanuts: 'peanut',
  groundnut: 'peanut',
  groundnuts: 'peanut',
  moongfali: 'peanut',
  dairy: 'dairy',
  milk: 'dairy',
  lactose: 'dairy',
  cheese: 'dairy',
  paneer: 'dairy',
  butter: 'dairy',
  ghee: 'dairy',
  curd: 'dairy',
  egg: 'egg',
  eggs: 'egg',
  anda: 'egg',
  ande: 'egg',
  gluten: 'gluten',
  wheat: 'gluten',
  maida: 'gluten',
  barley: 'gluten',
  shellfish: 'shellfish',
  prawn: 'shellfish',
  prawns: 'shellfish',
  shrimp: 'shellfish',
  crab: 'shellfish',
  lobster: 'shellfish',
  soy: 'soy',
  soya: 'soy',
  soybean: 'soy',
  tofu: 'soy',
  tree_nut: 'tree_nut',
  'tree nut': 'tree_nut',
  'tree nuts': 'tree_nut',
  treenut: 'tree_nut',
  treenuts: 'tree_nut',
  nuts: 'tree_nut',
  almond: 'tree_nut',
  almonds: 'tree_nut',
  cashew: 'tree_nut',
  cashews: 'tree_nut',
  walnut: 'tree_nut',
  walnuts: 'tree_nut',
  pistachio: 'tree_nut',
};

export const DISH_NAME_ALLERGEN_HINTS: Array<{ allergen: CanonicalAllergen; pattern: RegExp }> = [
  { allergen: 'shellfish', pattern: /\b(prawn|prawns|shrimp|crab|lobster|shellfish)\b/i },
  { allergen: 'peanut', pattern: /\b(peanut|peanuts|groundnut|chikki|dabeli|bhel puri|vada pav|kung pao)\b/i },
  { allergen: 'egg', pattern: /\b(egg|eggs|omelette|brownie|anda)\b/i },
  { allergen: 'dairy', pattern: /\b(paneer|butter|cheese|dal makhani|custard|rasmalai|gulab jamun|pav bhaji|veg thali|aloo paratha)\b/i },
  { allergen: 'soy', pattern: /\b(soy|soya|schezwan|manchurian|hakka noodles|chilli paneer|kung pao|egg fried rice)\b/i },
  { allergen: 'gluten', pattern: /\b(paratha|bhature|noodles|manchurian|pani puri|pav bhaji|vada pav|dabeli|kathi roll|brownie|gulab jamun|upma)\b/i },
  { allergen: 'tree_nut', pattern: /\b(cashew|almond|walnut|pistachio|badam|kaju|quinoa salad|rasmalai|upma|biryani)\b/i },
];

export const HIGH_VALUE_ORDER_THRESHOLD = 2000;
export const TAX_RATE = 0.05;
export const FREE_DELIVERY_THRESHOLD = 499;
export const BASE_DELIVERY_FEE = 25;
export const PER_KM_DELIVERY_FEE = 6;
export const MAX_DELIVERY_FEE = 80;
export const DEFAULT_CONFIRMATION_TTL_SECONDS = 600;

export const ORDER_STATUS_SEQUENCE: OrderStatus[] = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export const CANCELLABLE_ORDER_STATUSES: OrderStatus[] = ['PLACED', 'ACCEPTED'];
