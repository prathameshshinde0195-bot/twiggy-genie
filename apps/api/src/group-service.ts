import crypto from 'node:crypto';
import { prisma } from '@twiggy/database';
import {
  HIGH_VALUE_ORDER_THRESHOLD,
  calculateDeliveryEta,
  calculatePriceBreakdown,
  getCityCentroid,
  normalizeAllergens,
  normalizeCity,
  validateDishForProfile,
  type GuardrailViolation,
} from '@twiggy/shared';
import { CommerceError, getUserContext } from '@twiggy/mcp-server';

function makeGroupCode(): string {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

export async function createGroupOrder(
  ownerId: string,
  params: { name: string; city: string; budgetLimit?: number; restaurantId?: string }
) {
  const userCtx = await getUserContext(ownerId);
  const city = normalizeCity(params.city || userCtx.profile.city);
  const expiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000);

  if (params.restaurantId) {
    const rest = await prisma.restaurant.findUnique({ where: { id: params.restaurantId } });
    if (!rest) throw new CommerceError('RESTAURANT_NOT_FOUND', 'Restaurant not found.', 404);
    if (!rest.isOpen) throw new CommerceError('RESTAURANT_CLOSED', 'Cannot start a group order for a closed restaurant.', 409);
  }

  const group = await prisma.groupOrder.create({
    data: {
      code: makeGroupCode(),
      name: params.name.trim(),
      ownerId,
      city,
      budgetLimit: params.budgetLimit ?? null,
      restaurantId: params.restaurantId ?? null,
      expiresAt,
      members: {
        create: {
          userId: ownerId,
          diet: userCtx.profile.diet,
          allergens: userCtx.profile.allergens,
          budget: userCtx.profile.defaultBudget,
        },
      },
    },
    include: {
      members: { include: { user: { select: { id: true, name: true, email: true } } } },
      items: { include: { dish: { include: { restaurant: true } }, user: { select: { id: true, name: true } } } },
    },
  });

  return formatGroupOrder(group);
}

export async function listMyGroupOrders(userId: string) {
  const groups = await prisma.groupOrder.findMany({
    where: {
      OR: [{ ownerId: userId }, { members: { some: { userId } } }],
    },
    orderBy: { createdAt: 'desc' },
    include: {
      members: { include: { user: { select: { id: true, name: true, email: true } } } },
      items: { include: { dish: { include: { restaurant: true } }, user: { select: { id: true, name: true } } } },
    },
    take: 25,
  });
  return groups.map(formatGroupOrder);
}

export async function getGroupOrderByCode(code: string, userId: string) {
  const group = await prisma.groupOrder.findUnique({
    where: { code: code.toUpperCase() },
    include: {
      members: { include: { user: { select: { id: true, name: true, email: true } } } },
      items: { include: { dish: { include: { restaurant: true } }, user: { select: { id: true, name: true } } } },
    },
  });
  if (!group) throw new CommerceError('GROUP_NOT_FOUND', 'Group order link not found.', 404);
  const isMember = group.ownerId === userId || group.members.some((m) => m.userId === userId);
  return {
    ...formatGroupOrder(group),
    isMember,
    isOwner: group.ownerId === userId,
  };
}

export async function joinGroupOrder(code: string, userId: string) {
  const userCtx = await getUserContext(userId);
  const group = await prisma.groupOrder.findUnique({ where: { code: code.toUpperCase() } });
  if (!group) throw new CommerceError('GROUP_NOT_FOUND', 'Group order link not found.', 404);
  if (group.status !== 'OPEN') {
    throw new CommerceError('GROUP_CLOSED', 'This group order is no longer open for joining.', 409);
  }
  await prisma.groupOrderMember.upsert({
    where: { groupOrderId_userId: { groupOrderId: group.id, userId } },
    update: {
      diet: userCtx.profile.diet,
      allergens: userCtx.profile.allergens,
      budget: userCtx.profile.defaultBudget,
    },
    create: {
      groupOrderId: group.id,
      userId,
      diet: userCtx.profile.diet,
      allergens: userCtx.profile.allergens,
      budget: userCtx.profile.defaultBudget,
    },
  });
  return getGroupOrderByCode(code, userId);
}

