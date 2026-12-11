import Stripe from "stripe";
import type { ApiConfig } from "./config";

export function stripeClient(config: ApiConfig) {
  const key = config.STRIPE_SECRET_KEY;
  if (!key) return undefined;
  const target = config.STRIPE_TEST_API_URL && new URL(config.STRIPE_TEST_API_URL);
  return new Stripe(key, {
    timeout: 8000,
    maxNetworkRetries: 2,
    ...(target ? { host: target.hostname, port: target.port, protocol: "http" } : {}),
  });
}
