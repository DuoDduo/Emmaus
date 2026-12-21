export type PaymentProviderName = "paystack" | "stripe";

export interface Plan {
  id: string;
  name: string;
  description: string | null;
  limits: Record<string, number | boolean | null>;
  /** Minor units per currency, e.g. { NGN: { monthly: 1500000 } }. Empty until set. */
  prices: Record<string, { monthly?: number }>;
}

export interface BillingSummary {
  planId: string;
  planName: string;
  status: string;
  provider: string | null;
  currentPeriodEnd: string | null;
  lapsed: boolean;
  limits: Record<string, number | boolean | null>;
  usage: { members: number; leaders: number; campuses: number };
  providers: PaymentProviderName[];
  /** The plan chosen when the church applied, offered first as the upgrade. */
  requestedPlanId: string | null;
}

export interface CheckoutInput {
  planId: string;
  provider: PaymentProviderName;
  currency: string;
}

export interface CheckoutStarted {
  reference: string;
  url: string;
}

export interface CheckoutResult {
  reference: string;
  status: "pending" | "paid" | "failed";
  planId: string;
}
