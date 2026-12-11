import type { CourseProgressDto } from "@eduflow/contracts";

export function summarizeProgress(completed: number, total: number, certificate: { issuedAt: Date | null; revokedAt: Date | null } | null): CourseProgressDto {
  return {
    completed,
    total,
    percent: total === 0 ? 0 : Math.floor(completed * 100 / total),
    certificate: certificate && !certificate.revokedAt ? certificate.issuedAt ? "ISSUED" : "PENDING" : null,
  };
}
