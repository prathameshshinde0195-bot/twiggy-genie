'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Star, Clock, ShieldCheck, ShieldAlert, Lock, Leaf } from 'lucide-react';
import { formatInr } from '@/lib/api';
import { FALLBACK_FOOD_IMAGE, getRestaurantImage } from '@/lib/images';
import type { RestaurantSummary } from '@/lib/types';

export function RestaurantCard({ restaurant }: { restaurant: RestaurantSummary }) {
  const [imgSrc, setImgSrc] = useState(getRestaurantImage(restaurant.id, restaurant.cuisine));

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      whileHover={{ y: -3 }}
    >
      <Link
        href={`/restaurants/${restaurant.id}`}
        className="group flex h-full flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-sm transition hover:border-orange-300 hover:shadow-lg hover:shadow-orange-100/60"
      >
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-stone-100">
          <img
            src={imgSrc}
            alt={`${restaurant.name} - ${restaurant.cuisine}`}
            loading="lazy"
            onError={() => setImgSrc(FALLBACK_FOOD_IMAGE)}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/15" />

          <div className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-bold text-stone-900 shadow-sm">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            {restaurant.rating.toFixed(1)}
          </div>
          <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-stone-900/80 px-2.5 py-0.5 text-xs font-semibold text-white backdrop-blur-sm">
            <Clock className="h-3 w-3 text-orange-400" />
            {restaurant.eta.etaMinutes} min
          </div>

          <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
            <span className="rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
              {restaurant.cuisine}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                restaurant.isOpen ? 'bg-emerald-500 text-white' : 'bg-red-600 text-white'
              }`}
            >
              {restaurant.isOpen ? 'Open' : 'Closed'}
            </span>
          </div>

          {!restaurant.isOpen && (
            <div className="absolute inset-0 flex items-center justify-center bg-stone-950/55 backdrop-blur-[1px]">
              <span className="flex items-center gap-1.5 rounded-full bg-red-600 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide text-white shadow">
                <Lock className="h-3.5 w-3.5" /> Closed ({restaurant.openHours})
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-base font-bold text-stone-900 transition group-hover:text-orange-600">
                {restaurant.name}
              </h3>
              <p className="text-xs text-stone-500">
                {restaurant.city} · {restaurant.openHours} · <span className="font-mono">{restaurant.id}</span>
              </p>
            </div>
            <span className="shrink-0 rounded bg-stone-100 px-1.5 py-0.5 text-xs font-bold text-stone-600">
              {'₹'.repeat(Math.max(1, restaurant.priceBand))}
            </span>
          </div>

          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-stone-600">{restaurant.description}</p>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 text-xs">
            <span className="font-semibold text-stone-800">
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
                <Leaf className="h-3 w-3" /> {restaurant.safeDishCount}/{restaurant.totalDishCount} safe
              </span>
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