export async function addGroupOrderItem(
  code: string,
  userId: string,
  params: { dishId: string; quantity: number; notes?: string }
) {
  const group = await prisma.groupOrder.findUnique({
    where: { code: code.toUpperCase() },
    include: { members: true, items: true },
  });
  if (!group) throw new CommerceError('GROUP_NOT_FOUND', 'Group order not found.', 404);
  if (group.status !== 'OPEN') throw new CommerceError('GROUP_CLOSED', 'Group order is locked or completed.', 409);

  const member = group.members.find((m) => m.userId === userId);
  if (!member) {
    throw new CommerceError('NOT_GROUP_MEMBER', 'Join this group order first before adding items.', 403);
  }

  const dish = await prisma.dish.findUnique({
    where: { id: params.dishId },
    include: { restaurant: true },
  });
  if (!dish) throw new CommerceError('DISH_NOT_FOUND', 'Dish not found.', 404);
  if (!dish.restaurant.isOpen) {
    throw new CommerceError('RESTAURANT_CLOSED', `${dish.restaurant.name} is closed.`, 409);
  }
  if (group.restaurantId && group.restaurantId !== dish.restaurantId && group.items.length > 0) {
    throw new CommerceError(
      'CROSS_RESTAURANT_GROUP',
      'All items in a group order must come from the same restaurant.',
      409
    );
  }

  // Revalidate allergen & diet safety across ALL group members so shared meals stay safe for everyone
  const combinedAllergens = normalizeAllergens(group.members.flatMap((m) => m.allergens));
  const ownCheck = validateDishForProfile(
    { diet: member.diet, allergens: member.allergens },
    {
      id: dish.id,
      name: dish.name,
      vegType: dish.vegType,
      jainFriendly: dish.jainFriendly,
      allergens: dish.allergens,
      allergenDataVerified: dish.allergenDataVerified,
    }
  );
  if (!ownCheck.safe) {
    throw new CommerceError(ownCheck.violations[0].code, ownCheck.violations[0].message, 422, {
      violations: ownCheck.violations,
    });
  }
  const sharedAllergenCheck = validateDishForProfile(
    { diet: 'nonveg', allergens: combinedAllergens },
    {
      id: dish.id,
      name: dish.name,
      vegType: dish.vegType,
      jainFriendly: dish.jainFriendly,
      allergens: dish.allergens,
      allergenDataVerified: dish.allergenDataVerified,
    }
  );
  if (!sharedAllergenCheck.safe) {
    throw new CommerceError(
      'GROUP_ALLERGEN_CONFLICT',
      `Blocked for group safety: ${sharedAllergenCheck.violations[0].message}`,
      422,
      { combinedAllergens, violations: sharedAllergenCheck.violations }
    );
  }

  await prisma.$transaction(async (tx) => {
    const existing = await tx.groupOrderItem.findUnique({
      where: {
        groupOrderId_userId_dishId: {
          groupOrderId: group.id,
          userId,
          dishId: dish.id,
        },
      },
    });
    if (existing) {
      await tx.groupOrderItem.update({
        where: { id: existing.id },
        data: { quantity: Math.min(25, existing.quantity + params.quantity), notes: params.notes ?? existing.notes },
      });
    } else {
      await tx.groupOrderItem.create({
        data: {
          groupOrderId: group.id,
          userId,
          dishId: dish.id,
          quantity: params.quantity,
          notes: params.notes ?? null,
        },
      });
    }
    if (!group.restaurantId) {
      await tx.groupOrder.update({
        where: { id: group.id },
        data: { restaurantId: dish.restaurantId },
      });
    }
  }, { maxWait: 10_000, timeout: 25_000 });

  return getGroupOrderByCode(code, userId);
}

