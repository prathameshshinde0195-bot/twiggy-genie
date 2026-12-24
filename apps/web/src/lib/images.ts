/**
 * Deterministic Food Photography & Fallback Image Mapper
 *
 * Maps real dataset dish names, restaurant cuisines, and banners to our 12 locally
 * stored royalty-free editorial food photographs under /images/. Zero external URLs.
 * Never mutates dish names or metadata.
 */

export const HERO_BANNER_IMAGE = '/images/banners/hero-spread.jpg';
export const FALLBACK_FOOD_IMAGE = '/images/dishes/indian-thali.jpg';

export const CUISINE_IMAGE_MAP: Record<string, string> = {
  Biryani: '/images/dishes/veg-biryani.jpg',
  Chinese: '/images/dishes/hakka-noodles.jpg',
  Desserts: '/images/dishes/desserts-royal.jpg',
  Healthy: '/images/dishes/healthy-bowl.jpg',
  'North Indian': '/images/dishes/indian-thali.jpg',
  Seafood: '/images/dishes/prawn-curry.jpg',
  'South Indian': '/images/dishes/masala-dosa.jpg',
  'Street Food': '/images/dishes/pav-bhaji.jpg',
};

export const RESTAURANT_IMAGE_POOL: Record<string, string[]> = {
  Biryani: ['/images/dishes/chicken-biryani.jpg', '/images/dishes/veg-biryani.jpg'],
  Chinese: ['/images/dishes/hakka-noodles.jpg'],
  Desserts: ['/images/dishes/desserts-royal.jpg', '/images/dishes/brownie.jpg'],
  Healthy: ['/images/dishes/healthy-bowl.jpg', '/images/dishes/idli-sambar.jpg'],
  'North Indian': ['/images/dishes/paneer-butter-masala.jpg', '/images/dishes/indian-thali.jpg'],
  Seafood: ['/images/dishes/prawn-curry.jpg'],
  'South Indian': ['/images/dishes/masala-dosa.jpg', '/images/dishes/idli-sambar.jpg'],
  'Street Food': ['/images/dishes/pav-bhaji.jpg', '/images/dishes/indian-thali.jpg'],
};

const DISH_KEYWORD_MAP: Array<{ pattern: RegExp; src: string }> = [
  { pattern: /\b(paneer butter masala|kadai paneer|palak paneer|dal makhani|dal tadka)\b/i, src: '/images/dishes/paneer-butter-masala.jpg' },
  { pattern: /\b(butter chicken|chettinad chicken|rogan josh|chicken kathi)\b/i, src: '/images/dishes/chicken-biryani.jpg' },
  { pattern: /\b(chole bhature|aloo paratha)\b/i, src: '/images/dishes/indian-thali.jpg' },
  { pattern: /\b(chicken biryani|mutton biryani|hyderabadi|egg biryani)\b/i, src: '/images/dishes/chicken-biryani.jpg' },
  { pattern: /\b(veg.*biryani|paneer biryani|dum biryani|jeera rice|lemon rice|curd rice)\b/i, src: '/images/dishes/veg-biryani.jpg' },
  { pattern: /\b(masala dosa|mysore masala dosa|dosa|rava upma|upma)\b/i, src: '/images/dishes/masala-dosa.jpg' },
  { pattern: /\b(idli|medu vada|vada|sambar)\b/i, src: '/images/dishes/idli-sambar.jpg' },
  { pattern: /\b(pav bhaji|vada pav|dabeli|pani puri|bhel puri|sprouts chaat|chaat|samosa)\b/i, src: '/images/dishes/pav-bhaji.jpg' },
  { pattern: /\b(hakka noodles|manchurian|chilli paneer|schezwan|egg fried rice|kung pao|noodles)\b/i, src: '/images/dishes/hakka-noodles.jpg' },
  { pattern: /\b(brownie|chocolate|chikki)\b/i, src: '/images/dishes/brownie.jpg' },
  { pattern: /\b(gulab jamun|rasmalai|custard|dessert|sweet)\b/i, src: '/images/dishes/desserts-royal.jpg' },
  { pattern: /\b(prawn|crab|shellfish|fish fry|fish)\b/i, src: '/images/dishes/prawn-curry.jpg' },
  { pattern: /\b(quinoa|paneer tikka salad|salad|grilled chicken bowl|millet khichdi|khichdi|healthy)\b/i, src: '/images/dishes/healthy-bowl.jpg' },
  { pattern: /\b(thali)\b/i, src: '/images/dishes/indian-thali.jpg' },
];

export function getDishImage(dishName: string, cuisine?: string): string {
  for (const entry of DISH_KEYWORD_MAP) {
    if (entry.pattern.test(dishName)) return entry.src;
  }
  if (cuisine && CUISINE_IMAGE_MAP[cuisine]) return CUISINE_IMAGE_MAP[cuisine];
  return FALLBACK_FOOD_IMAGE;
}

export function getRestaurantImage(id: string, cuisine: string): string {
  const pool = RESTAURANT_IMAGE_POOL[cuisine] ?? [CUISINE_IMAGE_MAP[cuisine] ?? FALLBACK_FOOD_IMAGE];
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return pool[hash % pool.length];
}

export const CATEGORY_CARDS = [
  { cuisine: 'Biryani', label: 'Biryani', image: '/images/dishes/chicken-biryani.jpg' },
  { cuisine: 'North Indian', label: 'North Indian', image: '/images/dishes/paneer-butter-masala.jpg' },
  { cuisine: 'South Indian', label: 'South Indian', image: '/images/dishes/masala-dosa.jpg' },
  { cuisine: 'Street Food', label: 'Street Food', image: '/images/dishes/pav-bhaji.jpg' },
  { cuisine: 'Chinese', label: 'Chinese', image: '/images/dishes/hakka-noodles.jpg' },
  { cuisine: 'Healthy', label: 'Healthy', image: '/images/dishes/healthy-bowl.jpg' },
  { cuisine: 'Seafood', label: 'Seafood', image: '/images/dishes/prawn-curry.jpg' },
  { cuisine: 'Desserts', label: 'Desserts', image: '/images/dishes/desserts-royal.jpg' },
];
