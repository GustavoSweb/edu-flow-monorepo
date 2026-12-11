export class LearningError extends Error {
  constructor(message = "Curso ou aula indisponível para esta matrícula.") { super(message); }
}

export function accessDeadline(start: Date) {
  const until = new Date(start);
  until.setUTCFullYear(start.getUTCFullYear() + 1);
  if (until.getUTCMonth() !== start.getUTCMonth()) until.setUTCDate(0);
  return until;
}
