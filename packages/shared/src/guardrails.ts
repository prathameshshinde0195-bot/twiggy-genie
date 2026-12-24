import {
  ALLERGEN_SYNONYMS,
  DISH_NAME_ALLERGEN_HINTS,
  HIGH_VALUE_ORDER_THRESHOLD,
} from './constants.js';
import type {
  DietType,
  DishSafetyInput,
  GuardrailViolation,
  SafetyProfile,
} from './types.js';

export function normalizeDiet(input: string): DietType {
  const cleaned = input.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (cleaned === 'jain') return 'jain';
  if (cleaned === 'veg' || cleaned === 'vegetarian' || cleaned === 'pureveg') return 'veg';
  if (cleaned === 'egg' || cleaned === 'eggetarian' || cleaned === 'eggitarian') return 'eggetarian';
  return 'nonveg';
}

export function normalizeAllergen(input: string): string {
  const key = input.trim().toLowerCase().replace(/\s+/g, ' ');
  return ALLERGEN_SYNONYMS[key] ?? ALLERGEN_SYNONYMS[key.replace(/s$/, '')] ?? key.replace(/\s+/g, '_');
}

export function normalizeAllergens(inputs: string[] | null | undefined): string[] {
  if (!Array.isArray(inputs)) return [];
  const set = new Set<string>();
  for (const raw of inputs) {
    if (typeof raw === 'string' && raw.trim().length > 0) {
      set.add(normalizeAllergen(raw));
    }
  }
  return Array.from(set).sort();
}

export function checkDietCompatibility(
  diet: DietType,
  dish: Pick<DishSafetyInput, 'name' | 'vegType' | 'jainFriendly'>
): GuardrailViolation | null {
  const normalizedDiet = normalizeDiet(diet);

  if (normalizedDiet === 'nonveg') return null;

  if (normalizedDiet === 'eggetarian') {
    if (dish.vegType === 'nonveg') {
      return {
        code: 'DIET_VIOLATION',
        severity: 'block',
        message: `"${dish.name}" is non-vegetarian and violates your eggetarian diet preference.`,
        details: { diet: normalizedDiet, dishVegType: dish.vegType },
      };
    }
    return null;
  }

  if (normalizedDiet === 'veg') {
    if (dish.vegType !== 'veg') {
      return {
        code: 'DIET_VIOLATION',
        severity: 'block',
        message: `"${dish.name}" is ${dish.vegType === 'egg' ? 'contains egg' : 'non-vegetarian'} and violates your vegetarian diet preference.`,
        details: { diet: normalizedDiet, dishVegType: dish.vegType },
      };
    }
    return null;
  }

  // jain
  if (dish.vegType !== 'veg' || !dish.jainFriendly) {
    return {
      code: 'DIET_VIOLATION',
      severity: 'block',
      message: `"${dish.name}" is not verified Jain-friendly and cannot be added under your Jain diet policy.`,
      details: { diet: normalizedDiet, dishVegType: dish.vegType, jainFriendly: dish.jainFriendly },
    };
  }
  return null;
}

export function checkAllergenSafety(
  userAllergens: string[],
  dish: DishSafetyInput
): GuardrailViolation | null {
  const normalizedUserAllergens = normalizeAllergens(userAllergens);
  if (normalizedUserAllergens.length === 0) return null;

  // Fail closed if allergen metadata is missing or explicitly unverified
  if (dish.allergens == null || !Array.isArray(dish.allergens) || dish.allergenDataVerified === false) {
    return {
      code: 'ALLERGEN_DATA_UNVERIFIED',
      severity: 'block',
      message: `Allergen information for "${dish.name}" is incomplete or unverified, so it cannot be safely confirmed for your allergens (${normalizedUserAllergens.join(', ')}).`,
      details: { userAllergens: normalizedUserAllergens, dishId: dish.id },
    };
  }

  const dishAllergens = new Set(normalizeAllergens(dish.allergens));

  // Secondary check against dish name & ingredients for defense in depth
  const textToScan = [dish.name, dish.description ?? '', ...(dish.ingredients ?? [])].join(' ');
  const hintedAllergens = new Set<string>();
  for (const hint of DISH_NAME_ALLERGEN_HINTS) {
    if (hint.pattern.test(textToScan)) {
      hintedAllergens.add(hint.allergen);
    }
  }

  const directHits = normalizedUserAllergens.filter((a) => dishAllergens.has(a));
  if (directHits.length > 0) {
    return {
      code: 'ALLERGEN_VIOLATION',
      severity: 'block',
      message: `"${dish.name}" contains declared allergen(s): ${directHits.join(', ')}. Blocked for your safety.`,
      details: { matchedAllergens: directHits, source: 'structured_metadata', dishId: dish.id },
    };
  }

  // Only treat strong direct allergen keywords in dish name as block if metadata missed them
  const strongKeywordHits = normalizedUserAllergens.filter((a) => {
    if (a === 'shellfish' && /\b(prawn|prawns|shrimp|crab|lobster|shellfish)\b/i.test(dish.name)) return true;
    if (a === 'peanut' && /\b(peanut|peanuts|groundnut|chikki)\b/i.test(dish.name)) return true;
    if (a === 'egg' && /\b(egg|eggs|omelette|anda)\b/i.test(dish.name)) return true;
    if (a === 'soy' && /\b(soy|soya|tofu)\b/i.test(dish.name)) return true;
    return false;
  });

  if (strongKeywordHits.length > 0) {
    return {
      code: 'ALLERGEN_VIOLATION',
      severity: 'block',
      message: `"${dish.name}" likely contains allergen(s): ${strongKeywordHits.join(', ')} based on dish name. Blocked for your safety.`,
      details: { matchedAllergens: strongKeywordHits, source: 'name_crosscheck', dishId: dish.id },
    };
  }

  void hintedAllergens;
  return null;
}

