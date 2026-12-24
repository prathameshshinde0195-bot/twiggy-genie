export type DietType = 'veg' | 'nonveg' | 'jain' | 'eggetarian';
export type VegType = 'veg' | 'egg' | 'nonveg';
export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface UserProfile {
  diet: DietType;
  allergens: string[];
  defaultBudget: number;
  city: string;
  spicePref: number | null;
  languagePref: string;
}

export interface Address {
  id: string;
  label: string;
  line1: string;
  landmark?: string | null;
  city: string;
  pincode?: string | null;
  lat: number;
  lng: number;
  isDefault: boolean;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  profile: UserProfile;
  addresses: Address[];
}

export interface EtaBreakdown {
  distanceKm: number;
  prepMinutes: number;
  travelMinutes: number;
  etaMinutes: number;
  model?: string;
}

export interface RestaurantSummary {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  injectionFlagged: boolean;
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
  eta: EtaBreakdown;
  minDishPrice: number;
  maxDishPrice: number;
  safeDishCount: number;
  totalDishCount: number;
}

export interface GuardrailViolation {
  code: string;
  severity: 'block' | 'warn';
  message: string;
  details?: Record<string, unknown>;
}

export interface DishItem {
  id: string;
  restaurantId: string;
  restaurantName?: string;
  restaurantCity?: string;
  restaurantCuisine?: string;
  name: string;
  description: string;
  injectionFlagged?: boolean;
  vegType: VegType;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  allergenDataVerified?: boolean;
  price: number;
  prepMinutes: number;
  rating: number;
  ingredients?: string[];
  safe: boolean;
  violations: GuardrailViolation[];
  etaMinutes?: number;
}

export interface CartView {
  cartId: string;
  version: number;
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    isOpen: boolean;
    openHours: string;
    rating: number;
  } | null;
  items: Array<{
    id: string;
    dishId: string;
    name: string;
    vegType: VegType;
    jainFriendly: boolean;
    spiceLevel: number;
    allergens: string[];
    unitPrice: number;
    quantity: number;
    lineTotal: number;
    notes: string | null;
    safe: boolean;
    violations: GuardrailViolation[];
  }>;
  pricing: {
    subtotal: number;
    deliveryFee: number;
    taxes: number;
    totalAmount: number;
    freeDeliveryThreshold: number;
  };
  eta: EtaBreakdown | null;
  appliedPreferences: {
    diet: DietType;
    allergens: string[];
    defaultBudget: number;
    city: string;
  };
  safetyStatus: {
    allSafe: boolean;
    violations: GuardrailViolation[];
    requiresDoubleConfirm: boolean;
    exceedsBudget: boolean;
  };
  activeConfirmation: {
    confirmationId: string;
    expiresAt: string;
    totalAmount: number;
    requiresDoubleConfirm: boolean;
  } | null;
}

export interface OrderView {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  cancellable: boolean;
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    rating: number;
  };
  items: Array<{
    id: string;
    dishId: string;
    dishName: string;
    vegType: VegType;
    allergens: string[];
    unitPrice: number;
    quantity: number;
    lineTotal: number;
    notes?: string | null;
  }>;
  pricing: {
    subtotal: number;
    deliveryFee: number;
    taxes: number;
    totalAmount: number;
  };
  eta: {
    distanceKm: number;
    prepMinutes: number;
    travelMinutes: number;
    etaMinutes: number;
  };
  deliveryAddress: string;
  paymentMethod: string;
  specialInstructions?: string | null;
  highValueConfirmed: boolean;
  placedAt: string;
  deliveredAt?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  statusHistory: Array<{
    id: string;
    status: OrderStatus;
    note: string | null;
    createdAt: string;
  }>;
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

export interface AgentCard {
  type: 'restaurant' | 'dish' | 'cart_preview' | 'order' | 'safety_alert';
  data: Record<string, any>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolTraces?: ToolTraceItem[];
  cards?: AgentCard[];
  language?: string | null;
  createdAt?: string;
}

export interface GroupOrderView {
  id: string;
  code: string;
  name: string;
  ownerId: string;
  city: string;
  budgetLimit: number | null;
  restaurantId: string | null;
  restaurantName: string | null;
  status: 'OPEN' | 'LOCKED' | 'ORDERED' | 'CANCELLED';
  orderId: string | null;
  expiresAt: string;
  combinedAllergens: string[];
  isMember?: boolean;
  isOwner?: boolean;
  members: Array<{
    id: string;
    userId: string;
    name: string;
    diet: DietType;
    allergens: string[];
    budget: number;
  }>;
  items: Array<{
    id: string;
    userId: string;
    addedBy: string;
    dishId: string;
    dishName: string;
    vegType: VegType;
    allergens: string[];
    unitPrice: number;
    quantity: number;
    lineTotal: number;
    notes: string | null;
  }>;
  pricing: {
    subtotal: number;
    deliveryFee: number;
    taxes: number;
    totalAmount: number;
  };
  requiresDoubleConfirm: boolean;
  exceedsBudget: boolean;
  safetyViolations: GuardrailViolation[];
}
