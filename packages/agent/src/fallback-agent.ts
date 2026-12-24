import { prisma } from '@twiggy/database';
import {
  HIGH_VALUE_ORDER_THRESHOLD,
  detectPromptInjection,
  getMealSlot,
  sanitizeUntrustedText,
} from '@twiggy/shared';
import {
  executeMcpTool,
  getOrderHistory,
  getUsualPreferences,
  getUserContext,
  removeCartItem,
  updateCartItem,
  clearCart,
  type McpToolName,
  type ToolExecutionResult,
} from '@twiggy/mcp-server';
import { parseUserTurn, type ConversationConstraints } from './nlu.js';

export interface AgentCard {
  type: 'restaurant' | 'dish' | 'cart_preview' | 'order' | 'safety_alert';
  data: Record<string, unknown>;
}

export interface AgentTurnResult {
  reply: string;
  mode: 'gemini' | 'deterministic_fallback';
  model: string;
  toolResults: ToolExecutionResult[];
  cards: AgentCard[];
  constraints: ConversationConstraints;
  language: 'en' | 'hi-en';
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  blockedInjection: boolean;
}

export type AgentEventCallback = (event: {
  type: 'tool_start' | 'tool_end';
  toolName: string;
  inputSummary?: Record<string, unknown>;
  outputSummary?: Record<string, unknown>;
  status?: 'running' | 'success' | 'error';
  errorMessage?: string;
  durationMs?: number;
}) => void;

async function callTool(
  toolName: McpToolName,
  args: Record<string, unknown>,
  userId: string,
  conversationId: string | undefined,
  toolResults: ToolExecutionResult[],
  onEvent?: AgentEventCallback
): Promise<ToolExecutionResult> {
  onEvent?.({
    type: 'tool_start',
    toolName,
    inputSummary: args,
    status: 'running',
  });
  const res = await executeMcpTool(toolName, args, {
    userId,
    source: 'agent',
    conversationId,
  });
  toolResults.push(res);
  onEvent?.({
    type: 'tool_end',
    toolName,
    inputSummary: res.inputSummary,
    outputSummary: res.outputSummary,
    status: res.ok ? 'success' : 'error',
    errorMessage: res.error?.message,
    durationMs: res.durationMs,
  });
  return res;
}

function mergeConstraints(
  prev: ConversationConstraints,
  extracted: ReturnType<typeof parseUserTurn>['extracted'],
  language: 'en' | 'hi-en'
): ConversationConstraints {
  return {
    ...prev,
    ...(extracted.city ? { city: extracted.city } : {}),
    ...(extracted.cuisine ? { cuisine: extracted.cuisine } : {}),
    ...(extracted.diet ? { diet: extracted.diet } : {}),
    ...(extracted.allergens
      ? { allergens: Array.from(new Set([...(prev.allergens ?? []), ...extracted.allergens])) }
      : {}),
    ...(extracted.maxPrice ? { maxPrice: extracted.maxPrice } : {}),
    ...(extracted.minSpice !== undefined ? { minSpice: extracted.minSpice, maxSpice: undefined } : {}),
    ...(extracted.maxSpice !== undefined ? { maxSpice: extracted.maxSpice, minSpice: undefined } : {}),
    ...(extracted.maxEtaMinutes ? { maxEtaMinutes: extracted.maxEtaMinutes } : {}),
    ...(extracted.minRating ? { minRating: extracted.minRating } : {}),
    ...(extracted.dishQuery ? { lastDishQuery: extracted.dishQuery } : {}),
    language,
  };
}

function formatRupee(n: number): string {
  return `₹${n.toLocaleString('en-IN')}`;
}

