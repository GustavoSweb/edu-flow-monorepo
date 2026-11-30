"use client";

import type { CourseSummary } from "@eduflow/contracts";
import { useState } from "react";
import { CourseCard } from "@/entities/course";
import { ButtonLink, Chip } from "@/shared/ui";

const FILTERS = [
  { label: "Todos", area: null },
  { label: "Tribunais", area: "Tribunais" },
  { label: "Bancários", area: "Bancários" },
  { label: "Policiais", area: "Policiais" },
  { label: "TI", area: "TI" },
] as const;

export function FeaturedCourses({ courses }: { courses: CourseSummary[] }) {
  const [area, setArea] = useState<string | null>(null);
  const shown = courses.filter((c) => !area || c.area === area).slice(0, 3);
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="destaques" className="font-display text-3xl font-bold">
          Cursos em destaque
        </h2>
        <ButtonLink href="/cursos" variant="ghost" size="sm">
          Ver todos →
        </ButtonLink>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por área">
        {FILTERS.map((f) => (
          <Chip key={f.label} active={area === f.area} onClick={() => setArea(f.area)}>
            {f.label}
          </Chip>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-live="polite">
        {shown.map((c, i) => (
          <CourseCard key={c.id} course={c} index={i} />
        ))}
      </div>
    </>
  );
}
