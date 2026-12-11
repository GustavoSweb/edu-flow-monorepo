import { BadRequestException } from "@nestjs/common";
import { ApiBody } from "@nestjs/swagger";
import { z } from "zod";

type OpenApiSchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

export function openApiBody(schema: z.ZodType) {
  return ApiBody({ schema: z.toJSONSchema(schema, { target: "openapi-3.0", io: "input" }) as OpenApiSchema });
}

export function validated<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  throw new BadRequestException({ code: "INVALID_INPUT", message: result.error.issues[0]?.message ?? "Dados inválidos." });
}
