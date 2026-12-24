export type PaymentProviderName = "paystack" | "stripe";
export type BillingPeriod = "monthly" | "yearly";

export interface Plan {
  id: string;
  name: string;
  description: string | null;
  limits: Record<string, number | boolean | null>;
  /** Minor units per currency, e.g. { NGN: { monthly: 1500000 } }. Empty until set. */
  prices: Record<string, Partial<Record<BillingPeriod, number>>>;
}

export interface BillingSummary {
  planId: string;
  planName: string;
  status: string;
  provider: string | null;
  currentPeriodEnd: string | null;
  billingPeriod: BillingPeriod;
  /** Whether the provider charges again by itself; null when it cannot (Paystack). */
  renews: boolean | null;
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
  period: BillingPeriod;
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
