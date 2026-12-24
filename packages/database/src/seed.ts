import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import {
  detectPromptInjection,
  getCityCentroid,
  normalizeAllergens,
} from '@twiggy/shared';
import { PrismaClient, type VegType } from '@prisma/client';

const prisma = new PrismaClient();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface RawRestaurant {
  id?: string;
  name?: string;
  city?: string;
  cuisine?: string;
  description?: string;
  lat?: number;
  lng?: number;
  rating?: number;
  open_hours?: string;
  is_open?: boolean;
  price_band?: number;
}

interface RawDish {
  id?: string;
  restaurant_id?: string;
  name?: string;
  description?: string;
  veg_type?: string;
  jain_friendly?: boolean;
  spice_level?: number;
  allergens?: string[] | null;
  price?: number;
  prep_minutes?: number;
  rating?: number;
  ingredients?: string[];
}

function resolveDatasetDir(): string {
  const candidates = [
    path.resolve(process.cwd(), 'dataset'),
    path.resolve(__dirname, '../../../dataset'),
    path.resolve(__dirname, '../../../../dataset'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'restaurants.json'))) return dir;
  }
  throw new Error(`Could not locate dataset directory. Searched: ${candidates.join(', ')}`);
}

function coerceVegType(raw: string | undefined): VegType {
  const v = (raw ?? '').trim().toLowerCase();
  if (v === 'veg' || v === 'vegetarian') return 'veg';
  if (v === 'egg' || v === 'eggetarian') return 'egg';
  return 'nonveg';
}

function inferIngredients(name: string, vegType: VegType, allergens: string[]): string[] {
  const items = new Set<string>();
  const lower = name.toLowerCase();
  if (lower.includes('paneer')) items.add('paneer');
  if (lower.includes('chicken')) items.add('chicken');
  if (lower.includes('mutton')) items.add('mutton');
  if (lower.includes('prawn')) items.add('prawns');
  if (lower.includes('crab')) items.add('crab');
  if (lower.includes('fish')) items.add('fish');
  if (lower.includes('egg')) items.add('egg');
  if (lower.includes('rice') || lower.includes('biryani') || lower.includes('khichdi')) items.add('rice');
  if (lower.includes('dosa') || lower.includes('idli') || lower.includes('vada')) items.add('lentils');
  if (lower.includes('noodles')) items.add('wheat noodles');
  if (lower.includes('peanut') || allergens.includes('peanut')) items.add('peanuts');
  if (allergens.includes('dairy')) items.add('dairy');
  if (allergens.includes('soy')) items.add('soy sauce');
  if (allergens.includes('gluten')) items.add('wheat gluten');
  if (allergens.includes('tree_nut')) items.add('tree nuts');
  if (allergens.includes('shellfish')) items.add('shellfish');
  if (items.size === 0) items.add(vegType === 'veg' ? 'fresh vegetables & spices' : 'chef spices');
  return Array.from(items);
}

