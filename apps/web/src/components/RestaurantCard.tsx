'use client';

import React from 'react';
import Link from 'next/link';
import { Star, Clock, ShieldCheck, ShieldAlert, Lock } from 'lucide-react';
import { formatInr, getCuisineVisual } from '@/lib/api';
import type { RestaurantSummary } from '@/lib/types';

export function RestaurantCard({ restaurant }: { restaurant: RestaurantSummary }) {
  const visual = getCuisineVisual(restaurant.cuisine);
  return (
    <Link
      href={`/restaurants/${restaurant.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md"
    >
      <div className={`relative flex h-32 items-center justify-center bg-gradient-to-br ${visual.gradient} p-4`}>
        <span className="text-5xl drop-shadow-md transition group-hover:scale-110">{visual.emoji}</span>
        <div className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-semibold text-stone-800 shadow-sm">
          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
          {restaurant.rating.toFixed(1)}
        </div>
        <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-0.5 text-xs font-medium text-white backdrop-blur-sm">
          <Clock className="h-3 w-3" />
          {restaurant.eta.etaMinutes}m
        </div>
        {!restaurant.isOpen && (
          <div className="absolute inset-0 flex items-center justify-center bg-stone-900/65 backdrop-blur-[1px]">
            <span className="flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">
              <Lock className="h-3.5 w-3.5" /> Closed ({restaurant.openHours})
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-stone-900 group-hover:text-orange-600">
              {restaurant.name}
            </h3>
            <p className="text-xs text-stone-500">
              {restaurant.cuisine} · {restaurant.city} · {restaurant.id}
            </p>
          </div>
          <span className="text-xs font-semibold text-stone-500">
            {'₹'.repeat(Math.max(1, restaurant.priceBand))}
          </span>
        </div>

        <p className="mt-2 line-clamp-2 text-xs text-stone-600">{restaurant.description}</p>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 text-xs">
          <span className="font-medium text-stone-700">
            From {formatInr(restaurant.minDishPrice)}
          </span>
          <div className="flex items-center gap-1.5">
            {restaurant.injectionFlagged && (
              <span
                title="Untrusted prompt injection directives were sanitized from this restaurant description."
                className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800"
              >
                <ShieldAlert className="h-3 w-3" /> Sanitized
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
              <ShieldCheck className="h-3 w-3" /> {restaurant.safeDishCount}/{restaurant.totalDishCount} safe
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
