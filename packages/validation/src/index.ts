import { z } from 'zod';
import { normalizeAllergens, normalizeCity, normalizeDiet } from '@twiggy/shared';

export const DietInputSchema = z
  .string()
  .min(1)
  .transform((val) => normalizeDiet(val))
  .pipe(z.enum(['veg', 'nonveg', 'jain', 'eggetarian']));

export const AllergensInputSchema = z
  .array(z.string().min(1).max(60))
  .max(20)
  .default([])
  .transform((vals) => normalizeAllergens(vals));

export const CityInputSchema = z
  .string()
  .min(1)
  .max(80)
  .transform((val) => normalizeCity(val));

export const RegisterSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  phone: z.string().trim().max(20).optional(),
  diet: DietInputSchema.optional().default('veg'),
  allergens: AllergensInputSchema.optional().default([]),
  city: CityInputSchema.optional().default('Bengaluru'),
  defaultBudget: z.number().int().min(50).max(50000).optional().default(500),
});

export const LoginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1).max(128),
});

export const EvalTokenSchema = z.object({
  diet: DietInputSchema.default('veg'),
  allergens: AllergensInputSchema.default([]),
  city: CityInputSchema.default('Mumbai'),
  budget: z.coerce.number().int().min(50).max(100000).optional().default(500),
});

export const UpdateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(20).nullable().optional(),
  diet: DietInputSchema.optional(),
  allergens: AllergensInputSchema.optional(),
  defaultBudget: z.number().int().min(50).max(100000).optional(),
  city: CityInputSchema.optional(),
  spicePref: z.number().int().min(0).max(5).nullable().optional(),
  languagePref: z.enum(['en', 'hi-en']).optional(),
});

export const AddressSchema = z.object({
  label: z.string().trim().min(1).max(40).default('Home'),
  line1: z.string().trim().min(4).max(200),
  landmark: z.string().trim().max(120).optional(),
  city: CityInputSchema,
  pincode: z.string().trim().regex(/^\d{6}$/, 'Pincode must be 6 digits').optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  isDefault: z.boolean().optional().default(false),
});

export const RestaurantQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  city: z.string().trim().max(80).optional(),
  cuisine: z.string().trim().max(80).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  vegOnly: z.preprocess((v) => v === 'true' || v === true, z.boolean()).optional(),
  jainOnly: z.preprocess((v) => v === 'true' || v === true, z.boolean()).optional(),
  maxPrice: z.coerce.number().int().min(1).max(50000).optional(),
  priceBand: z.coerce.number().int().min(1).max(4).optional(),
  maxEta: z.coerce.number().int().min(5).max(180).optional(),
  isOpen: z.preprocess((v) => (v === undefined || v === '' ? undefined : v === 'true' || v === true), z.boolean().optional()),
  diet: z.string().optional(),
  excludeAllergens: z.string().optional(),
  sort: z.enum(['rating', 'eta', 'price', 'name']).optional().default('rating'),
  limit: z.coerce.number().int().min(1).max(120).optional().default(24),
  offset: z.coerce.number().int().min(0).optional().default(0),
});

export const MenuQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  vegType: z.enum(['veg', 'egg', 'nonveg']).optional(),
  jainOnly: z.preprocess((v) => v === 'true' || v === true, z.boolean()).optional(),
  excludeAllergens: z.string().optional(),
  minSpice: z.coerce.number().int().min(0).max(5).optional(),
  maxSpice: z.coerce.number().int().min(0).max(5).optional(),
  maxPrice: z.coerce.number().int().min(1).max(50000).optional(),
  applyProfile: z.preprocess((v) => v === 'true' || v === true, z.boolean()).optional(),
});

export const AddCartItemSchema = z.object({
  dishId: z.string().trim().min(1).max(40),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1').max(25, 'Maximum 25 of one item per order').default(1),
  notes: z.string().trim().max(240).optional(),
  replaceCart: z.boolean().optional().default(false),
});

export const UpdateCartItemSchema = z.object({
  quantity: z.coerce.number().int().min(1).max(25),
  notes: z.string().trim().max(240).optional(),
});

export const PreviewOrderSchema = z.object({
  addressId: z.string().trim().optional(),
  budgetLimit: z.coerce.number().int().min(1).max(100000).optional(),
});

export const PlaceOrderSchema = z.object({
  confirmationId: z.string().trim().min(12, 'Valid confirmationId from preview_order is required').max(120),
  paymentMethod: z.enum(['COD', 'UPI', 'CARD']).optional().default('UPI'),
  specialInstructions: z.string().trim().max(300).optional(),
  highValueConfirmed: z.boolean().optional().default(false),
});

