import type { LibraryProject } from "@chatcut/plugin";

export type Rows = Record<string, string[]>;
export type CatalogData = {
  categories: string[];
  rows: Rows;
};
export type Filter = { tags: string[]; mode: "any" | "all" | "untagged" };
export const empty: Filter = { tags: [], mode: "any" };
export const MAX_TAGS_PER_PROJECT = 20;
export const MAX_TAG_LENGTH = 32;
export const MAX_CATEGORIES = 100;

export function normalizeCategory(raw: string): string | null {
  const name = raw.trim();
  if (!name || name.length > MAX_TAG_LENGTH || /[,，\r\n]/.test(name)) {
    return null;
  }
  return name;
}

export function split(text: string) {
  return [
    ...new Set(
      text
        .split(/[,，\n]/)
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  ];
}

export function toggle(list: string[], tag: string) {
  return list.includes(tag) ? list.filter((v) => v !== tag) : [...list, tag];
}

export function mergeCategories(categories: readonly string[], rows: Rows): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const name of categories) {
    const trimmed = name.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      ordered.push(trimmed);
    }
  }
  const derived: string[] = [];
  for (const tags of Object.values(rows)) {
    for (const tag of tags) {
      const trimmed = tag.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        derived.push(trimmed);
      }
    }
  }
  derived.sort((a, b) => a.localeCompare(b));
  return [...ordered, ...derived];
}

export function matches(tags: string[] = [], filter: Filter) {
  if (filter.mode === "untagged") return !tags.length;
  const has = (tag: string) => tags.includes(tag);
  return (
    !filter.tags.length ||
    (filter.mode === "all" ? filter.tags.every(has) : filter.tags.some(has))
  );
}

export function groupProjects(
  projects: readonly LibraryProject[],
  rows: Rows,
  categories: readonly string[] = [],
) {
  const groups = new Map<string, LibraryProject[]>();
  const explicitOrder = new Map<string, number>();
  for (const raw of categories) {
    const name = raw.trim();
    if (name && !explicitOrder.has(name)) {
      explicitOrder.set(name, explicitOrder.size);
      groups.set(name, []);
    }
  }
  for (const project of projects) {
    const tags = rows[project.id];
    for (const tag of tags?.length ? new Set(tags) : [""]) {
      const group = groups.get(tag) ?? [];
      group.push(project);
      groups.set(tag, group);
    }
  }
  return [...groups].sort(([a, x], [b, y]) => {
    if (!a) return 1;
    if (!b) return -1;
    const ai = explicitOrder.get(a);
    const bi = explicitOrder.get(b);
    if (ai !== undefined && bi !== undefined) return ai - bi;
    if (ai !== undefined) return -1;
    if (bi !== undefined) return 1;
    return y.length - x.length || a.localeCompare(b);
  });
}

export function createCategoryInData(data: CatalogData, rawName: string): CatalogData {
  const name = normalizeCategory(rawName);
  if (!name) throw Error("Invalid category name");
  const categories = mergeCategories(data.categories, data.rows);
  if (categories.includes(name)) return { categories, rows: data.rows };
  if (categories.length >= MAX_CATEGORIES) throw Error("Too many categories");
  return { categories: [...categories, name], rows: data.rows };
}

export function renameCategoryInData(
  data: CatalogData,
  rawFrom: string,
  rawTo: string,
): CatalogData {
  const from = rawFrom.trim();
  const to = normalizeCategory(rawTo);
  if (!from || !to) throw Error("Invalid category name");
  const current = mergeCategories(data.categories, data.rows);
  const categories: string[] = [];
  const seen = new Set<string>();
  for (const cat of current) {
    const next = cat === from ? to : cat;
    if (!seen.has(next)) {
      seen.add(next);
      categories.push(next);
    }
  }
  if (!seen.has(to)) {
    if (categories.length >= MAX_CATEGORIES) throw Error("Too many categories");
    categories.push(to);
  }
  const rows: Rows = {};
  for (const [id, tags] of Object.entries(data.rows)) {
    const next = [...new Set(tags.map((tag) => (tag === from ? to : tag)))];
    if (next.length) rows[id] = next;
  }
  return { categories, rows };
}

export function deleteCategoryInData(data: CatalogData, rawName: string): CatalogData {
  const name = rawName.trim();
  if (!name) return data;
  const categories = mergeCategories(data.categories, data.rows).filter(
    (cat) => cat !== name,
  );
  const rows: Rows = {};
  for (const [id, tags] of Object.entries(data.rows)) {
    const next = tags.filter((tag) => tag !== name);
    if (next.length) rows[id] = next;
  }
  return { categories, rows };
}

export function assignCategoryInData(
  data: CatalogData,
  rawCategory: string,
  projectIds: readonly string[],
): CatalogData {
  const category = normalizeCategory(rawCategory);
  if (!category) throw Error("Invalid category name");
  const nextBase = createCategoryInData(data, category);
  const target = new Set(projectIds);
  const rows: Rows = {};
  const allIds = new Set([...Object.keys(nextBase.rows), ...target]);
  for (const id of allIds) {
    const existing = nextBase.rows[id] ?? [];
    const has = existing.includes(category);
    let next: string[];
    if (target.has(id)) {
      if (has) {
        next = existing;
      } else {
        if (existing.length >= MAX_TAGS_PER_PROJECT) {
          throw Error("Too many tags for project");
        }
        next = [...existing, category];
      }
    } else {
      next = has ? existing.filter((tag) => tag !== category) : existing;
    }
    if (next.length) rows[id] = next;
  }
  return { categories: nextBase.categories, rows };
}

export function parseTags(reply: string) {
  const raw = reply
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const tags: unknown = JSON.parse(raw)?.tags;
  if (
    !Array.isArray(tags) ||
    !tags.length ||
    tags.length > 5 ||
    !tags.every(
      (s) =>
        typeof s === "string" &&
        s.trim() &&
        s.length <= MAX_TAG_LENGTH &&
        !/[,，\r\n]/.test(s),
    )
  )
    throw Error("Invalid tag response");
  return [...new Set(tags.map((s: string) => s.trim()))];
}
