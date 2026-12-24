'use client';

import React from 'react';
import { CheckCircle2, Circle, XCircle } from 'lucide-react';
import type { OrderStatus } from '@/lib/types';

const STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: 'PLACED', label: 'Placed' },
  { status: 'ACCEPTED', label: 'Accepted' },
  { status: 'PREPARING', label: 'Preparing' },
  { status: 'OUT_FOR_DELIVERY', label: 'On the Way' },
  { status: 'DELIVERED', label: 'Delivered' },
];

export function OrderStepper({ status }: { status: OrderStatus }) {
  if (status === 'CANCELLED') {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
        <XCircle className="h-5 w-5" />
        This order has been cancelled.
      </div>
    );
  }

  const activeIdx = Math.max(0, STEPS.findIndex((s) => s.status === status));

  return (
    <div className="flex items-center justify-between gap-1 overflow-x-auto py-2">
      {STEPS.map((step, idx) => {
        const done = idx <= activeIdx;
        const current = idx === activeIdx;
        return (
          <React.Fragment key={step.status}>
            <div className="flex min-w-[72px] flex-col items-center gap-1.5">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                  current
                    ? 'bg-orange-600 text-white ring-4 ring-orange-100'
                    : done
                      ? 'bg-emerald-600 text-white'
                      : 'bg-stone-100 text-stone-400'
                }`}
              >
                {done ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
              </div>
              <span
                className={`text-center text-[11px] font-semibold ${
                  current ? 'text-orange-700' : done ? 'text-emerald-700' : 'text-stone-400'
                }`}
              >
                {step.label}
              </span>
            </div>
            {idx < STEPS.length - 1 && (
              <div className={`mb-5 h-0.5 flex-1 ${idx < activeIdx ? 'bg-emerald-500' : 'bg-stone-200'}`} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
