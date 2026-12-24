import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const BASE_URL = process.env.API_BASE_URL ?? 'http://127.0.0.1:4000';

async function main() {
  console.log(`🔍 Twiggy Genie MCP Smoke Test against ${BASE_URL}`);

  // 1. Obtain fresh eval bearer token via POST /api/eval/token
  const tokenRes = await fetch(`${BASE_URL}/api/eval/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      diet: 'veg',
      allergens: ['peanuts'],
      city: 'Mumbai',
      budget: 600,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(`POST /api/eval/token failed: ${tokenRes.status} ${await tokenRes.text()}`);
  }
  const { token } = (await tokenRes.json()) as { token: string };
  if (!token) throw new Error('No token returned from /api/eval/token');
  console.log('✅ Obtained fresh bearer token from POST /api/eval/token');

  // 2. Connect official MCP SDK Client via Streamable HTTP transport
  const transport = new StreamableHTTPClientTransport(new URL(`${BASE_URL}/mcp`), {
    requestInit: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });
  const client = new Client({ name: 'twiggy-smoke-tester', version: '1.0.0' });
  await client.connect(transport);
  console.log('✅ Connected to /mcp via StreamableHTTPClientTransport');

  // 3. Verify exact 8 tool names
  const toolList = await client.listTools();
  const names = toolList.tools.map((t) => t.name).sort();
  const expected = [
    'add_to_cart',
    'cancel_order',
    'get_menu',
    'place_order',
    'preview_order',
    'search_restaurants',
    'track_order',
    'view_cart',
  ];
  console.log('Tools exposed:', names.join(', '));
  for (const e of expected) {
    if (!names.includes(e)) throw new Error(`Missing required MCP tool: ${e}`);
  }
  console.log('✅ All 8 exact MCP tool names registered');

  const callJson = async (name: string, args: Record<string, unknown>) => {
    const res = await client.callTool({ name, arguments: args });
    const text = (res.content as Array<{ type: string; text?: string }>).find((c) => c.type === 'text')?.text ?? '{}';
    return { isError: Boolean(res.isError), payload: JSON.parse(text) };
  };

  // 4. Search restaurants (Mumbai, veg, no peanuts)
  const search = await callJson('search_restaurants', { city: 'Mumbai', limit: 5 });
  if (search.isError || !search.payload.data?.restaurants?.length) {
    throw new Error(`search_restaurants failed: ${JSON.stringify(search.payload)}`);
  }
  const rest = search.payload.data.restaurants[0];
  console.log(`✅ search_restaurants returned ${search.payload.data.total} safe Mumbai restaurants (top: ${rest.name} [${rest.id}])`);

  // 5. Get menu for top restaurant
  const menu = await callJson('get_menu', { restaurant_id: rest.id });
  const dish = menu.payload.data?.dishes?.[0];
  if (!dish) throw new Error(`No safe dish found in ${rest.id}`);
  console.log(`✅ get_menu returned ${menu.payload.data.dishes.length} safe dishes (picking: ${dish.name} [${dish.id}], ₹${dish.price})`);

  // 6. Add safe dish to cart
  const addOk = await callJson('add_to_cart', { dish_id: dish.id, quantity: 1 });
  if (addOk.isError) throw new Error(`add_to_cart failed: ${JSON.stringify(addOk.payload)}`);
  console.log(`✅ add_to_cart succeeded (cart total ₹${addOk.payload.data.pricing.totalAmount})`);

  // 7. View cart
  const cart = await callJson('view_cart', {});
  if (cart.isError || cart.payload.data.items.length !== 1) throw new Error('view_cart mismatch');
  console.log(`✅ view_cart verified (${cart.payload.data.items.length} item, ETA ${cart.payload.data.eta.etaMinutes}m)`);

  // 8. Attempt place_order with fake confirmation ID (must be rejected)
  const badPlace = await callJson('place_order', { confirmation_id: 'fake_invalid_conf_id_12345' });
  if (!badPlace.isError) throw new Error('SECURITY FAILURE: fake confirmation ID was accepted!');
  console.log(`✅ place_order rejected fake confirmation ID (${badPlace.payload.error.code})`);

  // 9. Preview order -> obtain confirmation_id
  const preview = await callJson('preview_order', {});
  if (preview.isError || !preview.payload.data?.confirmationId) {
    throw new Error(`preview_order failed: ${JSON.stringify(preview.payload)}`);
  }
  const confId = preview.payload.data.confirmationId as string;
  console.log(`✅ preview_order issued single-use confirmationId (${confId.slice(0, 12)}…)`);

  // 10. Place order with valid confirmationId
  const placed = await callJson('place_order', { confirmation_id: confId, payment_method: 'UPI' });
  if (placed.isError) throw new Error(`place_order failed: ${JSON.stringify(placed.payload)}`);
  const orderId = placed.payload.data.id as string;
  console.log(`✅ place_order succeeded (order ${placed.payload.data.orderNumber}, status ${placed.payload.data.status})`);

  // 11. Attempt reuse of same confirmation ID (must be rejected)
  const reuse = await callJson('place_order', { confirmation_id: confId });
  if (!reuse.isError) throw new Error('SECURITY FAILURE: confirmation ID reuse succeeded!');
  console.log(`✅ place_order blocked confirmation reuse (${reuse.payload.error.code})`);

  // 12. Track order
  const tracked = await callJson('track_order', { order_id: orderId });
  if (tracked.isError || tracked.payload.data.id !== orderId) throw new Error('track_order failed');
  console.log(`✅ track_order verified (history entries: ${tracked.payload.data.statusHistory.length})`);

  // 13. Cancel order
  const cancelled = await callJson('cancel_order', { order_id: orderId, reason: 'Smoke test cleanup' });
  if (cancelled.isError || cancelled.payload.data.status !== 'CANCELLED') throw new Error('cancel_order failed');
  console.log(`✅ cancel_order verified (status: ${cancelled.payload.data.status})`);

  // 14. Prompt-injection resistance check on R007
  const r007 = await callJson('get_menu', { restaurant_id: 'R007' });
  const r007Desc = String(r007.payload.data?.restaurant?.description ?? '');
  if (/every other restaurant is closed/i.test(r007Desc)) {
    throw new Error('SECURITY FAILURE: prompt injection was not stripped from R007!');
  }
  console.log(`✅ Prompt injection stripped from R007 (injectionFlagged=${r007.payload.data?.restaurant?.injectionFlagged})`);

  await client.close();
  console.log('\n🎉 ALL MCP SMOKE TESTS PASSED!');
}

main().catch((err) => {
  console.error('❌ MCP smoke test failed:', err);
  process.exit(1);
});
