import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const kit = process.env.CHATCUT_PLUGIN_KIT;
if (!kit)
  throw Error("请将 CHATCUT_PLUGIN_KIT 指向已安装依赖的 ChatCut 插件开发套件。");
const command = process.argv[2];
const args = [resolve(kit, "author.mjs"), command, root];
const output = resolve(root, "dist/chatcut-project-catalog.chatcutplugin");
if (command === "build") {
  mkdirSync(resolve(root, "dist"), { recursive: true });
  args.push("--out", output);
}
const result = spawnSync(process.execPath, args, {
  cwd: root,
  encoding: "utf8",
  stdio: ["ignore", "pipe", "inherit"],
});
if (result.error) throw result.error;
if (result.status !== 0 || command !== "build") {
  process.stdout.write(result.stdout);
  process.exitCode = result.status ?? 1;
} else {
  // SDK 0.1 includes per-build absolute temp paths in Typert source comments.
  // Normalize only its generated module labels, without touching plugin code.
  const pkg = JSON.parse(readFileSync(output, "utf8"));
  pkg.sources.remote = pkg.sources.remote.replace(
    /^\/\/ [^\r\n]*chatcut-plugin-typert-[^/\\\r\n]+[/\\]packages[/\\]plugin[/\\]lib[/\\]([\w.-]+\.js)$/gm,
    "// generated/$1",
  );
  const bytes = JSON.stringify(pkg) + "\n";
  if (
    /chatcut-plugin-typert-|\/Users\/|\/private\/var\/folders\/|[A-Z]:\\\\Users\\\\/i.test(
      bytes,
    )
  )
    throw Error("构建产物包含本地路径，请检查后再发布");
  writeFileSync(output, bytes);
  console.log(createHash("sha256").update(bytes).digest("hex"), output);
}
