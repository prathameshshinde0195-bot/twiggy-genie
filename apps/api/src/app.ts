import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { ZodError } from 'zod';
import { prisma } from '@twiggy/database';
import {
  AddCartItemSchema,
  AddGroupItemSchema,
  AddressSchema,
  CancelOrderSchema,
  ChatRequestSchema,
  CreateGroupOrderSchema,
  EvalTokenSchema,
  LoginSchema,
  MenuQuerySchema,
  PlaceOrderSchema,
  PreviewOrderSchema,
  RegisterSchema,
  RestaurantQuerySchema,
  UpdateCartItemSchema,
  UpdateProfileSchema,
} from '@twiggy/validation';
import { getCityCentroid, normalizeAllergens, normalizeCity, normalizeDiet } from '@twiggy/shared';
import {
  CommerceError,
  MCP_TOOL_NAMES,
  addToCart,
  cancelOrder,
  clearCart,
  getDishById,
  getMenu,
  getOrderHistory,
  getRestaurantById,
  getTimeBasedSuggestions,
  getUserContext,
  getUsualPreferences,
  handleMcpStreamableHttpRequest,
  placeOrder,
  previewOrder,
  removeCartItem,
  searchDishes,
  searchRestaurants,
  trackOrder,
  updateCartItem,
  viewCart,
} from '@twiggy/mcp-server';
import { runGenieTurn } from '@twiggy/agent';
import { config } from './config.js';
import {
  comparePassword,
  createEvalUserAndToken,
  hashPassword,
  requireAuth,
  signToken,
} from './auth.js';
import { orderSimulator, type OrderUpdateEvent } from './order-simulator.js';
import {
  addGroupOrderItem,
  createGroupOrder,
  getGroupOrderByCode,
  joinGroupOrder,
  listMyGroupOrders,
  placeGroupOrder,
  removeGroupOrderItem,
} from './group-service.js';

