import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

const intents = new Map();
const keys = new Map();
const refunds = new Map();
const transfers = new Map();
const reversals = new Map();
const sessions = new Map();
const subscriptions = new Map();
const invoices = new Map();
const port = Number(process.env.EDUFLOW_FIXTURE_PORT ?? 53434);
const jsonHeaders = { "Content-Type": "application/json" };

function respond(response, body, status = 200) {
  response.writeHead(status, jsonHeaders);
  response.end(JSON.stringify(body));
}

async function fields(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return new URLSearchParams(Buffer.concat(chunks).toString());
}

const list = (data) => ({ object: "list", data, has_more: false });

const server = createServer(async (request, response) => {
  const url = new URL(request.url, "http://127.0.0.1");
  if (request.method === "POST" && url.pathname === "/v1/checkout/sessions") {
    const key = request.headers["idempotency-key"];
    if (keys.has(key)) return respond(response, sessions.get(keys.get(key)));
    const form = await fields(request);
    const id = `cs_fixture_${randomUUID()}`;
    const localId = form.get("client_reference_id");
    const monthly = Number(form.get("line_items[0][price_data][unit_amount]"));
    if (!key || !localId || monthly < 50 || form.get("mode") !== "subscription" ||
      form.get("allowed_payment_method_types[0]") !== "card" ||
      form.get("line_items[0][price_data][recurring][interval]") !== "month" ||
      form.get("subscription_data[metadata][eduflowSubscriptionId]") !== localId) {
      return respond(response, { error: { type: "invalid_request_error" } }, 400);
    }
    const session = { id, mode: "subscription", status: "open", url: `https://checkout.stripe.com/c/pay/${id}`, client_reference_id: localId, monthly };
    keys.set(key, id);
    sessions.set(id, session);
    return respond(response, session);
  }
  const checkoutPath = url.pathname.match(/^\/v1\/checkout\/sessions\/([^/]+)(\/expire)?$/);
  if (checkoutPath && sessions.has(checkoutPath[1])) {
    const session = sessions.get(checkoutPath[1]);
    if (request.method === "POST" && checkoutPath[2] && session.status === "open") session.status = "expired";
    return respond(response, session);
  }
  const invoiceFixture = url.pathname.match(/^\/fixtures\/subscriptions\/([^/]+)\/pay$/);
  if (request.method === "POST" && invoiceFixture && sessions.has(invoiceFixture[1])) {
    const session = sessions.get(invoiceFixture[1]);
    if (session.status !== "expired") {
      const form = await fields(request);
      const start = Number(form.get("start"));
      const end = Number(form.get("end"));
      const id = `in_fixture_${randomUUID()}`;
      const intentId = `pi_fixture_${randomUUID().replaceAll("-", "")}`;
      const stripeId = `sub_${session.id}`;
      const metadata = { eduflowSubscriptionId: session.client_reference_id };
      const reason = session.status === "open" ? "subscription_create" : "subscription_cycle";
      session.status = "complete";
      if (!subscriptions.has(stripeId)) subscriptions.set(stripeId, { id: stripeId, metadata, cancel_at_period_end: false });
      const invoice = {
        id, status: "paid", currency: "brl", amount_paid: session.monthly, billing_reason: reason,
        status_transitions: { paid_at: start }, parent: { subscription_details: { subscription: stripeId, metadata } },
        lines: list([{ amount: session.monthly, period: { start, end }, parent: { subscription_item_details: { subscription: stripeId, proration: false } } }]),
      };
      invoices.set(id, { invoice, payment: { amount_paid: session.monthly, payment: { payment_intent: intentId } } });
      intents.set(intentId, { id: intentId, amount: session.monthly, status: "succeeded", currency: "brl", metadata: {},
        payment_method_types: ["card"], latest_charge: { id: `ch_${intentId}`, paid: true, refunded: false, disputed: false,
          balance_transaction: { id: `txn_${intentId}`, amount: session.monthly, fee: 123, currency: "brl" } } });
      return respond(response, { invoice, subscription: subscriptions.get(stripeId) });
    }
  }
  const invoice = invoices.get(url.pathname.split("/").at(-1));
  if (request.method === "GET" && url.pathname.startsWith("/v1/invoices/") && invoice) return respond(response, invoice.invoice);
  if (request.method === "GET" && url.pathname === "/v1/invoice_payments") {
    return respond(response, list([invoices.get(url.searchParams.get("invoice"))?.payment].filter(Boolean)));
  }
  const subscription = subscriptions.get(url.pathname.split("/").at(-1));
  if (request.method === "POST" && url.pathname.startsWith("/v1/subscriptions/") && subscription) {
    subscription.cancel_at_period_end = (await fields(request)).get("cancel_at_period_end") === "true";
    return respond(response, subscription);
  }
  if (request.method === "POST" && url.pathname === "/v1/payment_intents") {
    const key = request.headers["idempotency-key"];
    const existing = keys.get(key);
    if (existing) return respond(response, intents.get(existing));
    const form = await fields(request);
    const method = form.get("allowed_payment_method_types[0]");
    const amount = Number(form.get("amount"));
    const pixExpiry = form.get("payment_method_options[pix][expires_after_seconds]");
    if (!key || !["pix", "card"].includes(method) || form.get("currency") !== "brl"
      || amount <= 0 || (method === "pix" && pixExpiry !== "1800")) {
      return respond(response, { error: { type: "invalid_request_error", message: "Invalid test fixture input" } }, 400);
    }
    const id = `pi_fixture_${randomUUID().replaceAll("-", "")}`;
    const intent = {
      id, object: "payment_intent", status: "requires_payment_method",
      amount, amount_received: 0, currency: "brl", livemode: false,
      client_secret: `${id}_secret_fixture`,
      metadata: { orderId: form.get("metadata[orderId]") },
      payment_method_types: [method],
    };
    keys.set(key, id);
    intents.set(id, intent);
    return respond(response, intent);
  }

  const connect = url.pathname.match(/^\/v1\/accounts\/(acct_[A-Za-z0-9]+)$/);
  if (connect && request.method === "GET") {
    return respond(response, { id: connect[1], object: "account", country: "BR", capabilities: { transfers: "active" } });
  }
  if (url.pathname === "/v1/refunds") {
    if (request.method === "GET") {
      return respond(response, list([...refunds.values()].filter((refund) => refund.payment_intent === url.searchParams.get("payment_intent"))));
    }
    const key = request.headers["idempotency-key"];
    const form = await fields(request);
    const intent = intents.get(form.get("payment_intent"));
    if (intent?.status === "succeeded" && key && Number(form.get("amount")) === intent.amount) {
      if (refunds.has(key)) return respond(response, refunds.get(key));
      const refund = {
        id: `re_fixture_${randomUUID().replaceAll("-", "")}`, object: "refund",
        payment_intent: intent.id, amount: intent.amount, currency: "brl",
        status: intent.payment_method_types[0] === "pix" ? "pending" : "succeeded",
        metadata: { operation: form.get("metadata[operation]"), orderId: form.get("metadata[orderId]") },
      };
      refunds.set(key, refund);
      return respond(response, refund);
    }
  }
  const refundPath = url.pathname.match(/^\/v1\/refunds\/(re_fixture_[a-z0-9]+)$/);
  if (refundPath) {
    const refund = [...refunds.values()].find(({ id }) => id === refundPath[1]);
    if (refund && request.method === "POST") refund.status = (await fields(request)).get("status");
    if (refund) return respond(response, refund);
  }
  if (url.pathname === "/v1/transfers") {
    if (request.method === "GET") {
      return respond(response, list([...transfers.values()].filter((transfer) => transfer.transfer_group === url.searchParams.get("transfer_group"))));
    }
    const form = await fields(request);
    const key = request.headers["idempotency-key"];
    const intent = [...intents.values()].find(({ latest_charge }) => latest_charge?.id === form.get("source_transaction"));
    if (key && intent?.status === "succeeded" && form.get("currency") === "brl"
      && Number(form.get("amount")) === intent.amount - Math.round(intent.amount * 0.2) - 123) {
      if (transfers.has(key)) return respond(response, transfers.get(key));
      const transfer = {
        id: `tr_fixture_${randomUUID().replaceAll("-", "")}`, object: "transfer",
        amount: Number(form.get("amount")), amount_reversed: 0, currency: "brl", created: Math.floor(Date.now() / 1000),
        destination: form.get("destination"), transfer_group: form.get("transfer_group"),
        metadata: { orderId: form.get("metadata[orderId]"), gatewayFeeCents: form.get("metadata[gatewayFeeCents]") },
      };
      transfers.set(key, transfer);
      return respond(response, transfer);
    }
  }
  const transferPath = url.pathname.match(/^\/v1\/transfers\/(tr_fixture_[a-z0-9]+)(\/reversals)?$/);
  if (transferPath) {
    const transfer = [...transfers.values()].find(({ id }) => id === transferPath[1]);
    if (transfer && request.method === "GET" && !transferPath[2]) return respond(response, transfer);
    if (transfer && request.method === "POST" && transferPath[2]) {
      const key = request.headers["idempotency-key"];
      const amount = Number((await fields(request)).get("amount"));
      if (reversals.has(key)) return respond(response, reversals.get(key));
      if (key && amount > 0 && amount <= transfer.amount - transfer.amount_reversed) {
        const reversal = { id: `trr_fixture_${randomUUID().replaceAll("-", "")}`, object: "transfer_reversal", amount };
        reversals.set(key, reversal);
        transfer.amount_reversed += amount;
        return respond(response, reversal);
      }
    }
  }

  const match = url.pathname.match(/^\/v1\/payment_intents\/(pi_fixture_[a-z0-9]+)(\/cancel)?$/);
  if (match) {
    const intent = intents.get(match[1]);
    if (intent && request.method === "GET" && !match[2]) return respond(response, intent);
    if (intent && request.method === "POST" && match[2]) {
      intent.status = "canceled";
      intent.client_secret = null;
      return respond(response, intent);
    }
    if (intent && request.method === "POST" && !match[2]) {
      intent.status = "succeeded";
      intent.amount_received = intent.amount;
      intent.latest_charge = { id: `ch_${intent.id}`, paid: true, refunded: false, disputed: false,
        balance_transaction: { id: `txn_${intent.id}`, amount: intent.amount, fee: 123, currency: "brl" } };
      return respond(response, intent);
    }
  }
  return respond(response, { error: { type: "invalid_request_error", message: "Unknown fixture operation" } }, 404);
});

server.listen(port, "127.0.0.1", () => console.log(`Stripe fixture on 127.0.0.1:${port}`));
