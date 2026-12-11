import { z } from "zod";

export const CODE_LIMIT = 16_000;
export const OUTPUT_LIMIT = 8_000;
export const RUN_LIMIT_MS = 5000;
const storedText = (length: number) => z.string().max(length).refine((text) => !text.includes("\0"));
export const PracticeExerciseSchema = z.object({
  starter: storedText(CODE_LIMIT),
  tests: z.array(z.object({
    name: z.string().trim().min(1).max(100),
    stdin: storedText(2000),
    expectedOutput: storedText(2000),
  })).min(1).max(8),
});
export const PracticeResultSchema = z.object({
  status: z.enum(["PASSED", "FAILED", "ERROR", "TIMEOUT"]),
  testsPassed: z.number().int().min(0).max(8),
  testsTotal: z.number().int().min(1).max(8),
  stdout: storedText(OUTPUT_LIMIT),
  stderr: storedText(OUTPUT_LIMIT),
  durationMs: z.number().int().min(0).max(RUN_LIMIT_MS),
}).refine(({ status, testsPassed, testsTotal }) =>
  testsPassed <= testsTotal && (status === "PASSED") === (testsPassed === testsTotal),
);
export const CodeSubmissionSchema = z.object({
  id: z.uuid(),
  code: storedText(CODE_LIMIT).refine((code) => code.trim().length > 0),
  result: PracticeResultSchema,
}).strict();
export type PracticeExercise = z.infer<typeof PracticeExerciseSchema>;
export type PracticeResult = z.infer<typeof PracticeResultSchema>;
export type CodeSubmission = z.infer<typeof CodeSubmissionSchema>;
export type CodeSubmissionDto = CodeSubmission & { executedAt: string };
