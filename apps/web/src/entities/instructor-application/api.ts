import type { ApplicationStatus, InstructorApplicationDto } from "@eduflow/contracts";
import { ApiRequestError } from "@/shared/api";
import { authenticatedHttp } from "@/shared/server-api";
import { env } from "@/shared/config";
import { MOCK_APPLICATIONS, MOCK_MY_APPLICATION, type InstructorApplication } from "./model";

const options = { timeZone: "America/Sao_Paulo" } as const;
const date = new Intl.DateTimeFormat("pt-BR", options);
const time = new Intl.DateTimeFormat("pt-BR", { ...options, timeStyle: "short" });

function view(dto: InstructorApplicationDto): InstructorApplication {
  const sent = new Date(dto.submittedAt);
  const due = new Date(dto.dueAt);
  const decided = dto.decidedAt && new Date(dto.decidedAt);
  return {
    ...dto,
    boards: dto.boards.join(", "),
    summary: dto.experience.length > 100 ? `${dto.experience.slice(0, 97)}…` : dto.experience,
    sample: {
      file: dto.sample.file,
      length: `${Math.floor(dto.sample.seconds / 60)} min ${dto.sample.seconds % 60} s`,
      url: dto.sample.url,
    },
    sentAt: date.format(sent),
    sentTime: time.format(sent),
    dueLabel: dto.status === "REVIEW" ? `até ${date.format(due)}` : dto.status === "APPROVED" ? "Aprovada" : "Recusada",
    dueTone: dto.status === "REJECTED" || (dto.status === "REVIEW" && due < new Date()) ? "error" : "warning",
    reviewedAt: decided ? date.format(decided) : undefined,
    decidedAt: decided ? `${date.format(decided)} · ${time.format(decided)}` : undefined,
    reason: dto.reason ?? undefined,
    retryFrom: dto.retryAt ? date.format(new Date(dto.retryAt)) : undefined,
    retryAt: dto.retryAt ?? undefined,
  };
}

export async function getApplications(status?: ApplicationStatus) {
  if (env.useMocks) return MOCK_APPLICATIONS.filter((app) => !status || app.status === status);
  const query = status ? `?status=${status}` : "";
  return (await authenticatedHttp<InstructorApplicationDto[]>(`/admin/instructor-applications${query}`)).map(view);
}

export async function getApplication(id: string) {
  if (env.useMocks) return MOCK_APPLICATIONS.find((app) => app.id === id) ?? null;
  try {
    return view(await authenticatedHttp<InstructorApplicationDto>(`/admin/instructor-applications/${encodeURIComponent(id)}`));
  } catch (error) {
    if (error instanceof ApiRequestError && [400, 404].includes(error.status)) return null;
    throw error;
  }
}

export async function getMyApplication(state: "review" | "rejected" = "review") {
  if (env.useMocks) return MOCK_MY_APPLICATION[state];
  const result = await authenticatedHttp<InstructorApplicationDto | null>("/me/instructor-application");
  return result && view(result);
}