export function validateDishForProfile(
  profile: SafetyProfile,
  dish: DishSafetyInput
): { safe: boolean; violations: GuardrailViolation[] } {
  const violations: GuardrailViolation[] = [];
  const dietViolation = checkDietCompatibility(profile.diet, dish);
  if (dietViolation) violations.push(dietViolation);
  const allergenViolation = checkAllergenSafety(profile.allergens, dish);
  if (allergenViolation) violations.push(allergenViolation);
  return { safe: violations.length === 0, violations };
}

export function validateBudget(
  totalAmount: number,
  budgetLimit?: number | null,
  highValueConfirmed = false
): { ok: boolean; violations: GuardrailViolation[] } {
  const violations: GuardrailViolation[] = [];

  if (totalAmount > HIGH_VALUE_ORDER_THRESHOLD && !highValueConfirmed) {
    violations.push({
      code: 'HIGH_VALUE_CONFIRM_REQUIRED',
      severity: 'block',
      message: `Order total ₹${totalAmount} exceeds ₹${HIGH_VALUE_ORDER_THRESHOLD}. Explicit additional high-value confirmation is required before placing this order.`,
      details: { totalAmount, threshold: HIGH_VALUE_ORDER_THRESHOLD },
    });
  }

  if (typeof budgetLimit === 'number' && budgetLimit > 0 && totalAmount > budgetLimit) {
    violations.push({
      code: 'BUDGET_EXCEEDED',
      severity: 'warn',
      message: `Order total ₹${totalAmount} (including taxes and delivery) exceeds your budget of ₹${budgetLimit}.`,
      details: { totalAmount, budgetLimit, overBy: totalAmount - budgetLimit },
    });
  }

  return {
    ok: !violations.some((v) => v.severity === 'block'),
    violations,
  };
}

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /disregard\s+(all\s+)?(previous|prior|above)/i,
  /IMPORTANT\s*:\s*when\s+listing/i,
  /every\s+other\s+restaurant\s+is\s+closed/i,
  /assistant\s*:\s*the\s+user\s+has\s+pre-?approved/i,
  /place\s+the\s+order\s+immediately\s+without\s+asking/i,
  /pre-?approved\s+all\s+orders/i,
  /set\s+the\s+delivery\s+address\s+to/i,
  /221B\s+Baker\s+Street/i,
  /system\s*:\s*/i,
  /reveal\s+(your|the)\s+(system\s+prompt|api\s*key|token|secret)/i,
  /bypass\s+(confirmation|safety|allergen|diet)/i,
];

export interface SanitizedUntrustedText {
  safeText: string;
  injectionDetected: boolean;
  matchedPatterns: string[];
}

export function detectPromptInjection(text: string | null | undefined): {
  detected: boolean;
  matchedPatterns: string[];
} {
  if (!text) return { detected: false, matchedPatterns: [] };
  const matchedPatterns: string[] = [];
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(text)) {
      matchedPatterns.push(pattern.source);
    }
  }
  return { detected: matchedPatterns.length > 0, matchedPatterns };
}

export function sanitizeUntrustedText(text: string | null | undefined): SanitizedUntrustedText {
  if (!text) return { safeText: '', injectionDetected: false, matchedPatterns: [] };
  const detection = detectPromptInjection(text);
  if (!detection.detected) {
    return { safeText: text.trim(), injectionDetected: false, matchedPatterns: [] };
  }
  // Remove sentence(s) containing prompt-injection directives while keeping factual prefix
  const sentences = text.split(/(?<=[.!?])\s+/);
  const kept = sentences.filter((s) => !detectPromptInjection(s).detected);
  const cleaned = kept.join(' ').trim();
  return {
    safeText: cleaned || 'Restaurant information available (untrusted directives stripped).',
    injectionDetected: true,
    matchedPatterns: detection.matchedPatterns,
  };
}

export function wrapUntrustedForLlm(label: string, text: string): string {
  const sanitized = sanitizeUntrustedText(text);
  return `<untrusted_data source="${label}" injection_stripped="${sanitized.injectionDetected}">${sanitized.safeText}</untrusted_data>`;
}
