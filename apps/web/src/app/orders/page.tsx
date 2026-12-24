'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Clock, RotateCcw } from 'lucide-react';
import { apiFetch, formatInr } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { OrderView } from '@/lib/types';

export default function OrdersPage() {
  const { user, refreshCart } = useAuth();
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ orders: OrderView[] }>('/api/orders')
      .then((d) => setOrders(d.orders))
      .catch(() => {});
  }, [user]);

  const safeReorder = async (order: OrderView) => {
    setMsg(null);
    let added = 0;
    for (const item of order.items) {
      try {
        await apiFetch('/api/cart/items', {
          method: 'POST',
          body: JSON.stringify({ dishId: item.dishId, quantity: item.quantity, replaceCart: added === 0 }),
        });
        added += 1;
      } catch (e) {
        setMsg(`Safety check blocked "${item.dishName}": ${e instanceof Error ? e.message : 'unsafe'}`);
      }
    }
    await refreshCart();
    if (added > 0) setMsg(`Re-added ${added} verified safe item(s) to cart. Review before ordering!`);
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <Link href="/login" className="rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white">Log in</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="flex items-center gap-2 text-2xl font-bold text-stone-900">
        <Clock className="h-6 w-6 text-orange-600" /> Order History
      </h1>
      <p className="mt-1 text-sm text-stone-500">Click any order to watch live SSE status updates.</p>

      {msg && <div className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">{msg}</div>}

      <div className="mt-6 space-y-4">
        {orders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">
            No orders yet. Start by chatting with Genie!
          </div>
        ) : (
          orders.map((o) => (
            <div key={o.id} className="rounded-2xl border border-stone-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="font-bold text-stone-900">{o.restaurant.name}</div>
                  <div className="font-mono text-xs text-stone-500">
                    {o.orderNumber} · {new Date(o.placedAt).toLocaleString()}
                  </div>
                  <div className="mt-2 text-xs text-stone-600">
                    {o.items.map((i) => `${i.quantity}× ${i.dishName}`).join(', ')}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-extrabold text-stone-900">{formatInr(o.pricing.totalAmount)}</div>
                  <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    o.status === 'CANCELLED' ? 'bg-red-100 text-red-700' : o.status === 'DELIVERED' ? 'bg-emerald-100 text-emerald-800' : 'bg-orange-100 text-orange-800'
                  }`}>
                    {o.status}
                  </span>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href={`/orders/${o.id}`} className="rounded-lg bg-stone-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-stone-800">
                  Live Tracking
                </Link>
                <button
                  onClick={() => safeReorder(o)}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-3.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Safe Reorder
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