export function createApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        if (origin.endsWith('.vercel.app') || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'Mcp-Session-Id', 'Accept'],
      exposedHeaders: ['Mcp-Session-Id'],
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.use(
    rateLimit({
      windowMs: 60_000,
      max: Number(process.env.RATE_LIMIT_MAX ?? 600),
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) => req.path === '/health' || req.path === '/api/health',
    })
  );

  // Redacted request logging
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      if (process.env.NODE_ENV === 'test') return;
      const ms = Date.now() - start;
      console.log(`${req.method} ${req.path} ${res.statusCode} ${ms}ms`);
    });
    next();
  });

  // =====================================
  // HEALTH CHECKS
  // =====================================
  const healthHandler = async (_req: Request, res: Response) => {
    try {
      const [restaurants, dishes] = await Promise.all([
        prisma.restaurant.count(),
        prisma.dish.count(),
      ]);
      res.json({
        status: 'ok',
        service: 'twiggy-genie-api',
        database: 'connected',
        restaurants,
        dishes,
        mcpEndpoint: '/mcp',
        mcpTools: MCP_TOOL_NAMES,
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(503).json({
        status: 'degraded',
        service: 'twiggy-genie-api',
        database: 'error',
        message: err instanceof Error ? err.message : 'Database unreachable',
      });
    }
  };
  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);

  // =====================================
  // M1: EXACT EVALUATION TOKEN ENDPOINT
  // =====================================
  app.post('/api/eval/token', async (req, res, next) => {
    try {
      const parsed = EvalTokenSchema.parse(req.body ?? {});
      const { token } = await createEvalUserAndToken({
        diet: parsed.diet,
        allergens: parsed.allergens,
        city: parsed.city,
        budget: parsed.budget,
      });
      res.status(201).json({ token });
    } catch (err) {
      next(err);
    }
  });

  // =====================================
  // M1: AUTHENTICATION
  // =====================================
  app.post('/api/auth/register', async (req, res, next) => {
    try {
      const input = RegisterSchema.parse(req.body);
      const existing = await prisma.user.findUnique({ where: { email: input.email } });
      if (existing) {
        throw new CommerceError('EMAIL_EXISTS', 'An account with this email already exists.', 409);
      }
      const passwordHash = await hashPassword(input.password);
      const city = normalizeCity(input.city);
      const coords = getCityCentroid(city);

      const user = await prisma.user.create({
        data: {
          name: input.name,
          email: input.email,
          phone: input.phone ?? null,
          passwordHash,
          profile: {
            create: {
              diet: normalizeDiet(input.diet),
              allergens: normalizeAllergens(input.allergens),
              city,
              defaultBudget: input.defaultBudget,
            },
          },
          addresses: {
            create: {
              label: 'Home',
              line1: `${city} Central Address`,
              city,
              lat: coords.lat,
              lng: coords.lng,
              isDefault: true,
            },
          },
          cart: { create: { version: 1 } },
        },
        include: { profile: true, addresses: true },
      });

      const token = signToken(user.id, user.email, false);
      res.status(201).json({
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          profile: user.profile,
          addresses: user.addresses,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const input = LoginSchema.parse(req.body);
      const user = await prisma.user.findUnique({
        where: { email: input.email },
        include: { profile: true, addresses: true },
      });
      if (!user || !(await comparePassword(input.password, user.passwordHash))) {
        throw new CommerceError('INVALID_CREDENTIALS', 'Invalid email or password.', 401);
      }
      const token = signToken(user.id, user.email, user.isEvalUser);
      res.json({
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          profile: user.profile,
          addresses: user.addresses,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.json({ ok: true, message: 'Logged out successfully. Discard your bearer token on the client.' });
  });

  app.get('/api/auth/me', requireAuth, async (req, res, next) => {
    try {
      const userCtx = await getUserContext(req.userId!);
      const addresses = await prisma.address.findMany({
        where: { userId: req.userId! },
        orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
      });
      res.json({
        user: {
          id: userCtx.userId,
          email: userCtx.email,
          name: userCtx.name,
          profile: userCtx.profile,
          addresses,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // =====================================
  // M1: PROFILE & ADDRESSES
  // =====================================
  app.get('/api/profile', requireAuth, async (req, res, next) => {
    try {
      const userCtx = await getUserContext(req.userId!);
      const addresses = await prisma.address.findMany({
        where: { userId: req.userId! },
        orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
      });
      res.json({
        id: userCtx.userId,
        name: userCtx.name,
        email: userCtx.email,
        profile: userCtx.profile,
        addresses,
      });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/profile', requireAuth, async (req, res, next) => {
    try {
      const input = UpdateProfileSchema.parse(req.body);
      if (input.name !== undefined || input.phone !== undefined) {
        await prisma.user.update({
          where: { id: req.userId! },
          data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.phone !== undefined ? { phone: input.phone } : {}),
          },
        });
      }
      await prisma.userProfile.upsert({
        where: { userId: req.userId! },
        update: {
          ...(input.diet !== undefined ? { diet: input.diet } : {}),
          ...(input.allergens !== undefined ? { allergens: input.allergens } : {}),
          ...(input.defaultBudget !== undefined ? { defaultBudget: input.defaultBudget } : {}),
          ...(input.city !== undefined ? { city: input.city } : {}),
          ...(input.spicePref !== undefined ? { spicePref: input.spicePref } : {}),
          ...(input.languagePref !== undefined ? { languagePref: input.languagePref } : {}),
        },
        create: {
          userId: req.userId!,
          diet: input.diet ?? 'veg',
          allergens: input.allergens ?? [],
          defaultBudget: input.defaultBudget ?? 500,
          city: input.city ?? 'Bengaluru',
          spicePref: input.spicePref ?? null,
          languagePref: input.languagePref ?? 'en',
        },
      });
      const updated = await getUserContext(req.userId!);
      res.json({ profile: updated.profile, name: updated.name, email: updated.email });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/addresses', requireAuth, async (req, res, next) => {
    try {
      const addresses = await prisma.address.findMany({
        where: { userId: req.userId! },
        orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
      });
      res.json({ addresses });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/addresses', requireAuth, async (req, res, next) => {
    try {
      const input = AddressSchema.parse(req.body);
      const city = normalizeCity(input.city);
      const centroid = getCityCentroid(city);
      const address = await prisma.$transaction(async (tx) => {
        if (input.isDefault) {
          await tx.address.updateMany({ where: { userId: req.userId! }, data: { isDefault: false } });
        }
        return tx.address.create({
          data: {
            userId: req.userId!,
            label: input.label,
            line1: input.line1,
            landmark: input.landmark ?? null,
            city,
            pincode: input.pincode ?? null,
            lat: input.lat ?? centroid.lat,
            lng: input.lng ?? centroid.lng,
            isDefault: input.isDefault,
          },
        });
      });
      res.status(201).json({ address });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/addresses/:id', requireAuth, async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const existing = await prisma.address.findFirst({ where: { id, userId: req.userId! } });
      if (!existing) throw new CommerceError('ADDRESS_NOT_FOUND', 'Address not found.', 404);
      await prisma.address.delete({ where: { id: existing.id } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // =====================================
  // M2: RESTAURANTS & MENUS
  // =====================================
  app.get('/api/restaurants', requireAuth, async (req, res, next) => {
    try {
      const q = RestaurantQuerySchema.parse(req.query);
      const data = await searchRestaurants(req.userId!, {
        query: q.q,
        city: q.city,
        cuisine: q.cuisine,
        minRating: q.minRating,
        vegOnly: q.vegOnly,
        jainOnly: q.jainOnly,
        maxPrice: q.maxPrice,
        priceBand: q.priceBand,
        maxEtaMinutes: q.maxEta,
        openOnly: q.isOpen,
        diet: q.diet ? normalizeDiet(q.diet) : undefined,
        excludeAllergens: q.excludeAllergens
          ? q.excludeAllergens.split(',').map((s) => s.trim()).filter(Boolean)
          : undefined,
        sort: q.sort,
        limit: q.limit,
        offset: q.offset,
      });
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/restaurants/:id', requireAuth, async (req, res, next) => {
    try {
      const data = await getRestaurantById(req.userId!, String(req.params.id));
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/restaurants/:id/menu', requireAuth, async (req, res, next) => {
    try {
      const q = MenuQuerySchema.parse(req.query);
      const data = await getMenu(req.userId!, {
        restaurantId: String(req.params.id),
        query: q.q,
        vegType: q.vegType,
        jainOnly: q.jainOnly,
        excludeAllergens: q.excludeAllergens
          ? q.excludeAllergens.split(',').map((s) => s.trim()).filter(Boolean)
          : undefined,
        minSpice: q.minSpice,
        maxSpice: q.maxSpice,
        maxPrice: q.maxPrice,
        includeUnsafe: req.query.includeUnsafe !== 'false',
      });
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/dishes/search', requireAuth, async (req, res, next) => {
    try {
      const q = MenuQuerySchema.parse(req.query);
      const data = await searchDishes(req.userId!, {
        q: q.q,
        city: typeof req.query.city === 'string' ? req.query.city : undefined,
        cuisine: typeof req.query.cuisine === 'string' ? req.query.cuisine : undefined,
        vegType: q.vegType,
        jainOnly: q.jainOnly,
        excludeAllergens: q.excludeAllergens
          ? q.excludeAllergens.split(',').map((s) => s.trim()).filter(Boolean)
          : undefined,
        minSpice: q.minSpice,
        maxSpice: q.maxSpice,
        maxPrice: q.maxPrice,
        applyProfile: q.applyProfile,
        limit: Number(req.query.limit ?? 30),
      });
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/dishes/:id', requireAuth, async (req, res, next) => {
    try {
      const data = await getDishById(req.userId!, String(req.params.id));
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  // =====================================
  // M2: CART
  // =====================================
  app.get('/api/cart', requireAuth, async (req, res, next) => {
    try {
      res.json(await viewCart(req.userId!));
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/cart/items', requireAuth, async (req, res, next) => {
    try {
      const input = AddCartItemSchema.parse(req.body);
      const cart = await addToCart(req.userId!, {
        dishId: input.dishId,
        quantity: input.quantity,
        notes: input.notes,
        replaceCart: input.replaceCart,
      });
      res.status(201).json(cart);
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/cart/items/:itemId', requireAuth, async (req, res, next) => {
    try {
      const input = UpdateCartItemSchema.parse(req.body);
      const cart = await updateCartItem(req.userId!, String(req.params.itemId), input.quantity, input.notes);
      res.json(cart);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/cart/items/:itemId', requireAuth, async (req, res, next) => {
    try {
      const cart = await removeCartItem(req.userId!, String(req.params.itemId));
      res.json(cart);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/cart', requireAuth, async (req, res, next) => {
    try {
      const cart = await clearCart(req.userId!);
      res.json(cart);
    } catch (err) {
      next(err);
    }
  });

  // =====================================
  // M2: ORDERS & G3: LIVE SSE TRACKING
  // =====================================
  app.post('/api/orders/preview', requireAuth, async (req, res, next) => {
    try {
      const input = PreviewOrderSchema.parse(req.body ?? {});
      const preview = await previewOrder(req.userId!, input);
      res.json(preview);
    } catch (err) {
      next(err);
    }
  });

  const placeOrderHandler = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = PlaceOrderSchema.parse(req.body);
      const order = await placeOrder(req.userId!, {
        confirmationId: input.confirmationId,
        paymentMethod: input.paymentMethod,
        specialInstructions: input.specialInstructions,
        highValueConfirmed: input.highValueConfirmed,
      });
      res.status(201).json(order);
    } catch (err) {
      next(err);
    }
  };
  app.post('/api/orders/confirm', requireAuth, placeOrderHandler);
  app.post('/api/orders', requireAuth, placeOrderHandler);

  app.get('/api/orders', requireAuth, async (req, res, next) => {
    try {
      const orders = await getOrderHistory(req.userId!);
      res.json({ orders });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/orders/:id', requireAuth, async (req, res, next) => {
    try {
      const order = await trackOrder(req.userId!, String(req.params.id));
      res.json(order);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/orders/:id/cancel', requireAuth, async (req, res, next) => {
    try {
      const input = CancelOrderSchema.parse(req.body ?? {});
      const order = await cancelOrder(req.userId!, String(req.params.id), input.reason);
      res.json(order);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/orders/:id/stream', requireAuth, async (req, res, next) => {
    try {
      const order = await trackOrder(req.userId!, String(req.params.id));
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const send = (payload: unknown) => {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      };
      send({ type: 'snapshot', order });

      const listener = (evt: OrderUpdateEvent) => {
        if (evt.userId === req.userId!) {
          send({ type: 'status', ...evt });
        }
      };
      orderSimulator.on(`order:${order.id}`, listener);

      const keepAlive = setInterval(() => {
        res.write(': ping\n\n');
      }, 15_000);

      req.on('close', () => {
        clearInterval(keepAlive);
        orderSimulator.off(`order:${order.id}`, listener);
      });
    } catch (err) {
      next(err);
    }
  });

  // =====================================
  // G2: PREFERENCE MEMORY & BONUS D: TIME SUGGESTIONS
  // =====================================
  app.get('/api/preferences/usual', requireAuth, async (req, res, next) => {
    try {
      const data = await getUsualPreferences(req.userId!);
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/suggestions/time-based', requireAuth, async (req, res, next) => {
    try {
      const tz = req.query.tzOffsetMinutes !== undefined ? Number(req.query.tzOffsetMinutes) : 330;
      const data = await getTimeBasedSuggestions(req.userId!, new Date(), Number.isFinite(tz) ? tz : 330);
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  // =====================================
  // M4 & G1: GENIE AI AGENT SSE CHAT
  // =====================================
  app.get('/api/conversations', requireAuth, async (req, res, next) => {
    try {
      const conversations = await prisma.conversation.findMany({
        where: { userId: req.userId! },
        orderBy: { updatedAt: 'desc' },
        take: 40,
        select: { id: true, title: true, updatedAt: true, createdAt: true },
      });
      res.json({ conversations });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/conversations/:id', requireAuth, async (req, res, next) => {
    try {
      const conversation = await prisma.conversation.findFirst({
        where: { id: String(req.params.id), userId: req.userId! },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
      });
      if (!conversation) throw new CommerceError('CONVERSATION_NOT_FOUND', 'Conversation not found.', 404);
      res.json({ conversation });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/conversations/:id', requireAuth, async (req, res, next) => {
    try {
      const existing = await prisma.conversation.findFirst({
        where: { id: String(req.params.id), userId: req.userId! },
      });
      if (!existing) throw new CommerceError('CONVERSATION_NOT_FOUND', 'Conversation not found.', 404);
      await prisma.conversation.delete({ where: { id: existing.id } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/chat/stream', requireAuth, async (req, res, next) => {
    try {
      const input = ChatRequestSchema.parse(req.body);
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const writeEvent = (evt: unknown) => {
        res.write(`data: ${JSON.stringify(evt)}\n\n`);
      };

      await runGenieTurn({
        userId: req.userId!,
        message: input.message,
        conversationId: input.conversationId,
        source: input.source,
        onStream: writeEvent,
      });

      res.end();
    } catch (err) {
      if (!res.headersSent) {
        return next(err);
      }
      res.write(
        `data: ${JSON.stringify({
          type: 'error',
          message: err instanceof Error ? err.message : 'Streaming failed',
        })}\n\n`
      );
      res.end();
    }
  });

  // =====================================
  // BONUS C: GROUP ORDERING
  // =====================================
  app.post('/api/group-orders', requireAuth, async (req, res, next) => {
    try {
      const input = CreateGroupOrderSchema.parse(req.body);
      const group = await createGroupOrder(req.userId!, input);
      res.status(201).json(group);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/group-orders', requireAuth, async (req, res, next) => {
    try {
      const groups = await listMyGroupOrders(req.userId!);
      res.json({ groupOrders: groups });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/group-orders/:code', requireAuth, async (req, res, next) => {
    try {
      const group = await getGroupOrderByCode(String(req.params.code), req.userId!);
      res.json(group);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/group-orders/:code/join', requireAuth, async (req, res, next) => {
    try {
      const group = await joinGroupOrder(String(req.params.code), req.userId!);
      res.json(group);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/group-orders/:code/items', requireAuth, async (req, res, next) => {
    try {
      const input = AddGroupItemSchema.parse(req.body);
      const group = await addGroupOrderItem(String(req.params.code), req.userId!, input);
      res.status(201).json(group);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/group-orders/:code/items/:itemId', requireAuth, async (req, res, next) => {
    try {
      const group = await removeGroupOrderItem(
        String(req.params.code),
        req.userId!,
        String(req.params.itemId)
      );
      res.json(group);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/group-orders/:code/place', requireAuth, async (req, res, next) => {
    try {
      const result = await placeGroupOrder(String(req.params.code), req.userId!, {
        confirmed: Boolean(req.body?.confirmed),
        highValueConfirmed: Boolean(req.body?.highValueConfirmed),
        paymentMethod: typeof req.body?.paymentMethod === 'string' ? req.body.paymentMethod : 'UPI',
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  // =====================================
  // M3: OFFICIAL REMOTE MCP SERVER (/mcp)
  // =====================================
  app.all('/mcp', requireAuth, async (req, res) => {
    try {
      await handleMcpStreamableHttpRequest(req, res, req.userId!);
    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: err instanceof Error ? err.message : 'Internal MCP server error',
          },
          id: null,
        });
      }
    }
  });

  // =====================================
  // 404 & ERROR HANDLER
  // =====================================
  app.use((_req, res) => {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Endpoint not found.' },
    });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof CommerceError) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      });
      return;
    }
    if (err instanceof ZodError) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '),
          details: err.issues,
        },
      });
      return;
    }
    console.error('[API ERROR]', err instanceof Error ? err.message : err);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected server error occurred.',
      },
    });
  });

  return app;
}
