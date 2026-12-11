import { z } from "zod";
import type { CourseStatus } from "./course-authoring";

export const MetricsQuerySchema = z.object({
  period: z.enum(["7d", "30d", "6m", "12m"]).default("6m"),
  courseId: z.uuid().optional(),
});
export type MetricsQuery = z.infer<typeof MetricsQuerySchema>;
export type MetricTotals = {
  sales: number;
  grossCents: number;
  refundedCents: number;
  revenueCents: number;
  enrollments: number;
  started: number;
  completed: number;
  averageProgress: number | null;
  completionRate: number | null;
};
export type CourseMetricsDto = {
  period: MetricsQuery["period"];
  startsAt: string;
  asOf: string;
  bucket: "day" | "month";
  totals: MetricTotals;
  courses: { id: string; title: string; area: string; status: CourseStatus }[];
  byCourse: ({ id: string } & MetricTotals)[];
  byArea: ({ area: string } & MetricTotals)[];
  timeline: ({ date: string; areas: { area: string; grossCents: number }[] } & MetricTotals)[];
  recentSales: { id: string; course: string; amountCents: number; date: string; method: "PIX" | "CARD" }[];
  pendingApplications?: number;
};
