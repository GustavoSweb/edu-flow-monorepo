import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { Inject, Injectable } from "@nestjs/common";
import type { CatalogQuery } from "@eduflow/contracts";
import { Prisma } from "../../../generated/prisma/client";
import { PrismaService } from "../../../prisma";
import { courseReviewed } from "../../notifications";
import {
  CatalogError, CourseRepository, assertPublishable, assertRevision, courseNotFound,
  type CourseInfo, type CourseRecord, type Decision, type Edit, type Structure,
} from "../domain/course";

const include = {
  owner: { select: { name: true } },
  modules: { orderBy: { position: "asc" }, include: { lessons: { orderBy: { position: "asc" } } } },
} satisfies Prisma.CourseInclude;

const publicInclude = {
  owner: include.owner,
  modules: { orderBy: { position: "asc" }, select: { title: true, lessons: { select: { kind: true } } } },
} satisfies Prisma.CourseInclude;

async function lockedCourse(db: Prisma.TransactionClient, id: string, ownerId?: string) {
  await db.$queryRaw`SELECT id FROM courses WHERE id = ${id}::uuid AND (${ownerId ?? null}::uuid IS NULL OR owner_id = ${ownerId ?? null}::uuid) FOR UPDATE`;
  const course = await db.course.findFirst({ where: { id, ownerId }, include });
  if (!course) throw courseNotFound();
  return course;
}

function assertStructure(course: CourseRecord, modules: Structure) {
  const byId = new Map(modules.map((module) => [module.id, new Set(module.lessons.map((lesson) => lesson.id))]));
  if (course.modules.some((module) => !byId.has(module.id)
    || module.lessons.some((lesson) => !byId.get(module.id)?.has(lesson.id)))) {
    throw new CatalogError("COURSE_CONFLICT", "A estrutura enviada não contém todos os módulos e aulas existentes.");
  }
}

async function updateStructure(db: Prisma.TransactionClient, course: CourseRecord, modules: Structure) {
  assertStructure(course, modules);
  const existing = new Map(course.modules.map((module) => [module.id, module]));
  const newModules: Prisma.CourseModuleCreateManyInput[] = [];
  const newLessons: Prisma.LessonCreateManyInput[] = [];
  for (const [position, module] of modules.entries()) {
    const saved = existing.get(module.id);
    if (!saved) newModules.push({ id: module.id, courseId: course.id, title: module.title, position });
    else await db.courseModule.update({ where: { id: module.id }, data: { title: module.title, position } });

    const lessonIds = new Set(saved?.lessons.map((lesson) => lesson.id));
    for (const [lessonPosition, lesson] of module.lessons.entries()) {
      if (!lessonIds.has(lesson.id)) {
        newLessons.push({ id: lesson.id, moduleId: module.id, title: lesson.title, position: lessonPosition });
      } else {
        await db.lesson.update({ where: { id: lesson.id }, data: { title: lesson.title, position: lessonPosition } });
      }
    }
  }
  if (newModules.length) await db.courseModule.createMany({ data: newModules });
  if (newLessons.length) await db.lesson.createMany({ data: newLessons });
}

async function changes(db: Prisma.TransactionClient, course: CourseRecord, change: Edit): Promise<Prisma.CourseUpdateInput> {
  switch (change.kind) {
    case "info":
      return change.data;
    case "price":
      return { ...change.data, ...(change.data.priceCents === 0 ? { monthlyPriceCents: null } : {}) };
    case "structure":
      await updateStructure(db, course, change.data);
      return {};
    case "lesson": {
      const lesson = course.modules.flatMap((module) => module.lessons).find(({ id }) => id === change.id);
      if (!lesson) throw courseNotFound();
      const { title, kind, content, practice, description, freePreview, allowDownload } = change.data;
      const assetKey = change.attachment?.key ?? (kind === lesson.kind ? lesson.assetKey : null);
      const assetName = change.attachment?.name ?? (kind === lesson.kind ? lesson.assetName : null);
      if ((kind === "VIDEO" || kind === "PDF") && !assetKey) {
        throw new CatalogError("INVALID_COURSE_FILE", "Envie o material desta aula.");
      }
      await db.lesson.update({ where: { id: lesson.id }, data: { title, kind, content,
        practice: practice ?? Prisma.DbNull, description, freePreview, allowDownload, assetKey, assetName } });
      return {};
    }
    case "submit":
      assertPublishable(course);
      return { status: "REVIEW", submittedAt: new Date(), reviewComment: null };
  }
}

