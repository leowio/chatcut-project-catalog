import type { PluginClientContext } from "@chatcut/plugin";
import { useSyncExternalStore } from "react";

import { type CatalogData, empty, type Filter } from "./tags";

export type CatalogMutation =
  | { type: "save"; id: string; tags: string[] }
  | { type: "createCategory"; name: string }
  | { type: "renameCategory"; from: string; to: string }
  | { type: "deleteCategory"; name: string }
  | { type: "assignCategory"; category: string; projectIds: string[] };

export function createTagStore(ctx: PluginClientContext) {
  const { remote, locale } = ctx;
  const listeners = new Set<() => void>();
  let state: CatalogData = { categories: [], rows: {} };
  let filter: Filter = empty;
  let error = false;
  let loaded = false;

  const emit = () => {
    for (const listener of listeners) listener();
  };

  const subscribe = (f: () => void) => {
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  };

  function setFilter(next: Filter | ((current: Filter) => Filter)) {
    const resolved = typeof next === "function" ? next(filter) : next;
    if (
      resolved.mode === filter.mode &&
      resolved.tags.length === filter.tags.length &&
      resolved.tags.every((tag, idx) => tag === filter.tags[idx])
    ) {
      return;
    }
    filter = resolved;
    emit();
  }

  function toggleCategoryFilter(category: string) {
    if (!category) {
      setFilter((current) =>
        current.mode === "untagged" ? empty : { mode: "untagged", tags: [] },
      );
      return;
    }
    setFilter((current) => {
      if (
        current.mode === "any" &&
        current.tags.length === 1 &&
        current.tags[0] === category
      ) {
        return empty;
      }
      return { mode: "any", tags: [category] };
    });
  }

  function useTags() {
    useSyncExternalStore(locale!.subscribe, locale!.getSnapshot);
    const snapshot = useSyncExternalStore(subscribe, () => state);
    const activeFilter = useSyncExternalStore(subscribe, () => filter);
    return {
      categories: snapshot.categories,
      rows: snapshot.rows,
      filter: activeFilter,
      error,
      loaded,
    };
  }

  const channel = new BroadcastChannel("chatcut.project-tags");

  // The JSON backend has a single live handle per domain. Keep each lease short.
  const transact = async (mutation?: CatalogMutation): Promise<boolean> => {
    const ok = await navigator.locks.request("chatcut.project-tags", async () => {
      if (ctx.signal.aborted) return false;
      try {
        if (mutation) {
          let result: { ok: boolean; error?: unknown };
          switch (mutation.type) {
            case "save":
              result = await remote.projectTags.save(mutation.id, mutation.tags);
              break;
            case "createCategory":
              result = await remote.projectTags.createCategory(mutation.name);
              break;
            case "renameCategory":
              result = await remote.projectTags.renameCategory(
                mutation.from,
                mutation.to,
              );
              break;
            case "deleteCategory":
              result = await remote.projectTags.deleteCategory(mutation.name);
              break;
            case "assignCategory":
              result = await remote.projectTags.assignCategory(
                mutation.category,
                mutation.projectIds,
              );
              break;
          }
          if (!result.ok) throw result.error;
          if (ctx.signal.aborted) return false;
          channel.postMessage("refresh");
        }
        const readResult = await remote.projectTags.read();
        if (!readResult.ok) throw readResult.error;
        if (ctx.signal.aborted) return false;
        state = readResult.value;
        loaded = true;
        error = false;
      } catch (e) {
        error = true;
        state = { categories: [...state.categories], rows: { ...state.rows } };
        console.error(e);
      }
      emit();
      return !error;
    });
    return Boolean(ok);
  };

  channel.onmessage = () => void transact();
  ctx.effect(() => () => channel.close());

  return { useTags, transact, setFilter, toggleCategoryFilter };
}