export async function removeGroupOrderItem(code: string, userId: string, itemId: string) {
  const group = await prisma.groupOrder.findUnique({ where: { code: code.toUpperCase() } });
  if (!group) throw new CommerceError('GROUP_NOT_FOUND', 'Group order not found.', 404);
  const item = await prisma.groupOrderItem.findFirst({
    where: { id: itemId, groupOrderId: group.id },
  });
  if (!item) throw new CommerceError('ITEM_NOT_FOUND', 'Group item not found.', 404);
  if (item.userId !== userId && group.ownerId !== userId) {
    throw new CommerceError('FORBIDDEN', 'Only the item owner or group owner can remove this item.', 403);
  }
  await prisma.groupOrderItem.delete({ where: { id: item.id } });
  const remaining = await prisma.groupOrderItem.count({ where: { groupOrderId: group.id } });
  if (remaining === 0) {
    await prisma.groupOrder.update({ where: { id: group.id }, data: { restaurantId: null } });
  }
  return getGroupOrderByCode(code, userId);
}

export async function placeGroupOrder(
  code: string,
  ownerId: string,
  params: { confirmed: boolean; highValueConfirmed?: boolean; paymentMethod?: string }
) {
  if (!params.confirmed) {
    throw new CommerceError('CONFIRMATION_REQUIRED', 'Explicit confirmation is required to place the group order.', 400);
  }

  return prisma.$transaction(async (tx) => {
    const group = await tx.groupOrder.findUnique({
      where: { code: code.toUpperCase() },
      include: {
        members: true,
        items: { include: { dish: { include: { restaurant: true } } } },
      },
    });
    if (!group) throw new CommerceError('GROUP_NOT_FOUND', 'Group order not found.', 404);
    if (group.ownerId !== ownerId) {
      throw new CommerceError('FORBIDDEN', 'Only the group owner can confirm and place the final group order.', 403);
    }
    if (group.status !== 'OPEN') {
      throw new CommerceError('GROUP_CLOSED', 'Group order has already been placed or closed.', 409);
    }
    if (group.items.length === 0) {
      throw new CommerceError('EMPTY_GROUP_CART', 'Group order has no items yet.', 400);
    }

    const restaurant = group.items[0].dish.restaurant;
    if (!restaurant.isOpen) {
      throw new CommerceError('RESTAURANT_CLOSED', `${restaurant.name} is closed.`, 409);
    }

    // Revalidate allergens & diets for every participant before ordering
    const combinedAllergens = normalizeAllergens(group.members.flatMap((m) => m.allergens));
    let subtotal = 0;
    let maxPrep = 15;
    for (const item of group.items) {
      const member = group.members.find((m) => m.userId === item.userId);
      const v1 = validateDishForProfile(
        { diet: member?.diet ?? 'veg', allergens: combinedAllergens },
        {
          id: item.dish.id,
          name: item.dish.name,
          vegType: item.dish.vegType,
          jainFriendly: item.dish.jainFriendly,
          allergens: item.dish.allergens,
          allergenDataVerified: item.dish.allergenDataVerified,
        }
      );
      if (!v1.safe) {
        throw new CommerceError(v1.violations[0].code, `Group safety check failed: ${v1.violations[0].message}`, 422);
      }
      subtotal += item.dish.price * item.quantity;
      if (item.dish.prepMinutes > maxPrep) maxPrep = item.dish.prepMinutes;
    }

    const ownerCoords = getCityCentroid(group.city);
    const eta = calculateDeliveryEta(restaurant.lat, restaurant.lng, ownerCoords.lat, ownerCoords.lng, maxPrep);
    const pricing = calculatePriceBreakdown(subtotal, eta.distanceKm);

    if (pricing.totalAmount > HIGH_VALUE_ORDER_THRESHOLD && !params.highValueConfirmed) {
      throw new CommerceError(
        'HIGH_VALUE_CONFIRM_REQUIRED',
        `Group order total ₹${pricing.totalAmount} exceeds ₹${HIGH_VALUE_ORDER_THRESHOLD}. Explicit highValueConfirmed=true is required.`,
        422
      );
    }

    const orderNumber = `TG-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const order = await tx.order.create({
      data: {
        orderNumber,
        userId: ownerId,
        restaurantId: restaurant.id,
        status: 'PLACED',
        subtotal: pricing.subtotal,
        deliveryFee: pricing.deliveryFee,
        taxes: pricing.taxes,
        totalAmount: pricing.totalAmount,
        distanceKm: eta.distanceKm,
        prepMinutes: eta.prepMinutes,
        travelMinutes: eta.travelMinutes,
        etaMinutes: eta.etaMinutes,
        deliveryAddressText: `Group Order (${group.name}) - ${group.city}`,
        deliveryLat: ownerCoords.lat,
        deliveryLng: ownerCoords.lng,
        paymentMethod: params.paymentMethod ?? 'UPI',
        highValueConfirmed: Boolean(params.highValueConfirmed && pricing.totalAmount > HIGH_VALUE_ORDER_THRESHOLD),
        groupOrderId: group.id,
        items: {
          create: group.items.map((i) => ({
            dishId: i.dish.id,
            dishName: i.dish.name,
            vegType: i.dish.vegType,
            allergens: i.dish.allergens,
            unitPrice: i.dish.price,
            quantity: i.quantity,
            lineTotal: i.dish.price * i.quantity,
            notes: i.notes,
          })),
        },
        statusHistory: {
          create: {
            status: 'PLACED',
            note: `Group order "${group.name}" placed with ${group.members.length} participants.`,
          },
        },
      },
      include: { restaurant: true, items: true, statusHistory: true },
    });

    await tx.groupOrder.update({
      where: { id: group.id },
      data: { status: 'ORDERED', orderId: order.id },
    });

    return { groupCode: group.code, order };
  }, { maxWait: 10_000, timeout: 25_000 });
}

function formatGroupOrder(group: any) {
  const combinedAllergens = normalizeAllergens(group.members.flatMap((m: any) => m.allergens ?? []));
  const subtotal = group.items.reduce((s: number, i: any) => s + i.dish.price * i.quantity, 0);
  const pricing = calculatePriceBreakdown(subtotal, 4);
  const safetyViolations: GuardrailViolation[] = [];

  for (const item of group.items) {
    const check = validateDishForProfile(
      { diet: 'nonveg', allergens: combinedAllergens },
      {
        id: item.dish.id,
        name: item.dish.name,
        vegType: item.dish.vegType,
        jainFriendly: item.dish.jainFriendly,
        allergens: item.dish.allergens,
        allergenDataVerified: item.dish.allergenDataVerified,
      }
    );
    if (!check.safe) safetyViolations.push(...check.violations);
  }

  return {
    id: group.id,
    code: group.code,
    name: group.name,
    ownerId: group.ownerId,
    city: group.city,
    budgetLimit: group.budgetLimit,
    restaurantId: group.restaurantId,
    restaurantName: group.items[0]?.dish?.restaurant?.name ?? null,
    status: group.status,
    orderId: group.orderId,
    expiresAt: group.expiresAt.toISOString(),
    combinedAllergens,
    members: group.members.map((m: any) => ({
      id: m.id,
      userId: m.userId,
      name: m.user.name,
      diet: m.diet,
      allergens: m.allergens,
      budget: m.budget,
    })),
    items: group.items.map((i: any) => ({
      id: i.id,
      userId: i.userId,
      addedBy: i.user.name,
      dishId: i.dishId,
      dishName: i.dish.name,
      vegType: i.dish.vegType,
      allergens: i.dish.allergens,
      unitPrice: i.dish.price,
      quantity: i.quantity,
      lineTotal: i.dish.price * i.quantity,
      notes: i.notes,
    })),
    pricing,
    requiresDoubleConfirm: pricing.totalAmount > HIGH_VALUE_ORDER_THRESHOLD,
    exceedsBudget: Boolean(group.budgetLimit && pricing.totalAmount > group.budgetLimit),
    safetyViolations,
  };
}
