import assert from "node:assert/strict";
import test from "node:test";

import { promptFor, suggest } from "../src/agent";

function fixture() {
  const controller = new AbortController();
  let cancelled = false;
  let running = true;
  let subscribed = false;
  let notify = () => {};
  const ready = Promise.withResolvers<void>();
  const session = {
    cancel: async () => {
      cancelled = true;
    },
    getSnapshot: () => ({
      messages: [
        {
          role: "assistant",
          blocks: [
            {
              type: "text",
              text: running ? '{"tags":[' : '{"tags":["咖啡","口播"]}',
            },
          ],
        },
      ],
      running,
    }),
    prompt: async () => ({ ok: true }),
    subscribe(listener: () => void) {
      notify = listener;
      subscribed = true;
      ready.resolve();
      return () => {
        subscribed = false;
      };
    },
  };
  const sessions = {
    create: async () => "new",
    using: async (id: string, _options: unknown, fn: (ref: unknown) => unknown) => {
      assert.equal(id, "new");
      return fn({ ready: Promise.resolve({ session }) });
    },
  };
  const result = suggest(
    sessions as unknown as Parameters<typeof suggest>[0],
    "test",
    controller.signal,
  );
  return {
    controller,
    result,
    ready: ready.promise,
    finish: () => {
      running = false;
      notify();
    },
    status: () => ({ cancelled, subscribed }),
  };
}

test("wait for the final AI response and release the listener", async () => {
  const f = fixture();
  await f.ready;
  f.finish();
  assert.deepEqual(await f.result, ["咖啡", "口播"]);
  assert.deepEqual(f.status(), { cancelled: false, subscribed: false });
});
test("cancelling releases the subscription and stops the new session", async () => {
  const f = fixture();
  await f.ready;
  f.controller.abort();
  await assert.rejects(f.result, /Cancelled/);
  assert.deepEqual(f.status(), { cancelled: true, subscribed: false });
});
test("send classification context without asset paths or hidden assets", () => {
  const project = {
    name: "饮品",
    state: { timelineId: "t" },
    timelines: {},
    assets: {
      a: { name: "beans", path: "/private/beans" },
      b: { hidden: true, name: "secret" },
    },
    transcriptionAssets: [{ utterances: [{ text: "选豆子" }] }],
  };
  const text = promptFor(
    project as unknown as Parameters<typeof promptFor>[0],
    ["咖啡"],
    "按主题",
    "zh",
  );
  assert.match(text, /beans/);
  assert.match(text, /选豆子/);
  assert.match(text, /按主题/);
  assert.doesNotMatch(text, /private|secret/);
});
