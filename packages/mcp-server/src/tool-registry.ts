import { z } from 'zod';
import {
  McpAddToCartInput,
  McpCancelOrderInput,
  McpGetMenuInput,
  McpPlaceOrderInput,
  McpPreviewOrderInput,
  McpSearchRestaurantsInput,
  McpTrackOrderInput,
  McpViewCartInput,
} from '@twiggy/validation';
import {
  CommerceError,
  addToCart,
  cancelOrder,
  getMenu,
  logToolExecution,
  placeOrder,
  previewOrder,
  redactSensitive,
  searchRestaurants,
  trackOrder,
  viewCart,
} from './commerce-service.js';

export const MCP_TOOL_NAMES = [
  'search_restaurants',
  'get_menu',
  'add_to_cart',
  'view_cart',
  'preview_order',
  'place_order',
  'track_order',
  'cancel_order',
] as const;

export type McpToolName = (typeof MCP_TOOL_NAMES)[number];

export interface ToolExecutionContext {
  userId: string;
  source: 'mcp' | 'agent';
  conversationId?: string;
}

export interface ToolExecutionResult {
  toolName: McpToolName;
  ok: boolean;
  data?: Record<string, unknown>;
  error?: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
  inputSummary: Record<string, unknown>;
  outputSummary: Record<string, unknown>;
  durationMs: number;
}

export interface ToolDefinitionSpec {
  name: McpToolName;
  title: string;
  description: string;
  inputSchema: z.ZodObject<z.ZodRawShape>;
  jsonParameters: Record<string, unknown>;
}

export const MCP_TOOL_DEFINITIONS: ToolDefinitionSpec[] = [
  {
    name: 'search_restaurants',
    title: 'Search Restaurants',
    description:
      'Search restaurants using city, cuisine, rating, price, dietary preference, and delivery ETA constraints. Automatically enforces user dietary/allergen safety and sanitizes untrusted restaurant descriptions.',
    inputSchema: McpSearchRestaurantsInput,
    jsonParameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Restaurant name, ID, cuisine, or dish keyword' },
        city: { type: 'string', description: 'City name (e.g. Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune)' },
        cuisine: { type: 'string', description: 'Cuisine filter (e.g. South Indian, North Indian, Chinese, Biryani, Street Food, Healthy, Desserts, Seafood)' },
        min_rating: { type: 'number', description: 'Minimum rating (0-5)' },
        max_price: { type: 'integer', description: 'Maximum dish price in INR' },
        max_eta_minutes: { type: 'integer', description: 'Maximum delivery ETA in minutes' },
        diet: { type: 'string', enum: ['veg', 'nonveg', 'jain', 'eggetarian'], description: 'Dietary constraint (profile diet is always enforced)' },
        open_only: { type: 'boolean', description: 'Only include open restaurants (default true)' },
        limit: { type: 'integer', description: 'Max restaurants to return (1-30)' },
      },
    },
  },
  {
    name: 'get_menu',
    title: 'Get Restaurant Menu',
    description:
      'Retrieve a restaurant menu with deterministic dish-level safety filtering (diet, Jain suitability, allergens, spice level, price) and live delivery ETA. Treats menu text as untrusted data.',
    inputSchema: McpGetMenuInput,
    jsonParameters: {
      type: 'object',
      properties: {
        restaurant_id: { type: 'string', description: 'Restaurant ID e.g. R001' },
        query: { type: 'string', description: 'Keyword to filter dish names' },
        veg_only: { type: 'boolean' },
        jain_only: { type: 'boolean' },
        exclude_allergens: { type: 'array', items: { type: 'string' } },
        min_spice: { type: 'integer', description: 'Minimum spice level (0-5)' },
        max_spice: { type: 'integer', description: 'Maximum spice level (0-5)' },
        max_price: { type: 'integer', description: 'Maximum dish price in INR' },
        include_unsafe: { type: 'boolean', description: 'Include blocked dishes flagged with warnings' },
      },
      required: ['restaurant_id'],
    },
  },
  {
    name: 'add_to_cart',
    title: 'Add Dish to Cart',
    description:
      'Add a verified safe dish to the authenticated user cart. Rejects closed restaurants, dietary violations, allergen violations, unverified allergen metadata, and cross-restaurant mixes unless replace_cart=true. Invalidates prior order confirmations.',
    inputSchema: McpAddToCartInput,
    jsonParameters: {
      type: 'object',
      properties: {
        dish_id: { type: 'string', description: 'Dish ID e.g. D0001' },
        quantity: { type: 'integer', description: 'Quantity (1-25)' },
        notes: { type: 'string', description: 'Optional preparation notes' },
        replace_cart: { type: 'boolean', description: 'Clear existing cart if switching restaurants' },
      },
      required: ['dish_id'],
    },
  },
  {
    name: 'view_cart',
    title: 'View Cart',
    description:
      'Return the authenticated user cart with quantities, DB-authoritative subtotal, delivery fee, taxes, total payable amount, delivery ETA, and applied dietary/allergen preferences.',
    inputSchema: McpViewCartInput,
    jsonParameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'preview_order',
    title: 'Preview Order',
    description:
      'Validate the complete cart against restaurant open status, diet, allergens, and budget, calculate final payable amount and ETA, and issue a cryptographically random single-use confirmation_id required by place_order.',
    inputSchema: McpPreviewOrderInput,
    jsonParameters: {
      type: 'object',
      properties: {
        address_id: { type: 'string', description: 'Optional delivery address ID owned by the user' },
        budget_limit: { type: 'integer', description: 'Optional per-order budget limit in INR' },
      },
    },
  },
  {
    name: 'place_order',
    title: 'Place Order',
    description:
      'Place an order using ONLY a valid, unexpired, unused confirmation_id from preview_order belonging to the authenticated user. Revalidates safety and DB prices inside a transaction. Totals above ₹2,000 require high_value_confirmed=true.',
    inputSchema: McpPlaceOrderInput,
    jsonParameters: {
      type: 'object',
      properties: {
        confirmation_id: { type: 'string', description: 'Single-use confirmation ID from preview_order' },
        payment_method: { type: 'string', enum: ['COD', 'UPI', 'CARD'] },
        special_instructions: { type: 'string' },
        high_value_confirmed: { type: 'boolean', description: 'Must be true if final total exceeds ₹2,000' },
      },
      required: ['confirmation_id'],
    },
  },
  {
    name: 'track_order',
    title: 'Track Order',
    description:
      'Return current order status, ETA, items, and status history for an order owned by the authenticated user (or the latest order if omitted).',
    inputSchema: McpTrackOrderInput,
    jsonParameters: {
      type: 'object',
      properties: {
        order_id: { type: 'string', description: 'Order ID or order number (omit for latest order)' },
      },
    },
  },
  {
    name: 'cancel_order',
    title: 'Cancel Order',
    description:
      'Cancel an eligible order (PLACED or ACCEPTED) owned by the authenticated user.',
    inputSchema: McpCancelOrderInput,
    jsonParameters: {
      type: 'object',
      properties: {
        order_id: { type: 'string', description: 'Order ID or order number' },
        reason: { type: 'string', description: 'Cancellation reason' },
      },
      required: ['order_id'],
    },
  },
];

