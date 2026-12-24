export type DietType = 'veg' | 'nonveg' | 'jain' | 'eggetarian';
export type VegType = 'veg' | 'egg' | 'nonveg';
export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export type CanonicalAllergen =
  | 'dairy'
  | 'egg'
  | 'gluten'
  | 'peanut'
  | 'shellfish'
  | 'soy'
  | 'tree_nut';

export interface CityInfo {
  name: string;
  lat: number;
  lng: number;
  state: string;
}

export interface EtaBreakdown {
  distanceKm: number;
  prepMinutes: number;
  travelMinutes: number;
  etaMinutes: number;
  model: string;
}

export interface PriceBreakdown {
  subtotal: number;
  deliveryFee: number;
  taxes: number;
  totalAmount: number;
  taxRate: number;
  freeDeliveryThreshold: number;
}

export interface GuardrailViolation {
  code:
    | 'DIET_VIOLATION'
    | 'ALLERGEN_VIOLATION'
    | 'ALLERGEN_DATA_UNVERIFIED'
    | 'BUDGET_EXCEEDED'
    | 'HIGH_VALUE_CONFIRM_REQUIRED'
    | 'RESTAURANT_CLOSED'
    | 'PROMPT_INJECTION_DETECTED'
    | 'CROSS_RESTAURANT_CART'
    | 'INVALID_QUANTITY';
  severity: 'block' | 'warn';
  message: string;
  details?: Record<string, unknown>;
}

export interface SafetyProfile {
  diet: DietType;
  allergens: string[];
  budget?: number | null;
}

export interface DishSafetyInput {
  id: string;
  name: string;
  vegType: VegType;
  jainFriendly: boolean;
  allergens: string[] | null | undefined;
  allergenDataVerified?: boolean;
  price?: number;
  description?: string | null;
  ingredients?: string[] | null;
}

export interface ToolTraceItem {
  id: string;
  toolName: string;
  status: 'running' | 'success' | 'error';
  inputSummary: Record<string, unknown>;
  outputSummary?: Record<string, unknown>;
  errorMessage?: string;
  durationMs?: number;
}
