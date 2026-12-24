'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Lock, ShieldCheck, AlertCircle, Clock } from 'lucide-react';
import { apiFetch, formatInr } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function CheckoutPage() {
  const router = useRouter();
  const { user, refreshCart } = useAuth();
  const [preview, setPreview] = useState<any>(null);
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CARD' | 'COD'>('UPI');
  const [instructions, setInstructions] = useState('');
  const [highValueChecked, setHighValueChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [placing, setPlacing] = useState(false);

  const loadPreview = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<any>('/api/orders/preview', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setPreview(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to preview order');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) void loadPreview();
  }, [user]);

  const placeOrder = async () => {
    if (!preview?.confirmationId) return;
    setError(null);
    if (preview.requiresDoubleConfirm && !highValueChecked) {
      setError('Orders above ₹2,000 require checking the additional confirmation box.');
      return;
    }
    setPlacing(true);
    try {
      const order = await apiFetch<any>('/api/orders/confirm', {
        method: 'POST',
        body: JSON.stringify({
          confirmationId: preview.confirmationId,
          paymentMethod,
          specialInstructions: instructions || undefined,
          highValueConfirmed: Boolean(preview.requiresDoubleConfirm && highValueChecked),
        }),
      });
      await refreshCart();
      router.push(`/orders/${order.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to place order');
    } finally {
      setPlacing(false);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <Link href="/login" className="rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white">Log in</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="flex items-center gap-2 text-2xl font-bold text-stone-900">
        <Lock className="h-6 w-6 text-orange-600" /> Secure Order Confirmation
      </h1>
      <p className="mt-1 text-sm text-stone-500">
        Backed by a single-use, expiring, cart-snapshot-bound server confirmation token.
      </p>

      {error && (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-stone-500">Validating cart guardrails &amp; generating confirmation ID…</div>
      ) : preview ? (
        <div className="mt-6 space-y-5">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
            <div className="flex items-center gap-2 font-bold">
              <ShieldCheck className="h-4 w-4" /> Server Safety Checks Passed
            </div>
            <div className="mt-1 font-mono">Confirmation ID: {preview.confirmationId}</div>
            <div className="mt-0.5 text-emerald-700">
              Expires: {new Date(preview.expiresAt).toLocaleTimeString()} (single-use)
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-bold text-stone-900">{preview.restaurant?.name}</div>
                <div className="text-xs text-stone-500">{preview.deliveryAddress?.line1}, {preview.deliveryAddress?.city}</div>
              </div>
              <span className="flex items-center gap-1 rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700">
                <Clock className="h-3.5 w-3.5" /> ETA {preview.eta?.etaMinutes}m
              </span>
            </div>

            <div className="mt-4 divide-y divide-stone-100 text-sm">
              {preview.items?.map((i: any) => (
                <div key={i.id} className="flex justify-between py-2">
                  <span>{i.quantity}× {i.name}</span>
                  <span className="font-semibold">{formatInr(i.lineTotal)}</span>
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-1 border-t border-stone-200 pt-3 text-sm">
              <div className="flex justify-between text-stone-600"><span>Subtotal</span><span>{formatInr(preview.pricing?.subtotal)}</span></div>
              <div className="flex justify-between text-stone-600"><span>Delivery</span><span>{preview.pricing?.deliveryFee === 0 ? 'FREE' : formatInr(preview.pricing?.deliveryFee)}</span></div>
              <div className="flex justify-between text-stone-600"><span>Taxes</span><span>{formatInr(preview.pricing?.taxes)}</span></div>
              <div className="flex justify-between pt-2 text-lg font-extrabold text-stone-900">
                <span>Payable</span><span>{formatInr(preview.pricing?.totalAmount)}</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-stone-700">Payment Method</label>
              <div className="flex gap-2">
                {(['UPI', 'CARD', 'COD'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setPaymentMethod(m)}
                    className={`rounded-xl border px-4 py-2 text-xs font-bold ${
                      paymentMethod === m ? 'border-orange-600 bg-orange-50 text-orange-700' : 'border-stone-200 text-stone-600'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">Delivery Notes (optional)</label>
              <input
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Ring the bell twice…"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            {preview.requiresDoubleConfirm && (
              <label className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800">
                <input
                  type="checkbox"
                  checked={highValueChecked}
                  onChange={(e) => setHighValueChecked(e.target.checked)}
                  className="mt-0.5"
                />
                This order exceeds ₹2,000 ({formatInr(preview.pricing?.totalAmount)}). I give additional explicit confirmation to place this order.
              </label>
            )}

            <button
              onClick={placeOrder}
              disabled={placing}
              className="w-full rounded-xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {placing ? 'Placing order…' : `Explicitly Confirm & Place Order (${formatInr(preview.pricing?.totalAmount)})`}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