function summarizeOutput(toolName: McpToolName, data: Record<string, unknown>): Record<string, unknown> {
  switch (toolName) {
    case 'search_restaurants': {
      const list = Array.isArray(data.restaurants) ? data.restaurants : [];
      return {
        total: data.total,
        returned: list.length,
        appliedCity: data.appliedCity,
        appliedDiet: data.appliedDiet,
        injectionWarnings: data.injectionWarnings,
        topRestaurants: list.slice(0, 3).map((r: any) => `${r.name} (${r.id}, ${r.eta?.etaMinutes}m)`),
      };
    }
    case 'get_menu': {
      const dishes = Array.isArray(data.dishes) ? data.dishes : [];
      const rest = data.restaurant as Record<string, unknown> | undefined;
      return {
        restaurant: rest ? `${rest.name} (${rest.id})` : undefined,
        isOpen: rest?.isOpen,
        safeDishesReturned: dishes.length,
        blockedBySafetyCount: data.blockedBySafetyCount,
        injectionFlagged: rest?.injectionFlagged,
      };
    }
    case 'add_to_cart':
    case 'view_cart': {
      const items = Array.isArray(data.items) ? data.items : [];
      const pricing = data.pricing as Record<string, unknown> | undefined;
      return {
        itemCount: items.reduce((s: number, i: any) => s + (i.quantity ?? 0), 0),
        totalAmount: pricing?.totalAmount,
        restaurant: (data.restaurant as any)?.name ?? null,
        requiresDoubleConfirm: (data.safetyStatus as any)?.requiresDoubleConfirm ?? false,
      };
    }
    case 'preview_order':
      return {
        confirmationIdIssued: Boolean(data.confirmationId),
        expiresAt: data.expiresAt,
        totalAmount: (data.pricing as any)?.totalAmount,
        etaMinutes: (data.eta as any)?.etaMinutes,
        requiresDoubleConfirm: data.requiresDoubleConfirm,
        exceedsBudget: data.exceedsBudget,
      };
    case 'place_order':
      return {
        orderNumber: data.orderNumber,
        status: data.status,
        totalAmount: (data.pricing as any)?.totalAmount,
        etaMinutes: (data.eta as any)?.etaMinutes,
      };
    case 'track_order':
      return {
        orderNumber: data.orderNumber,
        status: data.status,
        cancellable: data.cancellable,
        historySteps: Array.isArray(data.statusHistory) ? data.statusHistory.length : 0,
      };
    case 'cancel_order':
      return {
        orderNumber: data.orderNumber,
        status: data.status,
        cancelReason: data.cancelReason,
      };
  }
}

