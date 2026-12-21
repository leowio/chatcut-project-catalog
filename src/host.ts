import type { Context } from "@deepseek-ai/cordis";
import { Remote, TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import {
  type Domain,
  defineDomain,
  domainTable,
} from "@deepseek-ai/dsh-storage-domain";
import { z } from "zod";

import {
  assignCategoryInData,
  type CatalogData,
  createCategoryInData,
  deleteCategoryInData,
  MAX_CATEGORIES,
  MAX_TAG_LENGTH,
  MAX_TAGS_PER_PROJECT,
  mergeCategories,
  renameCategoryInData,
} from "./tags";

const storedTag = z.string().trim().min(1).max(MAX_TAG_LENGTH);
const validCategory = storedTag.refine((s) => !/[,，\r\n]/.test(s));

const projectSchema = z.object({
  tags: z.array(storedTag).max(MAX_TAGS_PER_PROJECT),
});

const categoriesSchema = z.object({
  categories: z.array(storedTag).max(MAX_CATEGORIES),
});

const spec = defineDomain({
  name: "chatcut_project_tags",
  version: 2,
  compatibleVersions: [1],
  global: {
    schema: categoriesSchema,
    initial: { categories: [] },
  },
  tables: { projects: domainTable(projectSchema) },
});

export const inject = ["storageDomain"];

type CatalogDomain = Domain<typeof spec>;

function readCurrent(db: CatalogDomain): CatalogData {
  const rows = Object.fromEntries(
    [...db.table("projects").entries()].map(([id, row]) => [id, row.tags]),
  );
  const saved = db.global.get().categories;
  return { categories: mergeCategories(saved, rows), rows };
}

async function commitCatalog(db: CatalogDomain, prev: CatalogData, next: CatalogData) {
  const table = db.table("projects");
  await db.global.set(categoriesSchema.parse({ categories: next.categories }));
  const allIds = new Set([...Object.keys(prev.rows), ...Object.keys(next.rows)]);
  for (const id of allIds) {
    const before = prev.rows[id] ?? [];
    const after = next.rows[id] ?? [];
    if (
      before.length === after.length &&
      before.every((tag, idx) => tag === after[idx])
    ) {
      continue;
    }
    if (after.length) {
      await table.put(id, projectSchema.parse({ tags: after }));
    } else {
      await table.delete(id);
    }
  }
}

export class Tags extends TypertRemoteService {
  constructor(private host: Context) {
    super(host, "projectTags");
  }

  @Remote async read(): Promise<{
    categories: string[];
    rows: Record<string, string[]>;
  }> {
    const db = await this.host.storageDomain.open(spec);
    try {
      return readCurrent(db);
    } finally {
      await db.close();
    }
  }

  @Remote async save(id: string, tags: string[]): Promise<boolean> {
    const row = projectSchema.parse({ tags: [...new Set(tags)] });
    const db = await this.host.storageDomain.open(spec);
    try {
      const current = readCurrent(db);
      const nextCategories = mergeCategories(
        [...current.categories, ...row.tags],
        current.rows,
      );
      if (nextCategories.length > MAX_CATEGORIES) {
        throw Error("Too many categories");
      }
      if (
        nextCategories.length !== current.categories.length ||
        nextCategories.some((c, i) => c !== current.categories[i])
      ) {
        await db.global.set(categoriesSchema.parse({ categories: nextCategories }));
      }
      if (row.tags.length) await db.table("projects").put(id, row);
      else await db.table("projects").delete(id);
      return true;
    } finally {
      await db.close();
    }
  }

  @Remote async createCategory(name: string): Promise<boolean> {
    const clean = validCategory.parse(name);
    const db = await this.host.storageDomain.open(spec);
    try {
      const current = readCurrent(db);
      const next = createCategoryInData(current, clean);
      await db.global.set(categoriesSchema.parse({ categories: next.categories }));
      return true;
    } finally {
      await db.close();
    }
  }

  @Remote async renameCategory(from: string, to: string): Promise<boolean> {
    const cleanTo = validCategory.parse(to);
    const db = await this.host.storageDomain.open(spec);
    try {
      const current = readCurrent(db);
      const next = renameCategoryInData(current, from, cleanTo);
      await commitCatalog(db, current, next);
      return true;
    } finally {
      await db.close();
    }
  }

  @Remote async deleteCategory(name: string): Promise<boolean> {
    const clean = storedTag.parse(name);
    const db = await this.host.storageDomain.open(spec);
    try {
      const current = readCurrent(db);
      const next = deleteCategoryInData(current, clean);
      await commitCatalog(db, current, next);
      return true;
    } finally {
      await db.close();
    }
  }

  @Remote async assignCategory(
    category: string,
    projectIds: string[],
  ): Promise<boolean> {
    const clean = validCategory.parse(category);
    const ids = z.array(z.string().min(1)).parse(projectIds);
    const db = await this.host.storageDomain.open(spec);
    try {
      const current = readCurrent(db);
      const next = assignCategoryInData(current, clean, ids);
      await commitCatalog(db, current, next);
      return true;
    } finally {
      await db.close();
    }
  }
}

export function apply(ctx: Context) {
  ctx.plugin(Tags);
}
