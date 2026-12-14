import { z } from "zod";
import { COURSE_AREAS, EXAM_BOARDS } from "./catalog";

export const SAMPLE_MAX_BYTES = 500 * 1024 * 1024;
export const SAMPLE_MAX_SECONDS = 600;
export const SampleContentTypeSchema = z.enum(["video/mp4", "video/quicktime", "video/webm"]);
export const SampleUploadSchema = z.object({ contentType: SampleContentTypeSchema });
export type SampleUpload = { id: string; url: string; fields: Record<string, string> };

export const InstructorApplicationSchema = z.object({
  area: z.enum(COURSE_AREAS),
  boards: z.array(z.enum(EXAM_BOARDS)).max(EXAM_BOARDS.length)
    .refine((boards) => new Set(boards).size === boards.length, "Selecione cada banca uma única vez."),
  experience: z.string().trim().min(40).max(4000),
  link: z.string().trim().max(500)
    .transform((value) => /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`)
    .pipe(z.url({ protocol: /^https?$/, hostname: z.regexes.domain, normalize: true }))
    .refine((value) => !/^https?:\/\/[^/?#]*@/i.test(value), "Informe um link sem credenciais."),
  sampleId: z.uuid(),
  sampleFile: z.string().trim().min(1).max(255).refine((name) => !/[\\/]/.test(name), "Nome de arquivo inválido."),
  terms: z.literal(true),
});
export type InstructorApplicationInput = z.output<typeof InstructorApplicationSchema>;

export const ApplicationStatusSchema = z.enum(["REVIEW", "APPROVED", "REJECTED"]);
export type ApplicationStatus = z.infer<typeof ApplicationStatusSchema>;
export const APPROVAL_CRITERIA = [
  "Experiência comprovável", "Áudio e imagem adequados", "Didática clara", "Termos aceitos",
] as const;
export const ApprovalSchema = z.object({ criteria: z.array(z.literal(true)).length(APPROVAL_CRITERIA.length) });
export const RejectionSchema = z.object({ reason: z.string().trim().min(10).max(2000) });

export type InstructorApplicationDto = {
  id: string;
  name: string;
  email: string;
  area: string;
  boards: string[];
  experience: string;
  link: string;
  sample: { file: string; seconds: number; url?: string };
  status: ApplicationStatus;
  submittedAt: string;
  dueAt: string;
  decidedAt: string | null;
  reason: string | null;
  retryAt: string | null;
};
