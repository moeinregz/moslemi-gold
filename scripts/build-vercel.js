import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { nodeFileTrace } from "@vercel/nft";

const output = ".vercel/output";
const func = path.join(output, "functions/store.func");
const entry = "server/vercel.js";
const { fileList } = await nodeFileTrace([entry]);
fileList.add("package.json");

await rm(output, { recursive: true, force: true });
await mkdir(func, { recursive: true });
await Promise.all([...fileList].map(async (file) => {
  if (!file.startsWith("server/") && !file.startsWith("node_modules/") && file !== "package.json") return;
  if (file.split(path.sep).some((part) => part === ".env" || part.startsWith(".env."))) return;
  const target = path.join(func, file);
  await mkdir(path.dirname(target), { recursive: true });
  await cp(file, target, { dereference: true });
}));
await cp("dist/index.html", path.join(func, "dist/index.html"));
await cp("dist/assets", path.join(output, "static/assets"), { recursive: true });
await writeFile(path.join(func, ".vc-config.json"), JSON.stringify({
  runtime: "nodejs22.x",
  handler: entry,
  launcherType: "Nodejs",
  maxDuration: 60,
}, null, 2));
await writeFile(path.join(output, "config.json"), JSON.stringify({
  version: 3,
  routes: [
    { src: "/assets/.*", headers: { "cache-control": "public, max-age=31536000, immutable" }, continue: true },
    { handle: "filesystem" },
    { src: "/(.*)", dest: "/store?__store_path=$1" },
  ],
}, null, 2));
