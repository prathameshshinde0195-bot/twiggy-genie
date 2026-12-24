import {
  BASE_DELIVERY_FEE,
  CITIES,
  FREE_DELIVERY_THRESHOLD,
  MAX_DELIVERY_FEE,
  PER_KM_DELIVERY_FEE,
  TAX_RATE,
} from './constants.js';
import type { EtaBreakdown, PriceBreakdown } from './types.js';

const EARTH_RADIUS_KM = 6371;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function getCityCentroid(city: string): { lat: number; lng: number } {
  const exact = CITIES[city];
  if (exact) return { lat: exact.lat, lng: exact.lng };
  const match = Object.values(CITIES).find((c) => c.name.toLowerCase() === city.trim().toLowerCase());
  if (match) return { lat: match.lat, lng: match.lng };
  return { lat: CITIES.Bengaluru.lat, lng: CITIES.Bengaluru.lng };
}

export function normalizeCity(city: string): string {
  const trimmed = city.trim().toLowerCase();
  if (trimmed === 'bangalore') return 'Bengaluru';
  if (trimmed === 'bombay') return 'Mumbai';
  if (trimmed === 'new delhi' || trimmed === 'ncr') return 'Delhi';
  if (trimmed === 'madras') return 'Chennai';
  if (trimmed === 'poona') return 'Pune';
  const match = Object.keys(CITIES).find((k) => k.toLowerCase() === trimmed);
  return match ?? city.trim();
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const roadFactor = 1.25; // urban road curvature factor
  return Math.round(EARTH_RADIUS_KM * c * roadFactor * 100) / 100;
}

/**
 * Deterministic Delivery ETA:
 * ETA = prep_minutes + max(6, round(distanceKm * 3.5))
 * Average urban delivery speed ~17 km/h with road curvature factor 1.25.
 */
export function calculateDeliveryEta(
  restaurantLat: number,
  restaurantLng: number,
  userLat: number,
  userLng: number,
  prepMinutes: number
): EtaBreakdown {
  const distanceKm = haversineDistanceKm(restaurantLat, restaurantLng, userLat, userLng);
  const travelMinutes = Math.max(6, Math.min(45, Math.round(distanceKm * 3.5)));
  const safePrep = Math.max(5, Math.round(prepMinutes));
  return {
    distanceKm,
    prepMinutes: safePrep,
    travelMinutes,
    etaMinutes: safePrep + travelMinutes,
    model: 'haversine-urban-v1 (prep + max(6, round(roadKm * 3.5)))',
  };
}

export function calculatePriceBreakdown(
  subtotal: number,
  distanceKm: number
): PriceBreakdown {
  const safeSubtotal = Math.max(0, Math.round(subtotal));
  const rawDelivery = Math.min(
    MAX_DELIVERY_FEE,
    Math.round(BASE_DELIVERY_FEE + Math.max(0, distanceKm) * PER_KM_DELIVERY_FEE)
  );
  const deliveryFee = safeSubtotal === 0 || safeSubtotal >= FREE_DELIVERY_THRESHOLD ? 0 : rawDelivery;
  const taxes = Math.round(safeSubtotal * TAX_RATE);
  const totalAmount = safeSubtotal + deliveryFee + taxes;
  return {
    subtotal: safeSubtotal,
    deliveryFee,
    taxes,
    totalAmount,
    taxRate: TAX_RATE,
    freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD,
  };
}
