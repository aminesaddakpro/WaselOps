import "server-only";
import { allowTestBilling, integrations, isProd } from "@/lib/env";

/**
 * PAYMENT PROVIDER ABSTRACTION
 * ============================
 * No payment is ever marked PAID without either (a) a verified provider webhook, or (b) an
 * explicit, clearly labelled test-mode action by the account owner. The UI always shows which
 * mode is active. Real Moroccan gateways (CMI, Payzone, ...) plug in by implementing
 * PaymentAdapter and being registered here.
 */

export type CheckoutInput = {
  businessId: string;
  planCode: string;
  amount: number;
  currency: string;
  cycle: "MONTHLY" | "ANNUAL";
  returnUrl: string;
};

export type CheckoutResult = {
  mode: "test" | "live";
  /** Where to send the user to complete payment. Null in test mode: the UI asks for explicit confirmation. */
  redirectUrl: string | null;
  providerRef: string | null;
  message: string;
};

export interface PaymentAdapter {
  key: string;
  name: string;
  isConfigured(): boolean;
  createCheckout(input: CheckoutInput): Promise<CheckoutResult>;
  verifyWebhook(payload: string, signature: string | null): Promise<{ ok: boolean; providerRef?: string; status?: "PAID" | "FAILED" }>;
}

class TestPaymentAdapter implements PaymentAdapter {
  key = "TEST";
  name = "Mode test (aucun paiement réel)";

  isConfigured(): boolean {
    return true;
  }

  async createCheckout(): Promise<CheckoutResult> {
    return {
      mode: "test",
      redirectUrl: null,
      providerRef: null,
      message:
        "Mode test : aucun prestataire de paiement n'est configuré. Le changement de plan sera enregistré comme paiement de test, clairement identifié comme tel dans l'historique.",
    };
  }

  async verifyWebhook(): Promise<{ ok: boolean }> {
    return { ok: false };
  }
}

/**
 * Template for a real gateway. Requires credentials; refuses to run without them.
 */
class LiveGatewayAdapter implements PaymentAdapter {
  key = "LIVE";
  name = "Passerelle de paiement";

  isConfigured(): boolean {
    return integrations.payments;
  }

  async createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
    if (!this.isConfigured()) {
      throw new Error("Passerelle de paiement non configurée.");
    }
    // Real implementation: call the gateway's checkout session endpoint with
    // process.env.PAYMENT_API_KEY and return its redirect URL. Intentionally unimplemented:
    // no gateway contract is configured for this deployment.
    void input;
    throw new Error("Aucune passerelle de paiement réelle n'est configurée pour ce déploiement.");
  }

  async verifyWebhook(payload: string, signature: string | null) {
    void payload;
    void signature;
    return { ok: false as const };
  }
}

const adapters = new Map<string, PaymentAdapter>([
  ["TEST", new TestPaymentAdapter()],
  ["LIVE", new LiveGatewayAdapter()],
]);

export function getPaymentAdapter(): PaymentAdapter {
  const key = integrations.payments ? "LIVE" : "TEST";
  return adapters.get(key) ?? adapters.get("TEST")!;
}

export type BillingMode = "test" | "live" | "closed";

/**
 * "closed": a production server without a gateway. Test mode would give paid plans for free there,
 * so only the free plan can be chosen.
 */
export function billingMode(): { mode: BillingMode; label: string; provider: string } {
  const adapter = getPaymentAdapter();
  if (adapter.isConfigured() && adapter.key === "LIVE") return { mode: "live", label: "Paiement réel", provider: adapter.name };
  if (isProd && !allowTestBilling) return { mode: "closed", label: "Paiement non disponible", provider: adapter.name };
  return { mode: "test", label: "Mode test", provider: adapter.name };
}
