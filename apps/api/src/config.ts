import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3333),
  DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }),
  WEB_ORIGIN: z.url({ protocol: /^https?$/ }).transform((url) => new URL(url).origin),
  JWT_SECRET: z.string().min(32),
  SMTP_URL: z.url({ protocol: /^smtps?$/ }),
  EMAIL_FROM: z.string().min(1),
  S3_REGION: z.string().min(1).default("us-east-1"),
  S3_BUCKET: z.string().min(3).default("eduflow-private"),
  S3_ENDPOINT: z.url({ protocol: /^https?$/ }).optional(),
  S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  GOOGLE_CLIENT_ID: z.preprocess((value) => value || undefined, z.string().min(1).optional()),
  GOOGLE_CLIENT_SECRET: z.preprocess((value) => value || undefined, z.string().min(1).optional()),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }).optional(),
  STRIPE_SECRET_KEY: z.string().regex(/^(sk|rk)_(test|live)_.+/).optional(),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith("whsec_").optional(),
  STRIPE_TEST_API_URL: z.url({ protocol: /^http$/, hostname: /^(localhost|127\.0\.0\.1)$/ }).optional(),
}).refine((env) => Boolean(env.GOOGLE_CLIENT_ID) === Boolean(env.GOOGLE_CLIENT_SECRET), {
  path: ["GOOGLE_CLIENT_ID"],
  message: "Configure o ID e o segredo do cliente OAuth do Google juntos.",
}).refine((env) => !env.STRIPE_SECRET_KEY || Boolean(env.STRIPE_WEBHOOK_SECRET && env.REDIS_URL), {
  path: ["STRIPE_SECRET_KEY"],
  message: "Configure também STRIPE_WEBHOOK_SECRET e REDIS_URL para aceitar pagamentos.",
}).refine((env) => !env.STRIPE_TEST_API_URL || (env.NODE_ENV === "test" && /^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY ?? "")), {
  path: ["STRIPE_TEST_API_URL"],
  message: "Endpoint de teste só é permitido no ambiente de testes com uma chave Stripe de teste.",
}).refine((env) => Boolean(env.S3_ACCESS_KEY_ID) === Boolean(env.S3_SECRET_ACCESS_KEY), {
  path: ["S3_ACCESS_KEY_ID"],
  message: "Informe as duas credenciais do armazenamento ou use as credenciais do ambiente AWS.",
}).refine((env) => env.NODE_ENV !== "production" || env.WEB_ORIGIN.startsWith("https://"), {
  path: ["WEB_ORIGIN"],
  message: "Use HTTPS em produção.",
});

export const API_CONFIG = Symbol("API_CONFIG");
export type ApiConfig = z.infer<typeof schema>;

export function loadConfig(): ApiConfig {
  const result = schema.safeParse(process.env);
  if (result.success) return result.data;
  throw new Error(`Configuração inválida: ${result.error.issues.map(({ path, message }) => `${path.join(".")}: ${message}`).join("; ")}`);
}
