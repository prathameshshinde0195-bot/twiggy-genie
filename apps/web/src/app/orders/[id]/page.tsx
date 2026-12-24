'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Radio, Clock, MapPin } from 'lucide-react';
import { API_URL, apiFetch, formatInr, getStoredToken } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { OrderStepper } from '@/components/OrderStepper';
import type { OrderView } from '@/lib/types';

export default function OrderTrackingPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  const { user } = useAuth();
  const [order, setOrder] = useState<OrderView | null>(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !id) return;
    apiFetch<OrderView>(`/api/orders/${id}`)
      .then(setOrder)
      .catch((e) => setError(e instanceof Error ? e.message : 'Order not found'));

    const controller = new AbortController();
    const token = getStoredToken();
    fetch(`${API_URL}/api/orders/${id}/stream`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok || !res.body) return;
        setLiveConnected(true);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const frames = buf.split('\n\n');
          buf = frames.pop() ?? '';
          for (const frame of frames) {
            const line = frame.split('\n').find((l) => l.startsWith('data: '));
            if (!line) continue;
            const payload = JSON.parse(line.slice(6));
            if (payload.type === 'snapshot') {
              setOrder(payload.order);
            } else if (payload.type === 'status') {
              setOrder((prev) =>
                prev
                  ? {
                      ...prev,
                      status: payload.status,
                      cancellable: ['PLACED', 'ACCEPTED'].includes(payload.status),
                      statusHistory: [
                        ...prev.statusHistory,
                        {
                          id: `live-${Date.now()}`,
                          status: payload.status,
                          note: payload.note,
                          createdAt: payload.updatedAt,
                        },
                      ],
                    }
                  : prev
              );
            }
          }
        }
      })
      .catch(() => {})
      .finally(() => setLiveConnected(false));

    return () => controller.abort();
  }, [user, id]);

  const handleCancel = async () => {
    if (!order || !confirm('Cancel this order?')) return;
    try {
      const updated = await apiFetch<OrderView>(`/api/orders/${order.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled from tracking page' }),
      });
      setOrder(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to cancel');
    }
  };

  if (error) return <div className="mx-auto max-w-3xl px-4 py-12 text-red-600">{error}</div>;
  if (!order) return <div className="mx-auto max-w-3xl px-4 py-12 text-sm text-stone-500">Loading order tracking…</div>;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link href="/orders" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-orange-600">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Orders
      </Link>

      <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-stone-500">{order.orderNumber}</span>
              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${liveConnected ? 'bg-emerald-100 text-emerald-700' : 'bg-stone-100 text-stone-500'}`}>
                <Radio className="h-3 w-3" /> {liveConnected ? 'SSE Live' : 'Synced'}
              </span>
            </div>
            <h1 className="mt-1 text-2xl font-bold text-stone-900">{order.restaurant.name}</h1>
            <div className="mt-1 flex flex-wrap gap-3 text-xs text-stone-500">
              <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> ETA {order.eta.etaMinutes}m ({order.eta.distanceKm} km)</span>
              <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {order.deliveryAddress}</span>
            </div>
          </div>
          {order.cancellable && (
            <button onClick={handleCancel} className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-bold text-red-700 hover:bg-red-100">
              Cancel Order
            </button>
          )}
        </div>

        <div className="mt-6">
          <OrderStepper status={order.status} />
        </div>

        <div className="mt-6 rounded-2xl bg-stone-50 p-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">Status Timeline</h2>
          <div className="mt-3 space-y-2.5">
            {order.statusHistory.map((h) => (
              <div key={h.id} className="flex items-start justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-stone-800">{h.status}</span>
                  {h.note && <span className="ml-2 text-stone-600">{h.note}</span>}
                </div>
                <span className="shrink-0 font-mono text-[10px] text-stone-400">
                  {new Date(h.createdAt).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 border-t border-stone-200 pt-4 text-sm">
          {order.items.map((i) => (
            <div key={i.id} className="flex justify-between py-1">
              <span>{i.quantity}× {i.dishName}</span>
              <span className="font-semibold">{formatInr(i.lineTotal)}</span>
            </div>
          ))}
          <div className="mt-2 flex justify-between border-t border-stone-100 pt-2 text-base font-extrabold text-stone-900">
            <span>Total Paid ({order.paymentMethod})</span>
            <span>{formatInr(order.pricing.totalAmount)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
