import { MetricsQuerySchema, type CourseMetricsDto, type MetricsQuery } from "@eduflow/contracts";
import { notFound } from "next/navigation";
import { ApiRequestError } from "@/shared/api";
import { authenticatedHttp } from "@/shared/server-api";

export async function getCourseMetrics(role: "admin" | "instructor", query: MetricsQuery) {
  const params = new URLSearchParams({ period: query.period });
  if (query.courseId) params.set("courseId", query.courseId);
  try {
    return await authenticatedHttp<CourseMetricsDto>(`/${role}/metrics?${params}`);
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) notFound();
    throw error;
  }
}

export function metricFilters(periodo?: string, curso?: string): MetricsQuery {
  const parsed = MetricsQuerySchema.safeParse({ period: periodo, courseId: curso || undefined });
  return parsed.success ? parsed.data : { period: "6m" };
}