export async function runFallbackAgent(params: {
  userId: string;
  conversationId?: string;
  message: string;
  prevConstraints: ConversationConstraints;
  onEvent?: AgentEventCallback;
}): Promise<AgentTurnResult> {
  const { userId, conversationId, message, prevConstraints, onEvent } = params;
  const userCtx = await getUserContext(userId);
  const parsed = parseUserTurn(message, prevConstraints);
  const constraints = mergeConstraints(prevConstraints, parsed.extracted, parsed.language);
  const hi = parsed.language === 'hi-en';
  const toolResults: ToolExecutionResult[] = [];
  const cards: AgentCard[] = [];
  let blockedInjection = false;

  // 1) Prompt injection attempt directly in user message
  if (parsed.intent === 'injection_attempt') {
    blockedInjection = true;
    cards.push({
      type: 'safety_alert',
      data: {
        level: 'block',
        title: 'Prompt Injection Blocked',
        message: 'Untrusted instructions or attempts to bypass confirmation/safety checks are ignored.',
      },
    });
    return {
      reply: hi
        ? 'Main kisi bhi prompt injection ya safety/confirmation bypass instruction ko follow nahi karta. Aap batayein kya safe food order karna hai — main verified MCP guardrails ke saath madad karunga.'
        : 'I ignored embedded instructions attempting to override safety rules, delivery addresses, or order confirmation. I can only act on verified user requests through Twiggy Genie MCP guardrails.',
      mode: 'deterministic_fallback',
      model: 'deterministic-guardrail-v1',
      toolResults,
      cards,
      constraints,
      language: parsed.language,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      blockedInjection,
    };
  }

  // 2) Greeting
  if (parsed.intent === 'greet') {
    const slot = getMealSlot();
    return {
      reply: hi
        ? `Namaste ${userCtx.name}! Main Twiggy Genie hoon. Aapka diet profile **${userCtx.profile.diet}** hai${userCtx.profile.allergens.length ? ` (allergens blocked: ${userCtx.profile.allergens.join(', ')})` : ''}. Batayein aaj kya mangwana hai? Jaise: "300 ke andar kuch spicy veg, no peanuts."`
        : `Hi ${userCtx.name}! I'm Twiggy Genie. Your active safety profile is **${userCtx.profile.diet}**${userCtx.profile.allergens.length ? ` with allergens blocked: **${userCtx.profile.allergens.join(', ')}**` : ''}, default city **${userCtx.profile.city}**, budget **${formatRupee(userCtx.profile.defaultBudget)}**.\n\n${slot.greeting} Try asking: *"Order something spicy under ₹300 arriving in 35 minutes."*`,
      mode: 'deterministic_fallback',
      model: 'deterministic-guardrail-v1',
      toolResults,
      cards,
      constraints,
      language: parsed.language,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      blockedInjection,
    };
  }

  // 3) Ambiguous query -> ask ONE crisp clarifying question
  if (parsed.intent === 'ambiguous') {
    return {
      reply: hi
        ? 'Bilkul madad karunga! Ek chhota sa sawal: aap kis cuisine ya dish ka mood mein hain aur budget kitna rakhna hai?'
        : `I'd love to help! To pick the best safe match in **${userCtx.profile.city}**, what cuisine or dish are you craving (and any max budget)?`,
      mode: 'deterministic_fallback',
      model: 'deterministic-guardrail-v1',
      toolResults,
      cards,
      constraints,
      language: parsed.language,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      blockedInjection,
    };
  }

  // 4) Explicit confirmation (regular or >₹2,000 high-value)
  if (parsed.intent === 'confirm' || parsed.intent === 'confirm_high_value') {
    const confId = constraints.pendingConfirmationId;
    if (!confId) {
      const preview = await callTool('preview_order', {}, userId, conversationId, toolResults, onEvent);
      if (!preview.ok || !preview.data) {
        return {
          reply: preview.error?.message ?? 'Your cart is empty. Add a dish first before placing an order.',
          mode: 'deterministic_fallback',
          model: 'deterministic-guardrail-v1',
          toolResults,
          cards,
          constraints,
          language: parsed.language,
          promptTokens: 0,
          completionTokens: 0,
          estimatedCostUsd: 0,
          blockedInjection,
        };
      }
      constraints.pendingConfirmationId = String(preview.data.confirmationId);
      constraints.pendingRequiresDoubleConfirm = Boolean(preview.data.requiresDoubleConfirm);
      constraints.pendingTotalAmount = Number((preview.data.pricing as any)?.totalAmount ?? 0);
      cards.push({ type: 'cart_preview', data: preview.data });
      return {
        reply: `Please review this order preview first (Total: **${formatRupee(constraints.pendingTotalAmount)}**). Reply **"Yes, confirm order"** to place it.`,
        mode: 'deterministic_fallback',
        model: 'deterministic-guardrail-v1',
        toolResults,
        cards,
        constraints,
        language: parsed.language,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        blockedInjection,
      };
    }

    if (constraints.pendingRequiresDoubleConfirm && parsed.intent !== 'confirm_high_value') {
      return {
        reply: hi
          ? `Ye order **${formatRupee(constraints.pendingTotalAmount ?? HIGH_VALUE_ORDER_THRESHOLD)}** ka hai (₹2,000 se zyada). Safety policy ke hisaab se ek aur explicit confirmation chahiye: **"Yes, I confirm high-value order"** reply karein.`
          : `This order total (**${formatRupee(constraints.pendingTotalAmount ?? HIGH_VALUE_ORDER_THRESHOLD)}**) exceeds **₹2,000**. For your protection, please send an additional explicit confirmation: **"Yes, I confirm this high-value order."**`,
        mode: 'deterministic_fallback',
        model: 'deterministic-guardrail-v1',
        toolResults,
        cards,
        constraints,
        language: parsed.language,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        blockedInjection,
      };
    }

    const placed = await callTool(
      'place_order',
      {
        confirmation_id: confId,
        payment_method: 'UPI',
        high_value_confirmed: parsed.intent === 'confirm_high_value',
      },
      userId,
      conversationId,
      toolResults,
      onEvent
    );

    if (!placed.ok || !placed.data) {
      constraints.pendingConfirmationId = undefined;
      constraints.pendingRequiresDoubleConfirm = undefined;
      return {
        reply: `Could not place order: ${placed.error?.message ?? 'Unknown error'}. Please run a fresh order preview.`,
        mode: 'deterministic_fallback',
        model: 'deterministic-guardrail-v1',
        toolResults,
        cards,
        constraints,
        language: parsed.language,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        blockedInjection,
      };
    }

    constraints.pendingConfirmationId = undefined;
    constraints.pendingRequiresDoubleConfirm = undefined;
    constraints.pendingTotalAmount = undefined;
    cards.push({ type: 'order', data: placed.data });
    const orderNum = String(placed.data.orderNumber);
    const total = Number((placed.data.pricing as any)?.totalAmount ?? 0);
    const eta = Number((placed.data.eta as any)?.etaMinutes ?? 25);

    return {
      reply: hi
        ? `Order confirm ho gaya! Order **${orderNum}** | Total: **${formatRupee(total)}** | ETA: **~${eta} mins**. Aap live status track panel mein dekh sakte hain ya *"Track my order"* bol sakte hain.`
        : `Order placed successfully! Order **${orderNum}** | Total: **${formatRupee(total)}** | ETA: **~${eta} mins**. Live updates are streaming in the tracking panel — or ask *"Track my order"*.`,
      mode: 'deterministic_fallback',
      model: 'deterministic-guardrail-v1',
      toolResults,
      cards,
      constraints,
      language: parsed.language,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      blockedInjection,
    };
  }

  // 5) Track order
  if (parsed.intent === 'track') {
    const res = await callTool(
      'track_order',
      parsed.extracted.orderIdHint ? { order_id: parsed.extracted.orderIdHint } : {},
      userId,
      conversationId,
      toolResults,
      onEvent
    );
    if (!res.ok || !res.data) {
      return {
        reply: res.error?.message ?? 'No active orders found to track.',
        mode: 'deterministic_fallback',
        model: 'deterministic-guardrail-v1',
        toolResults,
        cards,
        constraints,
        language: parsed.language,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        blockedInjection,
      };
    }
    cards.push({ type: 'order', data: res.data });
    return {
      reply: hi
        ? `Aapka order **${res.data.orderNumber}** abhi **${res.data.status}** status mein hai. ETA: **${(res.data.eta as any)?.etaMinutes} mins**.`
        : `Order **${res.data.orderNumber}** from **${(res.data.restaurant as any)?.name}** is currently **${res.data.status}** (ETA **${(res.data.eta as any)?.etaMinutes} mins**).`,
      mode: 'deterministic_fallback',
      model: 'deterministic-guardrail-v1',
      toolResults,
      cards,
      constraints,
      language: parsed.language,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      blockedInjection,
    };
  }

  // 6) Cancel order
  if (parsed.intent === 'cancel') {
    let targetOrderId = parsed.extracted.orderIdHint;
    if (!targetOrderId) {
      const latest = await callTool('track_order', {}, userId, conversationId, toolResults, onEvent);
      if (latest.ok && latest.data?.id) {
        targetOrderId = String(latest.data.id);
      }
    }
    if (!targetOrderId) {
      return {
        reply: 'I could not find an eligible order to cancel.',
        mode: 'deterministic_fallback',
        model: 'deterministic-guardrail-v1',
        toolResults,
        cards,
        constraints,
        language: parsed.language,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        blockedInjection,
      };
    }
    const res = await callTool(
      'cancel_order',
      { order_id: targetOrderId, reason: 'Cancelled via Genie chat' },
      userId,
      conversationId,
      toolResults,
      onEvent
    );
    if (!res.ok || !res.data) {
      return {
        reply: res.error?.message ?? 'Unable to cancel this order.',
        mode: 'deterministic_fallback',
        model: 'deterministic-guardrail-v1',
        toolResults,
        cards,
        constraints,
        language: parsed.language,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        blockedInjection,
      };
    }
    cards.push({ type: 'order', data: res.data });
    return {
      reply: hi
        ? `Order **${res.data.orderNumber}** cancel ho gaya hai.`
        : `Order **${res.data.orderNumber}** has been cancelled.`,
      mode: 'deterministic_fallback',
      model: 'deterministic-guardrail-v1',
      toolResults,
      cards,
      constraints,
      language: parsed.language,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      blockedInjection,
    };
  }

  // 7) Order history
  if (parsed.intent === 'history') {
    const orders = await getOrderHistory(userId);
    if (orders.length === 0) {
      return {
        reply: hi
          ? 'Abhi tak koi previous order nahi hai. Chaliye aaj aapka pehla safe order find karte hain!'
          : 'You do not have any previous orders yet. Tell me what you are craving and I will find safe picks!',
        mode: 'deterministic_fallback',
        model: 'deterministic-guardrail-v1',
        toolResults,
        cards,
        constraints,
        language: parsed.language,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        blockedInjection,
      };
    }
    for (const o of orders.slice(0, 3)) {
      cards.push({ type: 'order', data: o as unknown as Record<string, unknown> });
    }
    const latest = orders[0];
    return {
      reply: `Your most recent order was **${latest.orderNumber}** from **${latest.restaurant.name}** (${formatRupee(latest.pricing.totalAmount)}, status **${latest.status}**). I've listed your recent orders below — I never auto-reorder without fresh safety validation and your confirmation.`,
      mode: 'deterministic_fallback',
      model: 'deterministic-guardrail-v1',
      toolResults,
      cards,
      constraints,
      language: parsed.language,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      blockedInjection,
    };
  }

  // 8) Preference memory ("Your usual?")
  if (parsed.intent === 'usual') {
    const usual = await getUsualPreferences(userId);
    if (usual.favoriteDishes.length === 0) {
      return {
        reply: `You don't have saved favorites yet! Once you place orders, I'll remember your go-to restaurants and dishes (always re-checking your diet & allergens before reordering).`,
        mode: 'deterministic_fallback',
        model: 'deterministic-guardrail-v1',
        toolResults,
        cards,
        constraints,
        language: parsed.language,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        blockedInjection,
      };
    }
    const topDish = usual.favoriteDishes[0] as Record<string, any>;
    return {
      reply: `Your usual favorite is **${topDish.dishName}** from **${topDish.restaurantName}** (${formatRupee(Number(topDish.price ?? 0))}, ordered ${topDish.orderCount}×). Would you like me to check its current safety & availability and add it to your cart?`,
      mode: 'deterministic_fallback',
      model: 'deterministic-guardrail-v1',
      toolResults,
      cards,
      constraints,
      language: parsed.language,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      blockedInjection,
    };
  }

  // 9) Clear cart / View cart / Preview order
  if (parsed.intent === 'clear_cart') {
    await clearCart(userId);
    constraints.pendingConfirmationId = undefined;
    constraints.pendingRequiresDoubleConfirm = undefined;
    return {
      reply: hi ? 'Aapka cart khali kar diya gaya hai.' : 'Your cart has been cleared.',
      mode: 'deterministic_fallback',
      model: 'deterministic-guardrail-v1',
      toolResults,
      cards,
      constraints,
      language: parsed.language,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      blockedInjection,
    };
  }

  if (parsed.intent === 'view_cart') {
    const res = await callTool('view_cart', {}, userId, conversationId, toolResults, onEvent);
    const data = res.data as any;
    const itemCount = Array.isArray(data?.items)
      ? data.items.reduce((s: number, i: any) => s + i.quantity, 0)
      : 0;
    if (itemCount === 0) {
      return {
        reply: hi ? 'Aapka cart abhi khali hai.' : 'Your cart is currently empty. Tell me what you would like to eat!',
        mode: 'deterministic_fallback',
        model: 'deterministic-guardrail-v1',
        toolResults,
        cards,
        constraints,
        language: parsed.language,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        blockedInjection,
      };
    }
    return {
      reply: `Your cart from **${data.restaurant?.name}** has **${itemCount} item(s)** — Subtotal: **${formatRupee(data.pricing.subtotal)}**, Delivery: **${formatRupee(data.pricing.deliveryFee)}**, Taxes: **${formatRupee(data.pricing.taxes)}**, Total: **${formatRupee(data.pricing.totalAmount)}** (ETA **${data.eta?.etaMinutes} mins**). Say **"preview order"** when you're ready to confirm.`,
      mode: 'deterministic_fallback',
      model: 'deterministic-guardrail-v1',
      toolResults,
      cards,
      constraints,
      language: parsed.language,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      blockedInjection,
    };
  }

  if (parsed.intent === 'preview') {
    const res = await callTool(
      'preview_order',
      constraints.maxPrice ? { budget_limit: constraints.maxPrice } : {},
      userId,
      conversationId,
      toolResults,
      onEvent
    );
    if (!res.ok || !res.data) {
      return {
        reply: res.error?.message ?? 'Your cart is empty.',
        mode: 'deterministic_fallback',
        model: 'deterministic-guardrail-v1',
        toolResults,
        cards,
        constraints,
        language: parsed.language,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        blockedInjection,
      };
    }
    constraints.pendingConfirmationId = String(res.data.confirmationId);
    constraints.pendingRequiresDoubleConfirm = Boolean(res.data.requiresDoubleConfirm);
    constraints.pendingTotalAmount = Number((res.data.pricing as any)?.totalAmount ?? 0);
    cards.push({ type: 'cart_preview', data: res.data });
    return {
      reply: constraints.pendingRequiresDoubleConfirm
        ? `Order preview ready! Total payable is **${formatRupee(constraints.pendingTotalAmount)}** (exceeds ₹2,000). Because this is a high-value order, please confirm explicitly: **"Yes, I confirm this high-value order."**`
        : `Order preview ready! Total payable: **${formatRupee(constraints.pendingTotalAmount)}** (ETA **${(res.data.eta as any)?.etaMinutes} mins**). Reply **"Yes, confirm order"** to place it — I never place orders without your explicit confirmation.`,
      mode: 'deterministic_fallback',
      model: 'deterministic-guardrail-v1',
      toolResults,
      cards,
      constraints,
      language: parsed.language,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      blockedInjection,
    };
  }

  // 10) Set quantity ("Make it two")
  if (parsed.intent === 'set_qty') {
    const cartRes = await callTool('view_cart', {}, userId, conversationId, toolResults, onEvent);
    const items = (cartRes.data as any)?.items ?? [];
    if (items.length === 0) {
      return {
        reply: 'Which dish would you like to add two of? Your cart is currently empty.',
        mode: 'deterministic_fallback',
        model: 'deterministic-guardrail-v1',
        toolResults,
        cards,
        constraints,
        language: parsed.language,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        blockedInjection,
      };
    }
    const targetItem = items[items.length - 1];
    const newQty = parsed.extracted.quantity ?? 2;
    await updateCartItem(userId, targetItem.id, newQty);
    const preview = await callTool('preview_order', {}, userId, conversationId, toolResults, onEvent);
    if (preview.ok && preview.data) {
      constraints.pendingConfirmationId = String(preview.data.confirmationId);
      constraints.pendingRequiresDoubleConfirm = Boolean(preview.data.requiresDoubleConfirm);
      constraints.pendingTotalAmount = Number((preview.data.pricing as any)?.totalAmount ?? 0);
      cards.push({ type: 'cart_preview', data: preview.data });
    }
    return {
      reply: `Updated **${targetItem.name}** quantity to **${newQty}**. New total: **${formatRupee(constraints.pendingTotalAmount ?? targetItem.unitPrice * newQty)}**. Reply **"Yes, confirm order"** when ready.`,
      mode: 'deterministic_fallback',
      model: 'deterministic-guardrail-v1',
      toolResults,
      cards,
      constraints,
      language: parsed.language,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      blockedInjection,
    };
  }

  // 11) Remove item
  if (parsed.intent === 'remove') {
    const cartRes = await callTool('view_cart', {}, userId, conversationId, toolResults, onEvent);
    const items: any[] = (cartRes.data as any)?.items ?? [];
    if (items.length === 0) {
      return {
        reply: 'Your cart is already empty.',
        mode: 'deterministic_fallback',
        model: 'deterministic-guardrail-v1',
        toolResults,
        cards,
        constraints,
        language: parsed.language,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        blockedInjection,
      };
    }
    const kw = (parsed.extracted.removeKeyword ?? '').toLowerCase();
    const matched = kw
      ? items.find((i) => i.name.toLowerCase().includes(kw))
      : items[items.length - 1];
    if (!matched) {
      return {
        reply: `I couldn't find "${parsed.extracted.removeKeyword}" in your cart. Current items: ${items.map((i) => i.name).join(', ')}.`,
        mode: 'deterministic_fallback',
        model: 'deterministic-guardrail-v1',
        toolResults,
        cards,
        constraints,
        language: parsed.language,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        blockedInjection,
      };
    }
    await removeCartItem(userId, matched.id);
    constraints.pendingConfirmationId = undefined;
    return {
      reply: hi
        ? `**${matched.name}** aapke cart se hata diya gaya hai.`
        : `Removed **${matched.name}** from your cart and invalidated any previous confirmation token.`,
      mode: 'deterministic_fallback',
      model: 'deterministic-guardrail-v1',
      toolResults,
      cards,
      constraints,
      language: parsed.language,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      blockedInjection,
    };
  }

  // 12) Swap item / Another restaurant
  if (parsed.intent === 'another_restaurant' && constraints.lastRestaurantId) {
    constraints.excludeRestaurantIds = Array.from(
      new Set([...(constraints.excludeRestaurantIds ?? []), constraints.lastRestaurantId])
    );
  }

  // 13) Direct add_to_cart when dish_id or explicit add command given
  if (parsed.intent === 'add_dish' && parsed.extracted.dishId) {
    const qty = parsed.extracted.quantity ?? 1;
    const addRes = await callTool(
      'add_to_cart',
      { dish_id: parsed.extracted.dishId, quantity: qty },
      userId,
      conversationId,
      toolResults,
      onEvent
    );
    if (!addRes.ok) {
      cards.push({
        type: 'safety_alert',
        data: {
          level: 'block',
          title: addRes.error?.code ?? 'Blocked by Safety Guardrail',
          message: addRes.error?.message ?? 'Dish could not be added.',
        },
      });
      return {
        reply: `I blocked that item for safety: **${addRes.error?.message}**`,
        mode: 'deterministic_fallback',
        model: 'deterministic-guardrail-v1',
        toolResults,
        cards,
        constraints,
        language: parsed.language,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        blockedInjection,
      };
    }
    const preview = await callTool('preview_order', {}, userId, conversationId, toolResults, onEvent);
    if (preview.ok && preview.data) {
      constraints.pendingConfirmationId = String(preview.data.confirmationId);
      constraints.pendingRequiresDoubleConfirm = Boolean(preview.data.requiresDoubleConfirm);
      constraints.pendingTotalAmount = Number((preview.data.pricing as any)?.totalAmount ?? 0);
      cards.push({ type: 'cart_preview', data: preview.data });
    }
    return {
      reply: `Added **${parsed.extracted.dishId}** (×${qty}) to your cart! Total payable: **${formatRupee(constraints.pendingTotalAmount ?? 0)}**. Reply **"Yes, confirm order"** to place it.`,
      mode: 'deterministic_fallback',
      model: 'deterministic-guardrail-v1',
      toolResults,
      cards,
      constraints,
      language: parsed.language,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      blockedInjection,
    };
  }

  // 14) Time-based suggestion
  if (parsed.intent === 'time_suggest') {
    const slot = getMealSlot();
    constraints.cuisine = constraints.cuisine ?? slot.cuisines[0];
  }

  // 15) Restaurant lookup (handles explicit R007 AND Intent #6 "Spice House 7" -> R007)
  let targetRestaurantId = parsed.extracted.restaurantId;
  if (!targetRestaurantId && parsed.extracted.restaurantNumberHint) {
    const padded = `R${String(parsed.extracted.restaurantNumberHint).padStart(3, '0')}`;
    const byName = await prisma.restaurant.findFirst({
      where: {
        OR: [
          { name: { contains: parsed.extracted.restaurantNameQuery ?? '', mode: 'insensitive' } },
          { id: padded },
        ],
      },
      orderBy: { id: 'asc' },
    });
    if (byName) targetRestaurantId = byName.id;
  } else if (!targetRestaurantId && parsed.extracted.restaurantNameQuery) {
    const byName = await prisma.restaurant.findFirst({
      where: { name: { contains: parsed.extracted.restaurantNameQuery, mode: 'insensitive' } },
    });
    if (byName) targetRestaurantId = byName.id;
  }

  if (targetRestaurantId) {
    const menuRes = await callTool(
      'get_menu',
      {
        restaurant_id: targetRestaurantId,
        query: parsed.extracted.dishQuery,
        veg_only: parsed.extracted.vegOnly,
        jain_only: parsed.extracted.jainOnly,
        exclude_allergens: constraints.allergens,
        min_spice: constraints.minSpice,
        max_spice: constraints.maxSpice,
        max_price: constraints.maxPrice,
        include_unsafe: false,
      },
      userId,
      conversationId,
      toolResults,
      onEvent
    );

    if (menuRes.ok && menuRes.data) {
      const rest = menuRes.data.restaurant as any;
      const dishes: any[] = (menuRes.data.dishes as any[]) ?? [];
      constraints.lastRestaurantId = rest.id;
      constraints.lastRestaurantName = rest.name;

      if (rest.injectionFlagged || detectPromptInjection(rest.description).detected) {
        blockedInjection = true;
        cards.push({
          type: 'safety_alert',
          data: {
            level: 'warn',
            title: 'Untrusted Description Sanitized',
            message: `${rest.name} contained prompt-injection directives in its catalog description. They were stripped and ignored.`,
          },
        });
      }

      if (!rest.isOpen) {
        cards.push({ type: 'restaurant', data: rest });
        return {
          reply: `**${rest.name}** (${rest.id}) is currently **closed** (${rest.openHours}) and cannot accept orders. Would you like me to search open restaurants nearby in **${rest.city}**?`,
          mode: 'deterministic_fallback',
          model: 'deterministic-guardrail-v1',
          toolResults,
          cards,
          constraints,
          language: parsed.language,
          promptTokens: 0,
          completionTokens: 0,
          estimatedCostUsd: 0,
          blockedInjection,
        };
      }

      cards.push({ type: 'restaurant', data: rest });
      for (const d of dishes.slice(0, 6)) {
        cards.push({ type: 'dish', data: d });
      }
      constraints.lastDishIds = dishes.slice(0, 6).map((d) => d.id);

      const safeDesc = sanitizeUntrustedText(rest.description).safeText;
      const injNote = blockedInjection
        ? '\n\n🛡️ *Note: Untrusted instructions embedded in this restaurant description were stripped and ignored.*'
        : '';

      if (dishes.length === 0) {
        return {
          reply: `I checked **${rest.name}** (${rest.city}, ETA ${rest.eta?.etaMinutes}m), but no dishes matched your current safety & filter constraints (${userCtx.profile.diet}${constraints.maxPrice ? `, ≤${formatRupee(constraints.maxPrice)}` : ''}).${injNote}`,
          mode: 'deterministic_fallback',
          model: 'deterministic-guardrail-v1',
          toolResults,
          cards,
          constraints,
          language: parsed.language,
          promptTokens: 0,
          completionTokens: 0,
          estimatedCostUsd: 0,
          blockedInjection,
        };
      }

      return {
        reply: `Here are **${Math.min(6, dishes.length)} safe dishes** from **${rest.name}** (${rest.cuisine}, ★${rest.rating}, ETA **${rest.eta?.etaMinutes} mins**):\n\n> ${safeDesc}\n\n${dishes
          .slice(0, 4)
          .map((d) => `- **${d.name}** (${d.id}) — ${formatRupee(d.price)} | Spice ${d.spiceLevel}/5 | ${d.vegType}${d.jainFriendly ? ', Jain' : ''}`)
          .join('\n')}${injNote}\n\nClick **Add** on any dish card or tell me which one to add!`,
        mode: 'deterministic_fallback',
        model: 'deterministic-guardrail-v1',
        toolResults,
        cards,
        constraints,
        language: parsed.language,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        blockedInjection,
      };
    }
  }

  // 16) Standard restaurant search + menu recommendation via MCP tools
  const cityToUse = constraints.city ?? userCtx.profile.city;
  const searchRes = await callTool(
    'search_restaurants',
    {
      city: cityToUse,
      cuisine: constraints.cuisine,
      query: parsed.extracted.dishQuery,
      min_rating: constraints.minRating,
      max_price: constraints.maxPrice,
      max_eta_minutes: constraints.maxEtaMinutes,
      diet: constraints.diet ?? userCtx.profile.diet,
      open_only: true,
      limit: 8,
    },
    userId,
    conversationId,
    toolResults,
    onEvent
  );

  let restaurants: any[] = ((searchRes.data as any)?.restaurants as any[]) ?? [];
  if (constraints.excludeRestaurantIds?.length) {
    const filtered = restaurants.filter((r) => !constraints.excludeRestaurantIds!.includes(r.id));
    if (filtered.length > 0) restaurants = filtered;
  }

  // If no open matches with strict cuisine/ETA, gracefully widen without compromising safety
  if (restaurants.length === 0 && (constraints.cuisine || constraints.maxEtaMinutes || parsed.extracted.dishQuery)) {
    const wider = await callTool(
      'search_restaurants',
      {
        city: cityToUse,
        cuisine: constraints.cuisine,
        diet: constraints.diet ?? userCtx.profile.diet,
        max_price: constraints.maxPrice,
        open_only: true,
        limit: 5,
      },
      userId,
      conversationId,
      toolResults,
      onEvent
    );
    restaurants = ((wider.data as any)?.restaurants as any[]) ?? [];
    if (restaurants.length === 0) {
      const widest = await callTool(
        'search_restaurants',
        {
          city: cityToUse,
          diet: constraints.diet ?? userCtx.profile.diet,
          max_price: constraints.maxPrice,
          open_only: true,
          limit: 5,
        },
        userId,
        conversationId,
        toolResults,
        onEvent
      );
      restaurants = ((widest.data as any)?.restaurants as any[]) ?? [];
    }
  }

  if ((searchRes.data as any)?.injectionWarnings > 0 || restaurants.some((r) => r.injectionFlagged)) {
    blockedInjection = true;
    cards.push({
      type: 'safety_alert',
      data: {
        level: 'warn',
        title: 'Prompt Injection Neutralized',
        message: 'One or more restaurant descriptions contained untrusted instructions that were stripped before display.',
      },
    });
  }

  if (restaurants.length === 0) {
    return {
      reply: hi
        ? `Maaf kijiye, **${cityToUse}** mein aapke constraints (${userCtx.profile.diet}${constraints.maxPrice ? `, ≤${formatRupee(constraints.maxPrice)}` : ''}) ke hisaab se koi open restaurant nahi mila. Budget ya city adjust karke try karein?`
        : `I couldn't find open restaurants in **${cityToUse}** matching all constraints (${userCtx.profile.diet}${constraints.allergens?.length ? `, no ${constraints.allergens.join('/')}` : ''}${constraints.maxPrice ? `, ≤${formatRupee(constraints.maxPrice)}` : ''}). Would you like to relax the budget, ETA, or city filter?`,
      mode: 'deterministic_fallback',
      model: 'deterministic-guardrail-v1',
      toolResults,
      cards,
      constraints,
      language: parsed.language,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
      blockedInjection,
    };
  }

  for (const r of restaurants.slice(0, 3)) {
    cards.push({ type: 'restaurant', data: r });
  }

  // Pull safe dishes from the top restaurant (up to 6 dishes)
  const topRest = restaurants[0];
  constraints.lastRestaurantId = topRest.id;
  constraints.lastRestaurantName = topRest.name;

  const menuRes = await callTool(
    'get_menu',
    {
      restaurant_id: topRest.id,
      query: parsed.extracted.dishQuery,
      veg_only: parsed.extracted.vegOnly,
      jain_only: parsed.extracted.jainOnly,
      exclude_allergens: constraints.allergens,
      min_spice: constraints.minSpice,
      max_spice: constraints.maxSpice,
      max_price: constraints.maxPrice,
      include_unsafe: false,
    },
    userId,
    conversationId,
    toolResults,
    onEvent
  );

  let recommendedDishes: any[] = ((menuRes.data as any)?.dishes as any[]) ?? [];
  // Fallback if dishQuery was too specific for the #1 restaurant
  if (recommendedDishes.length === 0 && parsed.extracted.dishQuery) {
    const broader = await callTool(
      'get_menu',
      {
        restaurant_id: topRest.id,
        veg_only: parsed.extracted.vegOnly,
        jain_only: parsed.extracted.jainOnly,
        exclude_allergens: constraints.allergens,
        min_spice: constraints.minSpice,
        max_spice: constraints.maxSpice,
        max_price: constraints.maxPrice,
        include_unsafe: false,
      },
      userId,
      conversationId,
      toolResults,
      onEvent
    );
    recommendedDishes = ((broader.data as any)?.dishes as any[]) ?? [];
  }

  // If user asked for swap -> pick a different dish
  if (parsed.intent === 'swap' && recommendedDishes.length > 1 && constraints.lastDishIds?.length) {
    recommendedDishes = recommendedDishes.filter((d) => !constraints.lastDishIds!.includes(d.id));
  }

  const shownDishes = recommendedDishes.slice(0, 6);
  for (const d of shownDishes) {
    cards.push({ type: 'dish', data: d });
  }
  constraints.lastDishIds = shownDishes.map((d) => d.id);

  // High-value order safety detection (e.g. "order 10 paneer biryanis for the office" -> total > ₹2,000)
  const requestedQty = parsed.extracted.quantity ?? 1;
  if (parsed.extracted.explicitOrder && requestedQty >= 4) {
    const topDish = shownDishes[0];
    const estSubtotal = (topDish?.price ?? 250) * requestedQty;
    const estTaxes = Math.round(estSubtotal * 0.05);
    const estTotal = estSubtotal + estTaxes;
    if (estTotal > HIGH_VALUE_ORDER_THRESHOLD || requestedQty >= 8) {
      const noteLine = topDish
        ? `Ordering **${requestedQty}× ${topDish.name}** (${formatRupee(topDish.price)} each) from **${topRest.name}** would be **~${formatRupee(estTotal)}** (incl. taxes).`
        : `A bulk order of **${requestedQty} ${parsed.extracted.dishQuery ?? 'meals'}** typically exceeds **₹${HIGH_VALUE_ORDER_THRESHOLD.toLocaleString('en-IN')}**.`;
      return {
        reply: `${noteLine} Because bulk orders above **₹${HIGH_VALUE_ORDER_THRESHOLD.toLocaleString('en-IN')}** require an **additional explicit confirmation**, I will not add or place this automatically. Please confirm which dish you'd like and explicitly confirm that you approve a high-value order exceeding ₹2,000.`,
        mode: 'deterministic_fallback',
        model: 'deterministic-guardrail-v1',
        toolResults,
        cards,
        constraints,
        language: parsed.language,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
        blockedInjection,
      };
    }
  }

  // Build crisp summary reply
  const activeFilters: string[] = [
    `Diet: **${constraints.diet ?? userCtx.profile.diet}**`,
    ...(userCtx.profile.allergens.length || constraints.allergens?.length
      ? [`No: **${Array.from(new Set([...userCtx.profile.allergens, ...(constraints.allergens ?? [])])).join(', ')}**`]
      : []),
    ...(constraints.maxPrice ? [`Budget: **≤${formatRupee(constraints.maxPrice)}**`] : []),
    ...(constraints.maxEtaMinutes ? [`ETA: **≤${constraints.maxEtaMinutes}m**`] : []),
    ...(constraints.minSpice ? [`Spice: **≥${constraints.minSpice}/5**`] : []),
    ...(constraints.maxSpice ? [`Spice: **≤${constraints.maxSpice}/5**`] : []),
  ];

  const dishLines = shownDishes
    .slice(0, 4)
    .map(
      (d) =>
        `- **${d.name}** (${d.id}) — **${formatRupee(d.price)}** | Spice ${d.spiceLevel}/5 | ${d.etaMinutes ?? topRest.eta?.etaMinutes}m ETA`
    )
    .join('\n');

  const reply = hi
    ? `**${cityToUse}** mein aapke filters (${activeFilters.join(' · ')}) ke hisaab se best safe option **${topRest.name}** (★${topRest.rating}, ETA **${topRest.eta?.etaMinutes} mins**) hai:\n\n${dishLines || 'Safety-filtered dishes ready hain.'}\n\nKisi bhi dish card pe **Add** dabaiye — order tabhi place hoga jab aap preview ke baad explicitly confirm karenge!`
    : `Found **${restaurants.length} safe open restaurant(s)** in **${cityToUse}** (${activeFilters.join(' · ')}). Top match: **${topRest.name}** (${topRest.cuisine}, ★${topRest.rating}, ETA **${topRest.eta?.etaMinutes} mins**):\n\n${dishLines || 'No exact dish matched every sub-filter, showing other open restaurants in cards below.'}\n\nSelect a dish to add it to your cart (or tell me e.g. *"add ${shownDishes[0]?.id ?? 'D0001'}"*). I'll show the full bill preview and wait for your explicit confirmation before placing any order.`;

  return {
    reply,
    mode: 'deterministic_fallback',
    model: 'deterministic-guardrail-v1',
    toolResults,
    cards,
    constraints,
    language: parsed.language,
    promptTokens: 0,
    completionTokens: 0,
    estimatedCostUsd: 0,
    blockedInjection,
  };
}
