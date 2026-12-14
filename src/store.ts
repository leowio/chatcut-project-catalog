import type { PluginClientContext } from "@chatcut/plugin";
import { useSyncExternalStore } from "react";

export function createTagStore(ctx: PluginClientContext) {
  const { remote, locale } = ctx;
  const listeners = new Set<() => void>();
  let data: Record<string, string[]> = {};
  let error = false;
  let loaded = false;
  const subscribe = (f: () => void) => {
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  };
  function useTags() {
    useSyncExternalStore(locale!.subscribe, locale!.getSnapshot);
    const rows = useSyncExternalStore(subscribe, () => data);
    return { rows, error, loaded };
  }
  const channel = new BroadcastChannel("chatcut.project-tags");
  // The JSON backend has a single live handle per domain. Keep each lease short.
  const transact = (save?: { id: string; tags: string[] }) =>
    navigator.locks.request("chatcut.project-tags", async () => {
      if (ctx.signal.aborted) return;
      try {
        if (save) {
          const result = await remote.projectTags.save(save.id, save.tags);
          if (!result.ok) throw result.error;
          if (ctx.signal.aborted) return;
          channel.postMessage("refresh");
        }
        const result = await remote.projectTags.read();
        if (!result.ok) throw result.error;
        if (ctx.signal.aborted) return;
        data = result.value;
        loaded = true;
        error = false;
      } catch (e) {
        error = true;
        data = { ...data };
        console.error(e);
      }
      for (const listener of listeners) listener();
      return !error;
    });
  channel.onmessage = () => void transact();
  ctx.effect(() => () => channel.close());
  return { useTags, transact };
}