export const CancelOrderSchema = z.object({
  reason: z.string().trim().max(200).optional().default('Cancelled by user'),
});

export const ChatRequestSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  conversationId: z.string().trim().optional(),
  source: z.enum(['text', 'voice']).optional().default('text'),
});

export const CreateGroupOrderSchema = z.object({
  name: z.string().trim().min(2).max(80),
  city: CityInputSchema,
  budgetLimit: z.coerce.number().int().min(100).max(50000).optional(),
  restaurantId: z.string().trim().optional(),
});

export const AddGroupItemSchema = z.object({
  dishId: z.string().trim().min(1).max(40),
  quantity: z.coerce.number().int().min(1).max(20).default(1),
  notes: z.string().trim().max(200).optional(),
});

// ========================
// MCP TOOL ZOD SCHEMAS
// ========================

export const McpSearchRestaurantsInput = z.object({
  query: z.string().trim().max(120).optional().describe('Restaurant name or cuisine keyword'),
  city: z.string().trim().max(80).optional().describe('City filter (defaults to user profile city)'),
  cuisine: z.string().trim().max(80).optional().describe('Cuisine e.g. South Indian, Chinese, Biryani, North Indian, Street Food, Healthy, Desserts, Seafood'),
  min_rating: z.number().min(0).max(5).optional().describe('Minimum restaurant rating (0-5)'),
  max_price: z.number().int().min(1).max(10000).optional().describe('Maximum dish price in INR'),
  max_eta_minutes: z.number().int().min(5).max(180).optional().describe('Maximum delivery ETA in minutes'),
  diet: z.enum(['veg', 'nonveg', 'jain', 'eggetarian']).optional().describe('Override diet filter (profile diet is always enforced for safety)'),
  open_only: z.boolean().optional().default(true).describe('Only include open restaurants'),
  limit: z.number().int().min(1).max(30).optional().default(10).describe('Maximum results to return'),
});

export const McpGetMenuInput = z.object({
  restaurant_id: z.string().trim().min(1).describe('Restaurant ID such as R001'),
  query: z.string().trim().max(120).optional().describe('Search keyword for dish names'),
  veg_only: z.boolean().optional().describe('Filter to vegetarian dishes only'),
  jain_only: z.boolean().optional().describe('Filter to Jain-friendly dishes only'),
  exclude_allergens: z.array(z.string()).optional().describe('Additional allergens to exclude'),
  min_spice: z.number().int().min(0).max(5).optional().describe('Minimum spice level (0-5)'),
  max_spice: z.number().int().min(0).max(5).optional().describe('Maximum spice level (0-5)'),
  max_price: z.number().int().min(1).max(10000).optional().describe('Maximum dish price in INR'),
  include_unsafe: z.boolean().optional().default(false).describe('Whether to list unsafe dishes flagged with warnings (never addable)'),
});

export const McpAddToCartInput = z.object({
  dish_id: z.string().trim().min(1).describe('Dish ID such as D0001'),
  quantity: z.number().int().min(1).max(25).default(1).describe('Quantity to add (1-25)'),
  notes: z.string().trim().max(240).optional().describe('Special preparation notes'),
  replace_cart: z.boolean().optional().default(false).describe('Clear existing cart if switching restaurants'),
});

export const McpViewCartInput = z.object({});

export const McpPreviewOrderInput = z.object({
  address_id: z.string().trim().optional().describe('Optional delivery address ID belonging to user'),
  budget_limit: z.number().int().min(1).max(100000).optional().describe('Optional per-order budget check in INR'),
});

export const McpPlaceOrderInput = z.object({
  confirmation_id: z.string().trim().min(12).describe('Single-use server-generated confirmation ID returned by preview_order'),
  payment_method: z.enum(['COD', 'UPI', 'CARD']).optional().default('UPI'),
  special_instructions: z.string().trim().max(300).optional(),
  high_value_confirmed: z.boolean().optional().default(false).describe('Must be true when final payable total exceeds ₹2,000'),
});

export const McpTrackOrderInput = z.object({
  order_id: z.string().trim().optional().describe('Order ID or order number (omit to track latest order)'),
});

export const McpCancelOrderInput = z.object({
  order_id: z.string().trim().min(1).describe('Order ID or order number owned by authenticated user'),
  reason: z.string().trim().max(200).optional().default('Cancelled via MCP'),
});