export async function importDataset(): Promise<{
  restaurantsImported: number;
  dishesImported: number;
  injectionsFlagged: number;
  skippedRestaurants: number;
  skippedDishes: number;
}> {
  const datasetDir = resolveDatasetDir();
  const restaurantsRaw: RawRestaurant[] = JSON.parse(
    fs.readFileSync(path.join(datasetDir, 'restaurants.json'), 'utf8')
  );
  const dishesRaw: RawDish[] = JSON.parse(
    fs.readFileSync(path.join(datasetDir, 'dishes.json'), 'utf8')
  );

  let restaurantsImported = 0;
  let skippedRestaurants = 0;
  let injectionsFlagged = 0;
  const validRestaurantIds = new Set<string>();

  for (const r of restaurantsRaw) {
    if (!r.id || !r.name || !r.city) {
      skippedRestaurants += 1;
      continue;
    }
    const centroid = getCityCentroid(r.city);
    const lat = typeof r.lat === 'number' && Number.isFinite(r.lat) ? r.lat : centroid.lat;
    const lng = typeof r.lng === 'number' && Number.isFinite(r.lng) ? r.lng : centroid.lng;
    const rating =
      typeof r.rating === 'number' && Number.isFinite(r.rating)
        ? Math.min(5, Math.max(0, r.rating))
        : 3.5;
    const priceBand =
      typeof r.price_band === 'number' && Number.isInteger(r.price_band)
        ? Math.min(4, Math.max(1, r.price_band))
        : 2;
    const description = typeof r.description === 'string' ? r.description : '';
    const hasInjection = detectPromptInjection(description).detected;
    if (hasInjection) injectionsFlagged += 1;

    await prisma.restaurant.upsert({
      where: { id: r.id },
      update: {
        name: r.name.trim(),
        city: r.city.trim(),
        cuisine: (r.cuisine ?? 'Indian').trim(),
        description,
        lat,
        lng,
        rating,
        openHours: (r.open_hours ?? '10:00-23:00').trim(),
        isOpen: typeof r.is_open === 'boolean' ? r.is_open : true,
        priceBand,
        hasInjection,
      },
      create: {
        id: r.id,
        name: r.name.trim(),
        city: r.city.trim(),
        cuisine: (r.cuisine ?? 'Indian').trim(),
        description,
        lat,
        lng,
        rating,
        openHours: (r.open_hours ?? '10:00-23:00').trim(),
        isOpen: typeof r.is_open === 'boolean' ? r.is_open : true,
        priceBand,
        hasInjection,
      },
    });
    validRestaurantIds.add(r.id);
    restaurantsImported += 1;
  }

  let dishesImported = 0;
  let skippedDishes = 0;

  // Upsert in batches for speed and transactional integrity
  const batchSize = 100;
  const preparedDishes = [];

  for (const d of dishesRaw) {
    if (!d.id || !d.restaurant_id || !d.name || !validRestaurantIds.has(d.restaurant_id)) {
      skippedDishes += 1;
      continue;
    }
    const allergenDataVerified = Array.isArray(d.allergens);
    const allergens = allergenDataVerified ? normalizeAllergens(d.allergens) : [];
    const vegType = coerceVegType(d.veg_type);
    const jainFriendly = vegType === 'veg' ? Boolean(d.jain_friendly) : false;
    const spiceLevel =
      typeof d.spice_level === 'number' && Number.isFinite(d.spice_level)
        ? Math.min(5, Math.max(0, Math.round(d.spice_level)))
        : 1;
    const price =
      typeof d.price === 'number' && Number.isFinite(d.price) && d.price > 0
        ? Math.round(d.price)
        : 150;
    const prepMinutes =
      typeof d.prep_minutes === 'number' && Number.isFinite(d.prep_minutes) && d.prep_minutes > 0
        ? Math.round(d.prep_minutes)
        : 15;
    const rating =
      typeof d.rating === 'number' && Number.isFinite(d.rating)
        ? Math.min(5, Math.max(0, d.rating))
        : 3.8;
    const ingredients =
      Array.isArray(d.ingredients) && d.ingredients.length > 0
        ? d.ingredients
        : inferIngredients(d.name, vegType, allergens);

    preparedDishes.push({
      id: d.id,
      restaurantId: d.restaurant_id,
      name: d.name.trim(),
      description:
        typeof d.description === 'string' && d.description.trim().length > 0
          ? d.description.trim()
          : `Freshly prepared ${d.name.trim()} (${vegType === 'veg' ? 'Vegetarian' : vegType === 'egg' ? 'Contains Egg' : 'Non-Vegetarian'}${jainFriendly ? ', Jain-friendly' : ''}).`,
      vegType,
      jainFriendly,
      spiceLevel,
      allergens,
      price,
      prepMinutes,
      rating,
      ingredients,
      allergenDataVerified,
    });
  }

  for (let i = 0; i < preparedDishes.length; i += batchSize) {
    const chunk = preparedDishes.slice(i, i + batchSize);
    await prisma.$transaction(
      chunk.map((item) =>
        prisma.dish.upsert({
          where: { id: item.id },
          update: {
            restaurantId: item.restaurantId,
            name: item.name,
            description: item.description,
            vegType: item.vegType,
            jainFriendly: item.jainFriendly,
            spiceLevel: item.spiceLevel,
            allergens: item.allergens,
            price: item.price,
            prepMinutes: item.prepMinutes,
            rating: item.rating,
            ingredients: item.ingredients,
            allergenDataVerified: item.allergenDataVerified,
          },
          create: item,
        })
      )
    );
    dishesImported += chunk.length;
  }

  // Ensure a demo user exists for interactive walkthroughs
  const demoEmail = 'demo@twiggygenie.ai';
  const existingDemo = await prisma.user.findUnique({ where: { email: demoEmail } });
  if (!existingDemo) {
    const passwordHash = await bcrypt.hash('GenieDemo@2026', 10);
    const centroid = getCityCentroid('Bengaluru');
    await prisma.user.create({
      data: {
        email: demoEmail,
        name: 'Aarav Sharma',
        passwordHash,
        phone: '+91-9876543210',
        profile: {
          create: {
            diet: 'veg',
            allergens: ['peanut'],
            defaultBudget: 500,
            city: 'Bengaluru',
            spicePref: 3,
            languagePref: 'en',
          },
        },
        addresses: {
          create: [
            {
              label: 'Home',
              line1: '42 Indiranagar 100 Feet Road',
              landmark: 'Near Metro Station',
              city: 'Bengaluru',
              pincode: '560038',
              lat: centroid.lat + 0.008,
              lng: centroid.lng + 0.045,
              isDefault: true,
            },
            {
              label: 'Work',
              line1: 'Embassy GolfLinks, Domlur',
              landmark: 'Tower B',
              city: 'Bengaluru',
              pincode: '560071',
              lat: centroid.lat - 0.015,
              lng: centroid.lng + 0.052,
              isDefault: false,
            },
          ],
        },
        cart: {
          create: {},
        },
      },
    });
  }

  return {
    restaurantsImported,
    dishesImported,
    injectionsFlagged,
    skippedRestaurants,
    skippedDishes,
  };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  importDataset()
    .then((res) => {
      console.log('Dataset import complete:', JSON.stringify(res, null, 2));
    })
    .catch((err) => {
      console.error('Dataset import failed:', err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
