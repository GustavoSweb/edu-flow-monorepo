import type { CatalogQuery, CourseDetails, CourseSummary, Paginated } from "@eduflow/contracts";
import { ApiRequestError, delay, http } from "@/shared/api";
import { env } from "@/shared/config";
import { MOCK_COURSES } from "./mock-data";

const pendingCatalog = new Map<string, Promise<Paginated<CourseSummary>>>();

function matchesPrice(cents: number, ranges: CatalogQuery["preco"]) {
  if (ranges.length === 0) return true;
  return ranges.some((r) => (r === "gratis" ? cents === 0 : r === "ate-150" ? cents > 0 && cents <= 15000 : cents > 15000 && cents <= 30000));
}

function filterMock(query: CatalogQuery): CourseSummary[] {
  const q = query.q?.toLowerCase();
  const list = MOCK_COURSES.filter(
    (c) =>
      (!q || `${c.title} ${c.subtitle} ${c.examBoard} ${c.area}`.toLowerCase().includes(q)) &&
      (query.area.length === 0 || query.area.includes(c.area)) &&
      (query.banca.length === 0 || (c.examBoard !== "" && query.banca.includes(c.examBoard))) &&
      matchesPrice(c.priceCents, query.preco),
  );
  if (query.ordem === "menor-preco") list.sort((a, b) => a.priceCents - b.priceCents);
  if (query.ordem === "mais-questoes") list.sort((a, b) => b.questionsCount - a.questionsCount);
  return list;
}

export function catalogSearchParams(query: CatalogQuery, page = 1) {
  const sp = new URLSearchParams();
  if (query.q) sp.set("q", query.q);
  query.area.forEach((a) => sp.append("area", a));
  query.banca.forEach((b) => sp.append("banca", b));
  query.preco.forEach((p) => sp.append("preco", p));
  sp.set("ordem", query.ordem);
  if (page > 1) sp.set("page", String(page));
  return sp.toString();
}

/** GET /courses — lista do catálogo com filtros. */
export async function getCourses(query: CatalogQuery, page = 1): Promise<Paginated<CourseSummary>> {
  if (env.useMocks) {
    const items = filterMock(query);
    return { items, meta: { total: items.length, page: 1, pageSize: items.length } };
  }
  const key = catalogSearchParams({
    ...query, area: [...query.area].sort(), banca: [...query.banca].sort(), preco: [...query.preco].sort(),
  }, page);
  const pending = pendingCatalog.get(key);
  if (pending) return pending;

  // Apenas consultas simultâneas compartilham a resposta pública.
  const result = http<Paginated<CourseSummary>>(`/courses?${key}`, { cache: "no-store" })
    .finally(() => pendingCatalog.delete(key));
  pendingCatalog.set(key, result);
  return result;
}

/** GET /courses/{slug} — página de detalhes do curso. */
export async function getCourseBySlug(slug: string): Promise<CourseDetails | null> {
  if (env.useMocks) {
    await delay(0);
    return MOCK_COURSES.find((c) => c.slug === slug) ?? null;
  }
  try {
    return await http<CourseDetails>(`/courses/${encodeURIComponent(slug)}`, { cache: "no-store" });
  } catch (error) {
    if (error instanceof ApiRequestError && [400, 404].includes(error.status)) return null;
    throw error;
  }
}
