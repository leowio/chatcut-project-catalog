import type { LibraryProject } from "@chatcut/plugin";

export type Rows = Record<string, string[]>;
export type Filter = { tags: string[]; mode: "any" | "all" | "untagged" };
export const empty: Filter = { tags: [], mode: "any" };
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
export function matches(tags: string[] = [], filter: Filter) {
  if (filter.mode === "untagged") return !tags.length;
  const has = (tag: string) => tags.includes(tag);
  return (
    !filter.tags.length ||
    (filter.mode === "all" ? filter.tags.every(has) : filter.tags.some(has))
  );
}
export function groupProjects(projects: readonly LibraryProject[], rows: Rows) {
  const groups = new Map<string, LibraryProject[]>();
  for (const project of projects) {
    const tags = rows[project.id];
    for (const tag of tags?.length ? new Set(tags) : [""]) {
      const group = groups.get(tag) ?? [];
      group.push(project);
      groups.set(tag, group);
    }
  }
  return [...groups].sort(([a, x], [b, y]) =>
    !a ? 1 : !b ? -1 : y.length - x.length || a.localeCompare(b),
  );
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
        typeof s === "string" && s.trim() && s.length <= 32 && !/[,，\r\n]/.test(s),
    )
  )
    throw Error("Invalid tag response");
  return [...new Set(tags.map((s: string) => s.trim()))];
}
