import assert from "node:assert/strict";
import test from "node:test";

import { groupProjects, matches, parseTags, split, toggle } from "../src/tags.ts";

test("only current projects appear on the board, once per tag", () => {
  const projects = ["a", "b", "c"].map((id) => ({ id, name: id }));
  const groups = groupProjects(projects, {
    a: ["咖啡", "访谈", "咖啡"],
    b: ["咖啡"],
    removed: ["过期"],
  });
  assert.deepEqual(
    groups.map(([tag, list]) => [tag, list.map((p) => p.id)]),
    [
      ["咖啡", ["a", "b"]],
      ["访谈", ["a"]],
      ["", ["c"]],
    ],
  );
});
test("tag filters distinguish untagged, any, all and no selection", () => {
  const tags = ["咖啡", "访谈"];
  assert.equal(matches(["咖啡"], { mode: "any", tags }), true);
  assert.equal(matches(["访谈"], { mode: "all", tags }), false);
  assert.equal(matches(["访谈", "咖啡", "其他"], { mode: "all", tags }), true);
  assert.equal(matches(undefined, { mode: "untagged", tags: [] }), true);
  assert.equal(matches(["未分类"], { mode: "untagged", tags: [] }), false);
  assert.equal(matches(undefined, { mode: "any", tags: [] }), true);
});
test("manual tags can be added and removed without duplicates", () => {
  assert.deepEqual(toggle(split("咖啡, 咖啡， 访谈"), "咖啡"), ["访谈"]);
});
test("AI suggestions are bounded strings, not project mutations", () => {
  assert.deepEqual(parseTags('```json\n{"tags":[" 访谈","访谈","咖啡"]}\n```'), [
    "访谈",
    "咖啡",
  ]);
  for (const tags of [null, [], [1], ["a,b"], ["x".repeat(33)], Array(6).fill("abc")]) {
    assert.throws(() => parseTags(JSON.stringify({ tags })));
  }
  assert.throws(() => parseTags("some text"));
});
