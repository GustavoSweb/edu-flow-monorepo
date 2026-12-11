import type { AssessmentDto, AssessmentPerformanceDto, QuestionFilters, QuestionSummaryDto } from "@eduflow/contracts";
import { ApiRequestError } from "@/shared/api";
import { authenticatedHttp } from "@/shared/server-api";

type QuestionBank = {
  items: QuestionSummaryDto[];
  page: number;
  total: number;
  facets: { boards: string[]; disciplines: string[]; topics: string[]; years: number[] };
};

export function questionQuery(filters: QuestionFilters, page = 1) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, String(value));
  }
  if (page > 1) params.set("page", String(page));
  return params.toString();
}

export function loadQuestionBank(filters: QuestionFilters, page = 1) {
  return authenticatedHttp<QuestionBank>(`/questions?${questionQuery(filters, page)}`);
}

export async function getAssessment(id: string) {
  try {
    return await authenticatedHttp<AssessmentDto>(`/me/assessments/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiRequestError && [400, 404].includes(error.status)) return null;
    throw error;
  }
}

export function getPerformance() {
  return authenticatedHttp<AssessmentPerformanceDto>("/me/performance");
}
