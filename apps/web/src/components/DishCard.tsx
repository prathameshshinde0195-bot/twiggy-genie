'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Flame, Plus, ShieldAlert, Check, AlertTriangle, Clock } from 'lucide-react';
import { formatInr } from '@/lib/api';
import { FALLBACK_FOOD_IMAGE, getDishImage } from '@/lib/images';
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
  const [imgSrc, setImgSrc] = useState(getDishImage(dish.name, dish.restaurantCuisine));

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
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={`group flex flex-col justify-between overflow-hidden rounded-2xl border bg-white shadow-sm transition ${
        dish.safe
          ? 'border-stone-200 hover:border-orange-300 hover:shadow-md'
          : 'border-red-200 bg-red-50/40'
      }`}
    >
      <div className={`relative w-full overflow-hidden bg-stone-100 ${compact ? 'aspect-[16/9]' : 'aspect-[4/3]'}`}>
        <img
          src={imgSrc}
          alt={dish.name}
          loading="lazy"
          onError={() => setImgSrc(FALLBACK_FOOD_IMAGE)}
          className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${!dish.safe ? 'grayscale opacity-65' : ''}`}
        />
        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
          <span className={`inline-flex h-5 w-5 items-center justify-center rounded bg-white/95 shadow-sm border ${vegBadgeColor}`}>
            <span className={`h-2.5 w-2.5 rounded-full ${vegDotColor}`} />
          </span>
          {dish.jainFriendly && (
            <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white shadow-sm">
              Jain
            </span>
          )}
        </div>
        <div className="absolute bottom-2 right-2 rounded-full bg-stone-900/80 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
          <Clock className="mr-0.5 inline h-2.5 w-2.5 text-orange-400" />
          {dish.prepMinutes}m prep{dish.etaMinutes ? ` · ${dish.etaMinutes}m ETA` : ''}
        </div>
      </div>

      <div className={`flex flex-1 flex-col justify-between ${compact ? 'p-3' : 'p-4'}`}>
        <div>
          <div className="flex items-start justify-between gap-2">
            <h4 className={`font-bold text-stone-900 leading-snug ${compact ? 'text-sm' : 'text-[15px]'}`}>
              {dish.name}
            </h4>
            <span className="shrink-0 font-extrabold text-stone-900">{formatInr(dish.price)}</span>
          </div>

          {dish.description && (
            <p className={`mt-1 line-clamp-2 text-stone-500 ${compact ? 'text-[11px]' : 'text-xs'}`}>
              {dish.description}
            </p>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] text-stone-500">{dish.id}</span>
            {dish.restaurantName && (
              <span className="truncate max-w-[140px] text-stone-500">{dish.restaurantName}</span>
            )}
            <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-50 px-2 py-0.5 font-semibold text-orange-700">
              <Flame className="h-3 w-3" /> {dish.spiceLevel}/5
            </span>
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
            <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-red-100/90 p-2 text-[11px] font-medium text-red-800">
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
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold shadow-sm transition ${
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
    </motion.div>
  );
}
