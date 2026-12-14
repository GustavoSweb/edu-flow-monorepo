"use client";

import type { CourseSummary } from "@eduflow/contracts";
import { useState } from "react";
import { CourseCard } from "@/entities/course";
import { ButtonLink, Chip } from "@/shared/ui";

export function FeaturedCourses({ courses }: { courses: CourseSummary[] }) {
  const [area, setArea] = useState<string | null>(null);
  const availableAreas = Array.from(new Set(courses.map((course) => course.area)));
  const shown = courses.filter((course) => !area || course.area === area).slice(0, 3);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="destaques" className="font-display text-3xl font-bold">Cursos em destaque</h2>
        <ButtonLink href="/cursos" variant="secondary" size="sm">Ver catálogo completo</ButtonLink>
      </div>
      {courses.length === 0 && <p className="text-muted">Ainda não há cursos publicados.</p>}
      {availableAreas.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar cursos em destaque por área">
          <Chip active={area === null} onClick={() => setArea(null)}>Todos</Chip>
          {availableAreas.map((category) => (
            <Chip key={category} active={area === category} onClick={() => setArea(category)}>{category}</Chip>
          ))}
        </div>
      )}
      {shown.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-live="polite">
          {shown.map((course, index) => (
            <CourseCard key={course.id} course={course} index={index} />
          ))}
        </div>
      )}
    </>
  );
}
