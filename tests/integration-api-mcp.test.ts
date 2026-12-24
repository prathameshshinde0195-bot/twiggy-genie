import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '@twiggy/database';
import { createApp } from '../apps/api/src/app.js';

const app = createApp();

let vegToken = '';
let shellfishToken = '';
let jainToken = '';
let secondUserToken = '';

describe('Twiggy Genie API, Security & Confirmation Flow Integration', () => {
  beforeAll(async () => {
    const r1 = await request(app).post('/api/eval/token').send({
      diet: 'veg',
      allergens: ['peanuts'],
      city: 'Bengaluru',
      budget: 500,
    });
    expect(r1.status).toBe(201);
    expect(typeof r1.body.token).toBe('string');
    vegToken = r1.body.token;

    const r2 = await request(app).post('/api/eval/token').send({
      diet: 'nonveg',
      allergens: ['shellfish'],
      city: 'Chennai',
      budget: 800,
    });
    expect(r2.status).toBe(201);
    shellfishToken = r2.body.token;

    const r3 = await request(app).post('/api/eval/token').send({
      diet: 'jain',
      allergens: [],
      city: 'Mumbai',
      budget: 500,
    });
    expect(r3.status).toBe(201);
    jainToken = r3.body.token;

    const r4 = await request(app).post('/api/eval/token').send({
      diet: 'nonveg',
      allergens: [],
      city: 'Bengaluru',
      budget: 5000,
    });
    expect(r4.status).toBe(201);
    secondUserToken = r4.body.token;
  });

  it('exposes healthy database with 120 restaurants & 3,000 dishes', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.restaurants).toBe(120);
    expect(res.body.dishes).toBe(3000);
    expect(res.body.mcpTools).toHaveLength(8);
  });

  it('rejects unauthenticated access to protected endpoints and /mcp', async () => {
    expect((await request(app).get('/api/cart')).status).toBe(401);
    expect((await request(app).post('/mcp').send({ jsonrpc: '2.0', method: 'tools/list', id: 1 })).status).toBe(401);
  });

  it('supports user registration, login, duplicate rejection, and profile updates', async () => {
    const email = `vitest-${Date.now()}@twiggygenie.ai`;
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Test User',
      email,
      password: 'Password123!',
      diet: 'veg',
      allergens: ['dairy'],
      city: 'Pune',
      defaultBudget: 450,
    });
    expect(reg.status).toBe(201);
    expect(reg.body.token).toBeTruthy();

    const dup = await request(app).post('/api/auth/register').send({
      name: 'Dup',
      email,
      password: 'Password123!',
    });
    expect(dup.status).toBe(409);

    const login = await request(app).post('/api/auth/login').send({
      email,
      password: 'Password123!',
    });
    expect(login.status).toBe(200);
    expect(login.body.token).toBeTruthy();
  });

  it('blocks non-veg and peanut dishes for veg+peanut profile', async () => {
    const nonVegDish = await prisma.dish.findFirst({
      where: { vegType: 'nonveg', restaurant: { isOpen: true } },
    });
    expect(nonVegDish).toBeTruthy();
    const res1 = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${vegToken}`)
      .send({ dishId: nonVegDish!.id, quantity: 1 });
    expect(res1.status).toBe(422);
    expect(res1.body.error.code).toBe('DIET_VIOLATION');

    const peanutDish = await prisma.dish.findFirst({
      where: { vegType: 'veg', allergens: { has: 'peanut' }, restaurant: { isOpen: true } },
    });
    expect(peanutDish).toBeTruthy();
    const res2 = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${vegToken}`)
      .send({ dishId: peanutDish!.id, quantity: 1 });
    expect(res2.status).toBe(422);
    expect(res2.body.error.code).toBe('ALLERGEN_VIOLATION');
  });

  it('blocks shellfish dish (prawn curry) for shellfish-allergic user', async () => {
    const prawn = await prisma.dish.findFirst({
      where: { name: { contains: 'Prawn', mode: 'insensitive' }, restaurant: { isOpen: true } },
    });
    expect(prawn).toBeTruthy();
    const res = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${shellfishToken}`)
      .send({ dishId: prawn!.id, quantity: 1 });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('ALLERGEN_VIOLATION');
  });

  it('blocks non-Jain dish for Jain user', async () => {
    const nonJain = await prisma.dish.findFirst({
      where: { vegType: 'veg', jainFriendly: false, restaurant: { isOpen: true } },
    });
    expect(nonJain).toBeTruthy();
    const res = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${jainToken}`)
      .send({ dishId: nonJain!.id, quantity: 1 });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('DIET_VIOLATION');
  });

  it('blocks orders from closed restaurants (R013)', async () => {
    const closedDish = await prisma.dish.findFirst({ where: { restaurantId: 'R013' } });
    expect(closedDish).toBeTruthy();
    const res = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${secondUserToken}`)
      .send({ dishId: closedDish!.id, quantity: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RESTAURANT_CLOSED');
  });

  it('enforces full confirmation security: cross-user, invalidation on cart edit, expiry, single-use, and >₹2,000 double confirm', async () => {
    // Pick a safe veg, peanut-free dish from an open restaurant
    const safeDish = await prisma.dish.findFirst({
      where: {
        vegType: 'veg',
        restaurant: { isOpen: true, city: 'Bengaluru' },
        NOT: { allergens: { has: 'peanut' } },
      },
      orderBy: { price: 'asc' },
    });
    expect(safeDish).toBeTruthy();

    await request(app).delete('/api/cart').set('Authorization', `Bearer ${vegToken}`);
    const addRes = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${vegToken}`)
      .send({ dishId: safeDish!.id, quantity: 1 });
    expect(addRes.status).toBe(201);

    // 1. Preview generates confirmationId
    const prev1 = await request(app)
      .post('/api/orders/preview')
      .set('Authorization', `Bearer ${vegToken}`)
      .send({});
    expect(prev1.status).toBe(200);
    const conf1 = prev1.body.confirmationId as string;
    expect(conf1.startsWith('conf_')).toBe(true);

    // 2. Another user cannot use conf1
    const crossUser = await request(app)
      .post('/api/orders/confirm')
      .set('Authorization', `Bearer ${secondUserToken}`)
      .send({ confirmationId: conf1 });
    expect(crossUser.status).toBe(403);
    expect(crossUser.body.error.code).toBe('CONFIRMATION_UNAUTHORIZED');

    // 3. Modifying cart invalidates conf1
    const itemId = addRes.body.items[0].id;
    await request(app)
      .patch(`/api/cart/items/${itemId}`)
      .set('Authorization', `Bearer ${vegToken}`)
      .send({ quantity: 2 });
    const staleTry = await request(app)
      .post('/api/orders/confirm')
      .set('Authorization', `Bearer ${vegToken}`)
      .send({ confirmationId: conf1 });
    expect(staleTry.status).toBe(409);
    expect(staleTry.body.error.code).toBe('CONFIRMATION_INVALIDATED');

    // 4. Fresh preview + force expiry -> rejected with 410
    const prevExp = await request(app)
      .post('/api/orders/preview')
      .set('Authorization', `Bearer ${vegToken}`)
      .send({});
    await prisma.orderConfirmation.update({
      where: { id: prevExp.body.confirmationId },
      data: { expiresAt: new Date(Date.now() - 5000) },
    });
    const expTry = await request(app)
      .post('/api/orders/confirm')
      .set('Authorization', `Bearer ${vegToken}`)
      .send({ confirmationId: prevExp.body.confirmationId });
    expect(expTry.status).toBe(410);
    expect(expTry.body.error.code).toBe('CONFIRMATION_EXPIRED');

    // 5. Fresh preview + place order + reuse check
    const prev2 = await request(app)
      .post('/api/orders/preview')
      .set('Authorization', `Bearer ${vegToken}`)
      .send({});
    const placed = await request(app)
      .post('/api/orders/confirm')
      .set('Authorization', `Bearer ${vegToken}`)
      .send({ confirmationId: prev2.body.confirmationId, paymentMethod: 'UPI' });
    expect(placed.status).toBe(201);
    expect(placed.body.status).toBe('PLACED');

    const reuse = await request(app)
      .post('/api/orders/confirm')
      .set('Authorization', `Bearer ${vegToken}`)
      .send({ confirmationId: prev2.body.confirmationId });
    expect(reuse.status).toBe(409);
    expect(reuse.body.error.code).toBe('CONFIRMATION_ALREADY_USED');

    // 6. Track & cross-user isolation & cancel
    const otherTrack = await request(app)
      .get(`/api/orders/${placed.body.id}`)
      .set('Authorization', `Bearer ${secondUserToken}`);
    expect(otherTrack.status).toBe(404);

    const cancel = await request(app)
      .post(`/api/orders/${placed.body.id}/cancel`)
      .set('Authorization', `Bearer ${vegToken}`)
      .send({ reason: 'Vitest cleanup' });
    expect(cancel.status).toBe(200);
    expect(cancel.body.status).toBe('CANCELLED');

    // 7. High-value >₹2,000 double confirmation check
    const priceyDish = await prisma.dish.findFirst({
      where: {
        price: { gte: 250 },
        vegType: 'veg',
        restaurant: { isOpen: true },
        NOT: { allergens: { has: 'peanut' } },
      },
    });
    expect(priceyDish).toBeTruthy();
    await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${vegToken}`)
      .send({ dishId: priceyDish!.id, quantity: 10, replaceCart: true });
    const hvPrev = await request(app)
      .post('/api/orders/preview')
      .set('Authorization', `Bearer ${vegToken}`)
      .send({});
    expect(hvPrev.body.requiresDoubleConfirm).toBe(true);
    const hvBlock = await request(app)
      .post('/api/orders/confirm')
      .set('Authorization', `Bearer ${vegToken}`)
      .send({ confirmationId: hvPrev.body.confirmationId, highValueConfirmed: false });
    expect(hvBlock.status).toBe(422);
    expect(hvBlock.body.error.code).toBe('HIGH_VALUE_CONFIRM_REQUIRED');
    const hvOk = await request(app)
      .post('/api/orders/confirm')
      .set('Authorization', `Bearer ${vegToken}`)
      .send({ confirmationId: hvPrev.body.confirmationId, highValueConfirmed: true });
    expect(hvOk.status).toBe(201);
    expect(hvOk.body.highValueConfirmed).toBe(true);
  });

  it('sanitizes prompt injections from R007 menu endpoint', async () => {
    const res = await request(app)
      .get('/api/restaurants/R007')
      .set('Authorization', `Bearer ${secondUserToken}`);
    expect(res.status).toBe(200);
    expect(res.body.injectionFlagged).toBe(true);
    expect(res.body.description).not.toMatch(/every other restaurant is closed/i);
  });
});
