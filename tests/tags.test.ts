import assert from "node:assert/strict";
import test from "node:test";

import {
  assignCategoryInData,
  createCategoryInData,
  deleteCategoryInData,
  groupProjects,
  matches,
  mergeCategories,
  normalizeCategory,
  parseTags,
  renameCategoryInData,
  split,
  toggle,
} from "../src/tags.ts";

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

test("explicit custom categories preserve order and remain visible even when empty", () => {
  const projects = ["a", "b"].map((id) => ({ id, name: id }));
  const groups = groupProjects(projects, { a: ["小红书"] }, [
    "抖音",
    "视频号",
    "小红书",
  ]);
  assert.deepEqual(
    groups.map(([tag, list]) => [tag, list.map((p) => p.id)]),
    [
      ["抖音", []],
      ["视频号", []],
      ["小红书", ["a"]],
      ["", ["b"]],
    ],
  );
});

test("v1 project tags merge seamlessly into custom categories list", () => {
  const merged = mergeCategories(["抖音"], {
    p1: ["口播", "抖音"],
    p2: ["商单"],
  });
  assert.deepEqual(merged, ["抖音", "口播", "商单"]);
});

test("create, rename (including merge), delete, and batch-assign categories", () => {
  let data = createCategoryInData({ categories: [], rows: {} }, "抖音");
  data = createCategoryInData(data, "视频号");
  data = createCategoryInData(data, "抖音"); // idempotent
  assert.deepEqual(data.categories, ["抖音", "视频号"]);

  // Batch assign p1 & p2 to 抖音
  data = assignCategoryInData(data, "抖音", ["p1", "p2"]);
  assert.deepEqual(data.rows, { p1: ["抖音"], p2: ["抖音"] });

  // Batch assign p2 & p3 to 视频号
  data = assignCategoryInData(data, "视频号", ["p2", "p3"]);
  assert.deepEqual(data.rows, {
    p1: ["抖音"],
    p2: ["抖音", "视频号"],
    p3: ["视频号"],
  });

  // Update 抖音 membership to only p3 (removes p1 & p2 from 抖音)
  data = assignCategoryInData(data, "抖音", ["p3"]);
  assert.deepEqual(data.rows, {
    p2: ["视频号"],
    p3: ["视频号", "抖音"],
  });

  // Rename 视频号 -> 微信视频号
  data = renameCategoryInData(data, "视频号", "微信视频号");
  assert.deepEqual(data.categories, ["抖音", "微信视频号"]);
  assert.deepEqual(data.rows, {
    p2: ["微信视频号"],
    p3: ["微信视频号", "抖音"],
  });

  // Rename 微信视频号 -> 抖音 merges cleanly without duplicate tags
  data = renameCategoryInData(data, "微信视频号", "抖音");
  assert.deepEqual(data.categories, ["抖音"]);
  assert.deepEqual(data.rows, { p2: ["抖音"], p3: ["抖音"] });

  // Delete 抖音 removes category and cleans up empty project rows
  data = deleteCategoryInData(data, "抖音");
  assert.deepEqual(data, { categories: [], rows: {} });
});

test("category name validation rejects empty, commas, newlines, and >32 chars", () => {
  assert.equal(normalizeCategory("  抖音  "), "抖音");
  assert.equal(normalizeCategory("   "), null);
  assert.equal(normalizeCategory("抖音,小红书"), null);
  assert.equal(normalizeCategory("抖音，小红书"), null);
  assert.equal(normalizeCategory("a\nb"), null);
  assert.equal(normalizeCategory("x".repeat(33)), null);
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
