'use client';

import React, { useState } from 'react';
import { Flame, Plus, ShieldAlert, Check, AlertTriangle } from 'lucide-react';
import { formatInr } from '@/lib/api';
import type { DishItem } from '@/lib/types';

export function DishCard({
  dish,
  onAdd,
  compact = false,
}: {
  dish: DishItem;
  onAdd?: (dishId: string) => Promise<void>;
  compact?: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const vegBadgeColor =
    dish.vegType === 'veg'
      ? 'border-emerald-600 text-emerald-700'
      : dish.vegType === 'egg'
        ? 'border-amber-500 text-amber-700'
        : 'border-red-600 text-red-700';

  const vegDotColor =
    dish.vegType === 'veg'
      ? 'bg-emerald-600'
      : dish.vegType === 'egg'
        ? 'bg-amber-500'
        : 'bg-red-600';

  const handleAdd = async () => {
    if (!onAdd || !dish.safe) return;
    setAdding(true);
    setErr(null);
    try {
      await onAdd(dish.id);
      setAdded(true);
      setTimeout(() => setAdded(false), 1600);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Blocked by safety guardrail');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div
      className={`flex flex-col justify-between rounded-xl border bg-white transition ${
        dish.safe
          ? 'border-stone-200 hover:border-orange-300'
          : 'border-red-200 bg-red-50/40'
      } ${compact ? 'p-3' : 'p-4'}`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className={`inline-flex h-4 w-4 items-center justify-center rounded-sm border ${vegBadgeColor}`}>
              <span className={`h-2 w-2 rounded-full ${vegDotColor}`} />
            </span>
            <h4 className={`font-semibold text-stone-900 ${compact ? 'text-sm' : 'text-[15px]'}`}>
              {dish.name}
            </h4>
          </div>
          <span className="shrink-0 font-bold text-stone-900">{formatInr(dish.price)}</span>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-stone-500">{dish.id}</span>
          {dish.restaurantName && (
            <span className="text-stone-500">{dish.restaurantName}</span>
          )}
          {dish.jainFriendly && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
              Jain
            </span>
          )}
          <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-50 px-2 py-0.5 font-medium text-orange-700">
            <Flame className="h-3 w-3" /> {dish.spiceLevel}/5
          </span>
          {dish.etaMinutes && (
            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-stone-600">
              {dish.etaMinutes}m
            </span>
          )}
        </div>

        {dish.allergens.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px]">
            <span className="font-semibold text-stone-500">Allergens:</span>
            {dish.allergens.map((a) => (
              <span
                key={a}
                className="rounded-full bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800 ring-1 ring-amber-200"
              >
                {a}
              </span>
            ))}
          </div>
        )}

        {!dish.safe && dish.violations.length > 0 && (
          <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-red-100/80 p-2 text-[11px] font-medium text-red-800">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{dish.violations[0].message}</span>
          </div>
        )}

        {err && (
          <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{err}</span>
          </div>
        )}
      </div>

      {onAdd && (
        <div className="mt-3 flex justify-end">
          <button
            disabled={!dish.safe || adding}
            onClick={handleAdd}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              !dish.safe
                ? 'cursor-not-allowed bg-stone-200 text-stone-500'
                : added
                  ? 'bg-emerald-600 text-white'
                  : 'bg-orange-600 text-white hover:bg-orange-700'
            }`}
          >
            {added ? (
              <>
                <Check className="h-3.5 w-3.5" /> Added
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" /> {adding ? 'Adding…' : dish.safe ? 'Add' : 'Blocked'}
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