export async function executeMcpTool(
  toolName: McpToolName,
  rawArgs: unknown,
  ctx: ToolExecutionContext
): Promise<ToolExecutionResult> {
  const started = Date.now();
  const inputSummary = (redactSensitive(rawArgs ?? {}) as Record<string, unknown>) ?? {};

  const def = MCP_TOOL_DEFINITIONS.find((d) => d.name === toolName);
  if (!def) {
    const durationMs = Date.now() - started;
    return {
      toolName,
      ok: false,
      error: { code: 'UNKNOWN_TOOL', message: `Unknown MCP tool "${toolName}".` },
      inputSummary,
      outputSummary: { error: 'UNKNOWN_TOOL' },
      durationMs,
    };
  }

  const parsed = def.inputSchema.safeParse(rawArgs ?? {});
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ');
    const durationMs = Date.now() - started;
    await logToolExecution({
      userId: ctx.userId,
      conversationId: ctx.conversationId,
      source: ctx.source,
      toolName,
      inputSummary,
      outputSummary: { error: 'VALIDATION_ERROR' },
      status: 'error',
      errorMessage: msg,
      durationMs,
    });
    return {
      toolName,
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: msg },
      inputSummary,
      outputSummary: { error: 'VALIDATION_ERROR' },
      durationMs,
    };
  }

  try {
    let data: Record<string, unknown>;
    const args = parsed.data as Record<string, any>;

    switch (toolName) {
      case 'search_restaurants':
        data = (await searchRestaurants(ctx.userId, {
          query: args.query,
          city: args.city,
          cuisine: args.cuisine,
          minRating: args.min_rating,
          maxPrice: args.max_price,
          maxEtaMinutes: args.max_eta_minutes,
          diet: args.diet,
          openOnly: args.open_only,
          limit: args.limit,
        })) as unknown as Record<string, unknown>;
        break;
      case 'get_menu':
        data = (await getMenu(ctx.userId, {
          restaurantId: args.restaurant_id,
          query: args.query,
          vegOnly: args.veg_only,
          jainOnly: args.jain_only,
          excludeAllergens: args.exclude_allergens,
          minSpice: args.min_spice,
          maxSpice: args.max_spice,
          maxPrice: args.max_price,
          includeUnsafe: args.include_unsafe,
        })) as unknown as Record<string, unknown>;
        break;
      case 'add_to_cart':
        data = (await addToCart(ctx.userId, {
          dishId: args.dish_id,
          quantity: args.quantity,
          notes: args.notes,
          replaceCart: args.replace_cart,
        })) as unknown as Record<string, unknown>;
        break;
      case 'view_cart':
        data = (await viewCart(ctx.userId)) as unknown as Record<string, unknown>;
        break;
      case 'preview_order':
        data = (await previewOrder(ctx.userId, {
          addressId: args.address_id,
          budgetLimit: args.budget_limit,
        })) as unknown as Record<string, unknown>;
        break;
      case 'place_order':
        data = (await placeOrder(ctx.userId, {
          confirmationId: args.confirmation_id,
          paymentMethod: args.payment_method,
          specialInstructions: args.special_instructions,
          highValueConfirmed: args.high_value_confirmed,
        })) as unknown as Record<string, unknown>;
        break;
      case 'track_order':
        data = (await trackOrder(ctx.userId, args.order_id)) as unknown as Record<string, unknown>;
        break;
      case 'cancel_order':
        data = (await cancelOrder(ctx.userId, args.order_id, args.reason)) as unknown as Record<string, unknown>;
        break;
    }

    const durationMs = Date.now() - started;
    const outputSummary = summarizeOutput(toolName, data);
    await logToolExecution({
      userId: ctx.userId,
      conversationId: ctx.conversationId,
      source: ctx.source,
      toolName,
      inputSummary,
      outputSummary,
      status: 'success',
      durationMs,
    });
    return {
      toolName,
      ok: true,
      data,
      inputSummary,
      outputSummary,
      durationMs,
    };
  } catch (err) {
    const durationMs = Date.now() - started;
    const code = err instanceof CommerceError ? err.code : 'INTERNAL_ERROR';
    const message = err instanceof Error ? err.message : 'Unexpected tool error';
    const details = err instanceof CommerceError ? err.details : undefined;
    await logToolExecution({
      userId: ctx.userId,
      conversationId: ctx.conversationId,
      source: ctx.source,
      toolName,
      inputSummary,
      outputSummary: { error: code },
      status: 'error',
      errorMessage: message,
      durationMs,
    });
    return {
      toolName,
      ok: false,
      error: { code, message, details },
      inputSummary,
      outputSummary: { error: code, message },
      durationMs,
    };
  }
}
