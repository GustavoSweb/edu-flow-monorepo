export class AssessmentError extends Error {
  constructor(readonly code: "ASSESSMENT_NOT_FOUND" | "ASSESSMENT_CONFLICT" | "INSUFFICIENT_QUESTIONS", message: string) {
    super(message);
  }
}

export function endedAt(attempt: { finishedAt: Date | null; expiresAt: Date | null }, now: Date) {
  return attempt.finishedAt ?? (attempt.expiresAt && attempt.expiresAt <= now ? attempt.expiresAt : null);
}

export function percentage(correct: number, total: number) {
  return total ? Math.round(correct * 100 / total) : 0;
}
