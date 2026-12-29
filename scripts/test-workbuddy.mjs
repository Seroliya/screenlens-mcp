// node scripts/test-workbuddy.mjs （不需要 Electron 或 WorkBuddy）
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, beforeEach, test } from "node:test";
import { build } from "esbuild";

// 安装模块加载时就读取主目录。先隔离所有客户端的配置，再加载模块。
const home = fs.mkdtempSync(join(tmpdir(), "screenlens-workbuddy-"));
after(() => fs.rmSync(home, { recursive: true, force: true }));
process.env.HOME = process.env.USERPROFILE = home;
assert.equal(homedir(), home);
const outfile = join(home, "installer.cjs");
await build({ entryPoints: ["src/main/mcp-install.ts"], bundle: true, platform: "node", format: "cjs", outfile });
const { mcpStatus, installMcp } = createRequire(import.meta.url)(outfile);

const dir = join(home, ".workbuddy");
const file = join(dir, "mcp.json");
const launch = { command: process.execPath, script: resolve("mcp/screenlens-mcp.mjs") };
const entry = { command: launch.command, args: [launch.script], env: { ELECTRON_RUN_AS_NODE: "1" } };
const status = () => mcpStatus(launch).find((s) => s.client === "workbuddy");
const install = () => installMcp("workbuddy", launch);
const read = () => fs.readFileSync(file, "utf8");
function seed(text) {
  fs.mkdirSync(dir);
  fs.writeFileSync(file, text);
}
beforeEach(() => fs.rmSync(dir, { recursive: true, force: true }));

test("首次配置时创建目录，再次安装不改文件也不备份", async () => {
  assert.equal(status().configPath, file);
  assert.equal(status().registered, false);
  assert.equal((await install()).registered, true);
  assert.deepEqual(JSON.parse(read()), { mcpServers: { screenlens: entry } });
  fs.utimesSync(file, 1000, 1000);
  await install();
  assert.equal(fs.statSync(file).mtimeMs, 1000000);
  assert.deepEqual(fs.readdirSync(dir), ["mcp.json"]);
});

test("在已有配置中新增 ScreenLens，保留原来的服务和根字段", async () => {
  const other = { command: "other", args: ["--verbose"] };
  seed(JSON.stringify({ version: 1, mcpServers: { other } }));
  await install();
  assert.deepEqual(JSON.parse(read()), { version: 1, mcpServers: { other, screenlens: entry } });
});

const invalid = ["", "  ", "{", "null", "[]", "1", '"abc"', "true"];
for (const mcpServers of [null, [], 1, "abc", false]) invalid.push(JSON.stringify({ mcpServers }));
for (const value of invalid) {
  test(`拒绝无效配置 ${JSON.stringify(value)}，不写回或备份`, async () => {
    seed(value);
    assert.equal(status().registered, false);
    assert.ok(status().configError);
    await assert.rejects(install());
    assert.equal(read(), value);
    assert.deepEqual(fs.readdirSync(dir), ["mcp.json"]);
  });
}

for (const [field, change] of Object.entries({
  command: { command: "old-electron" },
  args: { args: ["old-script.mjs"] },
  env: { env: { ELECTRON_RUN_AS_NODE: "0" } },
})) {
  test(`修复 ${field}，保留其他配置并备份原文`, async () => {
    const screenlens = { ...entry, ...change, timeout: 120 };
    screenlens.env = { ...screenlens.env, CUSTOM: "keep" };
    const cfg = { version: 1, mcpServers: { other: { command: "other" }, screenlens } };
    const original = JSON.stringify(cfg) + "\r\n";
    seed(original);
    assert.equal(status().registered, false);
    assert.equal(status().needsUpdate, true);
    assert.equal((await install()).registered, true);
    cfg.mcpServers.screenlens = { ...entry, timeout: 120, env: { ...entry.env, CUSTOM: "keep" } };
    assert.deepEqual(JSON.parse(read()), cfg);
    const backups = fs.readdirSync(dir).filter((name) => name.startsWith("mcp.json.bak-screenlens-"));
    assert.equal(backups.length, 1);
    assert.equal(fs.readFileSync(join(dir, backups[0]), "utf8"), original);
  });
}

for (const field of ["command", "script"]) {
  test(`路径匹配但 ${field} 已丢失时提示错误，不写配置`, async () => {
    const missing = { ...launch, [field]: join(home, "missing") };
    const screenlens = { ...entry, command: missing.command, args: [missing.script] };
    const original = JSON.stringify({ mcpServers: { screenlens } });
    seed(original);
    const s = mcpStatus(missing).find((row) => row.client === "workbuddy");
    assert.equal(s.registered, false);
    assert.match(s.configError, /找不到/);
    await assert.rejects(installMcp("workbuddy", missing), /找不到/);
    assert.equal(read(), original);
    assert.deepEqual(fs.readdirSync(dir), ["mcp.json"]);
  });
}

for (const method of ["readFileSync", "renameSync"]) {
  test(`${method} 失败时原文不变且不遗留临时文件`, async (t) => {
    seed("{}");
    const real = fs[method];
    t.mock.method(fs, method, (...args) => {
      if (args[0] === file || args[1] === file) throw Object.assign(new Error("模拟访问受限"), { code: "EACCES" });
      return real(...args);
    });
    await assert.rejects(install());
    t.mock.restoreAll();
    assert.equal(read(), "{}");
    assert.deepEqual(fs.readdirSync(dir).filter((name) => !name.startsWith("mcp.json.bak-screenlens-")), ["mcp.json"]);
  });
}
