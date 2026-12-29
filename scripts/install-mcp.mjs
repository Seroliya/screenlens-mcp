// 命令行一键接入：node scripts/install-mcp.mjs dsh codex claude workbuddy   （不带参数只显示状态）
import * as esbuild from "esbuild";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

await esbuild.build({ entryPoints: ["src/main/mcp-install.ts"], bundle: true, platform: "node", format: "esm", outfile: ".e2e/mcp-install.mjs", logLevel: "warning" });
const m = await import(pathToFileURL(resolve(".e2e/mcp-install.mjs")).href);
const launch = {
  command: resolve("node_modules", "electron", "dist", readFileSync(join("node_modules", "electron", "path.txt"), "utf8").trim()),
  script: resolve("mcp", "screenlens-mcp.mjs"),
};
const clients = process.argv.slice(2);
for (const c of clients) {
  try {
    await m.installMcp(c, launch);
  } catch (e) {
    console.error(`${c}: ${e.message}`);
    process.exitCode = 1;
  }
}
for (const s of m.mcpStatus(launch)) {
  const workbuddy = s.client === "workbuddy";
  let status = s.registered ? "✓ 已接入" : "未接入";
  if (workbuddy) status = s.registered ? "✓ 已配置" : "未配置";
  if (s.needsUpdate) status = "需更新";
  if (s.configError) status = "配置异常";
  console.log(`${s.name.padEnd(24)} ${s.detected ? "已检测到" : "未检测到"}  ${status}  ${s.configPath}`);
  if (s.configError && !clients.includes(s.client)) console.error(s.configError);
  if (workbuddy && s.registered) console.log("  请在 WorkBuddy 的「连接器管理 → 自定义连接器」中确认已信任 screenlens。");
  if (s.needsUpdate) console.log("  运行 node scripts/install-mcp.mjs workbuddy 更新启动配置。");
}
