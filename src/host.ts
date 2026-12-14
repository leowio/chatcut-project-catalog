import type { Context } from "@deepseek-ai/cordis";
import { Remote, TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import { defineDomain, domainTable } from "@deepseek-ai/dsh-storage-domain";
import { z } from "zod";

const schema = z.object({
  tags: z.array(z.string().trim().min(1).max(32)).max(20),
});
const spec = defineDomain({
  name: "chatcut_project_tags",
  version: 1,
  tables: { projects: domainTable(schema) },
});
export const inject = ["storageDomain"];

export class Tags extends TypertRemoteService {
  constructor(private host: Context) {
    super(host, "projectTags");
  }
  @Remote async read(): Promise<Record<string, string[]>> {
    const db = await this.host.storageDomain.open(spec);
    try {
      return Object.fromEntries(
        [...db.table("projects").entries()].map(([id, row]) => [id, row.tags]),
      );
    } finally {
      await db.close();
    }
  }
  @Remote async save(id: string, tags: string[]): Promise<boolean> {
    const row = schema.parse({ tags });
    const db = await this.host.storageDomain.open(spec);
    try {
      if (row.tags.length) await db.table("projects").put(id, row);
      else await db.table("projects").delete(id);
      return true;
    } finally {
      await db.close();
    }
  }
}
export function apply(ctx: Context) {
  ctx.plugin(Tags);
}