function unchanged(course: CourseRecord, change: Edit) {
  if (change.kind === "info" || change.kind === "price") {
    return Object.entries(change.data).every(([key, value]) => course[key as keyof CourseRecord] === value);
  }
  if (change.kind === "structure") {
    const current = course.modules.map(({ id, title, lessons }) => ({
      id, title, lessons: lessons.map(({ id, title }) => ({ id, title })),
    }));
    return JSON.stringify(current) === JSON.stringify(change.data);
  }
  if (change.kind === "lesson" && !change.attachment) {
    const lesson = course.modules.flatMap((module) => module.lessons).find(({ id }) => id === change.id);
    const { revision: _revision, upload: _upload, ...fields } = change.data;
    return lesson && Object.entries(fields).every(([key, value]) => isDeepStrictEqual(lesson[key as keyof typeof lesson], value));
  }
  return false;
}

@Injectable()
export class PrismaCourseRepository extends CourseRepository {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) { super(); }

  create(ownerId: string, info: CourseInfo) {
    const id = randomUUID();
    const slug = info.title.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);
    return this.db.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM users WHERE id = ${ownerId}::uuid FOR UPDATE`;
      if (!await db.user.findFirst({ where: { id: ownerId, role: "INSTRUCTOR", blockedAt: null }, select: { id: true } })) {
        throw new CatalogError("COURSE_CONFLICT", "A conta não pode criar cursos.");
      }
      return db.course.create({ data: { ...info, id, ownerId, slug: slug ? `${slug}-${id}` : id }, include });
    });
  }

  list(ownerId?: string) {
    return this.db.course.findMany({ where: { ownerId }, orderBy: [{ updatedAt: "desc" }, { id: "asc" }], include });
  }

  find(id: string, ownerId?: string) {
    return this.db.course.findFirst({ where: { id, ownerId }, include });
  }

  findPublished(slug: string) {
    return this.db.course.findFirst({ where: { slug, status: "PUBLISHED" }, include: publicInclude });
  }

  async listPublished(query: CatalogQuery, page: number, pageSize: number) {
    const price: Record<CatalogQuery["preco"][number], Prisma.IntNullableFilter> = {
      gratis: { equals: 0 }, "ate-150": { gt: 0, lte: 15000 }, "150-300": { gt: 15000, lte: 30000 },
    };
    const search = query.q ? { contains: query.q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const } : undefined;
    const where: Prisma.CourseWhereInput = {
      status: "PUBLISHED",
      area: query.area.length ? { in: query.area } : undefined,
      examBoard: query.banca.length ? { in: query.banca } : undefined,
      AND: [
        ...(search ? [{ OR: [{ title: search }, { subtitle: search }, { area: search }, { examBoard: search }] }] : []),
        ...(query.preco.length ? [{ OR: query.preco.map((range) => ({ priceCents: price[range] })) }] : []),
      ],
    };
    const [items, total] = await this.db.$transaction([
      this.db.course.findMany({
        where, skip: (page - 1) * pageSize, take: pageSize, include: publicInclude,
        orderBy: [...(query.ordem === "menor-preco" ? [{ priceCents: "asc" as const }] : []), { publishedAt: "desc" }, { id: "asc" }],
      }),
      this.db.course.count({ where }),
    ], { isolationLevel: "RepeatableRead" });
    return { items, total };
  }

  async edit(id: string, ownerId: string, revision: number, change: Edit) {
    try {
      return await this.db.$transaction(async (db) => {
        const course = await lockedCourse(db, id, ownerId);
        assertRevision(course, revision);
        if (unchanged(course, change)) return course;
        const data = await changes(db, course, change);
        return db.course.update({
          where: { id },
          data: {
            ...(course.status === "PUBLISHED" ? { status: "REVIEW", submittedAt: new Date(), reviewComment: null } : {}),
            ...data,
            revision: { increment: 1 },
          },
          include,
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new CatalogError("COURSE_CONFLICT", "O identificador do módulo ou da aula já existe.");
      }
      throw error;
    }
  }

  review(id: string, reviewerId: string, decision: Decision) {
    return this.db.$transaction(async (db) => {
      const course = await lockedCourse(db, id);
      assertRevision(course, decision.revision);
      if (course.status !== "REVIEW") throw new CatalogError("COURSE_CONFLICT", "O curso não está aguardando revisão.");
      const now = new Date();
      if (decision.decision === "approve") assertPublishable(course);
      const updated = await db.course.update({
        where: { id }, include,
        data: {
          status: decision.decision === "approve" ? "PUBLISHED" : "DRAFT",
          publishedAt: decision.decision === "approve" ? now : null,
          reviewerId, reviewedAt: now, reviewComment: decision.comment || null, revision: { increment: 1 },
        },
      });
      await courseReviewed(db, updated, decision.decision === "approve", decision.comment);
      return updated;
    });
  }

  async unpublish(id: string, reviewerId: string) {
    await this.db.$transaction(async (db) => {
      const course = await lockedCourse(db, id);
      if (course.status !== "PUBLISHED") throw new CatalogError("COURSE_CONFLICT", "Apenas cursos publicados podem ser despublicados.");
      await db.course.update({
        where: { id },
        data: { status: "UNPUBLISHED", reviewerId, reviewedAt: new Date(), revision: { increment: 1 } },
      });
    });
  }
}
