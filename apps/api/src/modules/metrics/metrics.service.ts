import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { CourseMetricsDto, MetricsQuery, MetricTotals } from "@eduflow/contracts";
import { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma";

const zone = "America/Sao_Paulo";
const localDate = new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format;
type Counts = Pick<MetricTotals, "sales" | "grossCents" | "refundedCents" | "enrollments" | "started" | "completed"> & {
  progressSum: number;
};
type Entry = Partial<Counts> & { courseId: string; date: string };

function aggregate(rows: Partial<Counts>[]): MetricTotals {
  const counts: Counts = { sales: 0, grossCents: 0, refundedCents: 0, enrollments: 0, started: 0, completed: 0, progressSum: 0 };
  for (const row of rows) {
    for (const key of Object.keys(counts) as (keyof Counts)[]) counts[key] += row[key] ?? 0;
  }
  const { progressSum, ...totals } = counts;
  const percentage = (sum: number) => counts.enrollments ? Math.round(sum * 1000 / counts.enrollments) / 10 : null;
  return { ...totals, revenueCents: counts.grossCents - counts.refundedCents,
    averageProgress: percentage(progressSum), completionRate: percentage(counts.completed) };
}

function group<T, K>(rows: T[], key: (row: T) => K) {
  const data = new Map<K, T[]>();
  for (const row of rows) {
    const id = key(row);
    const bucket = data.get(id) ?? [];
    bucket.push(row);
    data.set(id, bucket);
  }
  return data;
}

function windowFor(period: MetricsQuery["period"], now: Date) {
  const current = new Date(`${localDate(now)}T00:00:00.000Z`);
  const start = new Date(current);
  const bucket = period === "7d" ? "day" : "month";
  if (period === "7d" || period === "30d") start.setUTCDate(start.getUTCDate() - (period === "7d" ? 6 : 29));
  else {
    start.setUTCDate(1);
    start.setUTCMonth(start.getUTCMonth() - (period === "6m" ? 5 : 11));
  }
  const dates: string[] = [];
  const cursor = new Date(start);
  if (bucket === "month") cursor.setUTCDate(1);
  while (cursor <= current) {
    dates.push(cursor.toISOString().slice(0, 10));
    if (bucket === "month") cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    else cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return { bucket, dates, startDate: start.toISOString().slice(0, 10) } as const;
}

@Injectable()
export class MetricsService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  async dashboard({ period, courseId }: MetricsQuery, ownerId?: string): Promise<CourseMetricsDto> {
    const now = new Date();
    const { bucket, dates, startDate } = windowFor(period, now);
    const start = Prisma.sql`(${startDate}::date::timestamp AT TIME ZONE ${zone})`;
    const scope = Prisma.sql`
      SELECT id, area FROM courses WHERE (${ownerId ?? null}::uuid IS NULL OR owner_id = ${ownerId ?? null}::uuid)
        AND (${courseId ?? null}::uuid IS NULL OR id = ${courseId ?? null}::uuid)
    `;
    const saleScope = ownerId ? Prisma.sql`AND (o.instructor_id IS NULL OR o.instructor_id = ${ownerId}::uuid)` : Prisma.empty;
    const [courses, finance, learning, recent, pendingApplications] = await this.db.$transaction([
      this.db.course.findMany({ where: { ownerId }, select: { id: true, title: true, area: true, status: true },
        orderBy: [{ title: "asc" }, { id: "asc" }] }),
      this.db.$queryRaw<Entry[]>`
        WITH scoped AS (${scope}), events AS (
          SELECT o.course_id, o.confirmed_at AS happened, 1 AS sales, o.total_cents AS gross, 0 AS refunded
          FROM orders o JOIN scoped c ON c.id = o.course_id
          WHERE o.status IN ('PAID', 'REFUND_REQUESTED', 'REFUNDED') AND o.total_cents > 0
            AND o.confirmed_at >= ${start} AND o.confirmed_at <= ${now} ${saleScope}
          UNION ALL
          SELECT o.course_id, r.resolved_at, 0, 0, o.total_cents
          FROM refunds r JOIN orders o ON o.id = r.order_id JOIN scoped c ON c.id = o.course_id
          WHERE r.status = 'COMPLETED' AND r.resolved_at >= ${start} AND r.resolved_at <= ${now} ${saleScope}
        )
        SELECT course_id AS "courseId", date_trunc(${bucket}, happened AT TIME ZONE ${zone})::date::text AS date,
          SUM(sales)::integer AS sales, SUM(gross)::double precision AS "grossCents", SUM(refunded)::double precision AS "refundedCents"
        FROM events GROUP BY 1, 2
      `,
      this.db.$queryRaw<Entry[]>`
        WITH scoped AS (${scope}),
        cohort_periods AS (
          SELECT e.id, e.course_id, e.enrolled_at, coalesce(o.subscription_id, e.id) AS cohort_id
          FROM enrollments e JOIN scoped c ON c.id = e.course_id JOIN orders o ON o.id = e.order_id
          WHERE e.revoked_at IS NULL AND e.enrolled_at >= ${start} AND e.enrolled_at <= ${now}
        ),
        cohort AS (
          SELECT DISTINCT ON (cohort_id) id, course_id,
            min(enrolled_at) OVER (PARTITION BY cohort_id) AS enrolled_at
          FROM cohort_periods ORDER BY cohort_id, cohort_periods.enrolled_at DESC, id
        ),
        lesson_totals AS (
          SELECT m.course_id, count(*) AS total FROM lessons l JOIN modules m ON m.id = l.module_id
          JOIN scoped c ON c.id = m.course_id GROUP BY m.course_id
        ),
        progress AS (
          SELECT e.id, count(*) AS done FROM cohort e
          JOIN lesson_progress p ON p.enrollment_id = e.id AND p.completed_at <= ${now}
          JOIN lessons l ON l.id = p.lesson_id JOIN modules m ON m.id = l.module_id AND m.course_id = e.course_id
          GROUP BY e.id
        )
        SELECT e.course_id AS "courseId", date_trunc(${bucket}, e.enrolled_at AT TIME ZONE ${zone})::date::text AS date,
          count(*)::int AS enrollments, count(*) FILTER (WHERE p.done > 0)::int AS started,
          count(*) FILTER (WHERE t.total > 0 AND p.done = t.total)::int AS completed,
          sum(coalesce(p.done::double precision / nullif(t.total, 0), 0)) AS "progressSum"
        FROM cohort e LEFT JOIN lesson_totals t ON t.course_id = e.course_id LEFT JOIN progress p ON p.id = e.id
        GROUP BY 1, 2
      `,
      this.db.$queryRaw<CourseMetricsDto["recentSales"]>`
        WITH scoped AS (${scope})
        SELECT o.id, o.course_title AS course, o.total_cents AS "amountCents", o.method::text AS method,
          to_char(o.confirmed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS date
        FROM orders o JOIN scoped c ON c.id = o.course_id
        WHERE o.status IN ('PAID', 'REFUND_REQUESTED', 'REFUNDED') AND o.total_cents > 0 AND o.method IN ('PIX', 'CARD')
          AND o.confirmed_at >= ${start} AND o.confirmed_at <= ${now} ${saleScope}
        ORDER BY o.confirmed_at DESC, o.id DESC LIMIT 8
      `,
      this.db.instructorApplication.count({ where: { status: "REVIEW", ...(ownerId && { applicantId: ownerId }) } }),
    ], { isolationLevel: "RepeatableRead" });
    if (courseId && !courses.some(({ id }) => id === courseId)) throw new NotFoundException("Curso não encontrado.");

    const selected = courseId ? courses.filter(({ id }) => id === courseId) : courses;
    const rows = [...finance, ...learning];
    const byCourse = group(rows, (row) => row.courseId);
    const byDate = group(rows, (row) => row.date);
    const areas = group(selected, (course) => course.area);
    const courseAreas = new Map(selected.map(({ id, area }) => [id, area]));
    return {
      period, bucket, startsAt: startDate, asOf: now.toISOString(), courses, totals: aggregate(rows),
      byCourse: selected.map(({ id }) => ({ id, ...aggregate(byCourse.get(id) ?? []) })),
      byArea: [...areas].map(([area, entries]) => ({ area, ...aggregate(entries.flatMap(({ id }) => byCourse.get(id) ?? [])) })),
      timeline: dates.map((date) => {
        const entries = byDate.get(date) ?? [];
        const areaEntries = group(entries, (row) => courseAreas.get(row.courseId)!);
        return { date, ...aggregate(entries), areas: [...areaEntries].map(([area, values]) => ({
          area, grossCents: aggregate(values).grossCents,
        })) };
      }),
      recentSales: recent, ...(ownerId ? {} : { pendingApplications }),
    };
  }
}
