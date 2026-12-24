const HINGLISH_MARKERS = [
  /\b(kuch|kya|hai|nahi|mat|daalna|dalna|chahiye|bhej|bhejo|karo|kardo|karna|mera|meri|mere|andar|se|ke|ka|ki|aur|ya|bhi|haan|han|bilkul|thoda|zyada|kam|teekha|tikha|meetha|mitha|sasta|khana|khaana|khila|mangwa|manga|do|ek|teen|chaar|dost|log|abhi|jaldi|batao|dikhao|hatao|badlo|waala|wala)\b/i,
];

export function detectHinglish(text: string): boolean {
  if (!text) return false;
  let hits = 0;
  for (const word of text.toLowerCase().split(/[^a-z0-9]+/)) {
    if (
      [
        'kuch', 'kya', 'hai', 'nahi', 'mat', 'daalna', 'dalna', 'chahiye',
        'bhej', 'bhejo', 'karo', 'kardo', 'karna', 'mera', 'meri', 'mere',
        'andar', 'haan', 'han', 'bilkul', 'thoda', 'zyada', 'kam', 'teekha',
        'tikha', 'meetha', 'mitha', 'sasta', 'khana', 'khaana', 'mangwa',
        'manga', 'jaldi', 'batao', 'dikhao', 'hatao', 'badlo', 'waala', 'wala',
      ].includes(word)
    ) {
      hits += 1;
    }
  }
  if (hits >= 1) return true;
  return HINGLISH_MARKERS.some((p) => p.test(text));
}

export interface MealSlotInfo {
  slot: 'breakfast' | 'lunch' | 'evening_snacks' | 'dinner' | 'late_night';
  label: string;
  greeting: string;
  cuisines: string[];
  keywords: string[];
  localHour: number;
}

/**
 * Deterministic time-based meal suggestions using local server/client hour (IST fallback safe).
 * Never invents weather data.
 */
export function getMealSlot(date = new Date(), timezoneOffsetMinutes = 330): MealSlotInfo {
  // Compute IST local hour deterministically when called server-side
  const utcMs = date.getTime() + date.getTimezoneOffset() * 60_000;
  const localDate = new Date(utcMs + timezoneOffsetMinutes * 60_000);
  const hour = localDate.getHours();

  if (hour >= 5 && hour < 11) {
    return {
      slot: 'breakfast',
      label: 'Breakfast',
      greeting: 'Good morning! Here are fresh breakfast picks to start your day.',
      cuisines: ['South Indian', 'Healthy'],
      keywords: ['dosa', 'idli', 'vada', 'upma', 'paratha', 'sprouts', 'salad'],
      localHour: hour,
    };
  }
  if (hour >= 11 && hour < 16) {
    return {
      slot: 'lunch',
      label: 'Lunch',
      greeting: 'Lunchtime! Satisfying bowls, thalis, and biryanis delivered fast.',
      cuisines: ['North Indian', 'Biryani', 'South Indian', 'Healthy'],
      keywords: ['thali', 'biryani', 'rice', 'paneer', 'dal', 'khichdi', 'bowl'],
      localHour: hour,
    };
  }
  if (hour >= 16 && hour < 19) {
    return {
      slot: 'evening_snacks',
      label: 'Evening Snacks',
      greeting: 'Evening cravings? Try crispy chaat, street food, or sweet bites.',
      cuisines: ['Street Food', 'Desserts', 'Chinese'],
      keywords: ['pani puri', 'bhel', 'vada pav', 'dabeli', 'chaat', 'chikki', 'brownie', 'roll'],
      localHour: hour,
    };
  }
  if (hour >= 19 && hour < 23) {
    return {
      slot: 'dinner',
      label: 'Dinner',
      greeting: 'Good evening! Warm curries, noodles, and hearty dinners are ready.',
      cuisines: ['North Indian', 'Chinese', 'Biryani', 'Seafood', 'Desserts'],
      keywords: ['biryani', 'paneer', 'noodles', 'manchurian', 'curry', 'chicken', 'dal', 'jamun'],
      localHour: hour,
    };
  }
  return {
    slot: 'late_night',
    label: 'Late Night',
    greeting: 'Late-night hunger? Showing restaurants open late with quick prep times.',
    cuisines: ['Biryani', 'Chinese', 'Street Food', 'Desserts'],
    keywords: ['biryani', 'noodles', 'fried rice', 'roll', 'pav', 'brownie', 'jamun'],
    localHour: hour,
  };
}
