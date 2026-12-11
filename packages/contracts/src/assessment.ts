import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).optional();
const choice = z.number().int().min(0).max(4);
const year = z.coerce.number().int().min(1900).max(2100);
export const QuestionFiltersSchema = z.object({
  q: optionalText(120), board: optionalText(60), discipline: optionalText(80), topic: optionalText(120), year: year.optional(),
});
export const QuestionCreateSchema = z.object({
  board: z.string().trim().min(1).max(60), organ: z.string().trim().min(1).max(80), role: optionalText(120),
  discipline: z.string().trim().min(1).max(80), topic: optionalText(120), year,
  statement: z.string().trim().min(10).max(8000), code: optionalText(8000),
  options: z.array(z.string().trim().min(1).max(2000)).length(5),
  correctIndex: choice, explanation: z.string().trim().min(10).max(6000),
  sourceUrl: z.url({ protocol: /^https?$/, hostname: z.regexes.domain, normalize: true }).refine((value) => !/^https?:\/\/[^/?#]*@/i.test(value)),
}).refine(({ options }) => new Set(options.map((option) => option.toLocaleLowerCase("pt-BR"))).size === 5, "As cinco alternativas devem ser distintas.");

export const StartAssessmentSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("PRACTICE"), count: z.number().int().min(1).max(100), filters: QuestionFiltersSchema, questionId: z.uuid().optional() }),
  z.object({ mode: z.literal("MOCK"), count: z.number().int().min(1).max(100), minutes: z.number().int().min(1).max(300), filters: QuestionFiltersSchema }),
]);
export const SaveAnswerSchema = z.object({ selected: choice }).strict();
export type QuestionFilters = z.infer<typeof QuestionFiltersSchema>;
export type NewQuestion = z.infer<typeof QuestionCreateSchema>;
export type StartAssessment = z.infer<typeof StartAssessmentSchema>;
export type QuestionSummaryDto = {
  id: string; board: string; organ: string; role: string | null; discipline: string; topic: string | null;
  year: number; statement: string; sourceUrl: string; lastResult?: "RIGHT" | "WRONG";
};
export type AssessmentDto = {
  id: string; mode: "PRACTICE" | "MOCK"; startedAt: string; expiresAt: string | null; finishedAt: string | null;
  serverNow: string;
  items: (QuestionSummaryDto & { code: string | null; options: string[]; selected: number | null;
    feedback: { correctIndex: number; explanation: string; correct: boolean } | null })[];
  result: { correct: number; answered: number; total: number; score: number } | null;
};
export type AssessmentPerformanceDto = {
  answered: number; correct: number; rate: number; completedMocks: number;
  byDiscipline: { label: string; answered: number; correct: number; rate: number }[];
  byBoard: { label: string; answered: number; correct: number; rate: number }[];
  review: { label: string; errors: number } | null;
  recent: { id: string; mode: AssessmentDto["mode"]; answered: number; total: number; finishedAt: string | null; score: number | null }[];
};
