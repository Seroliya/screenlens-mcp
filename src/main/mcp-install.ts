import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";

/**
 * 一键把 ScreenLens MCP 注册到 Agent 客户端。不依赖 electron，可在脚本中直接调用。
 * 启动命令统一用 Electron 可执行文件 + ELECTRON_RUN_AS_NODE=1 运行 MCP 脚本，
 * 这样用户机器上不需要额外的 node，也不依赖 PATH。
 */

export type McpClient = "dsh" | "codex" | "claude" | "workbuddy";

export interface McpLaunch {
  command: string;
  script: string;
}

export interface McpClientStatus {
  client: McpClient;
  name: string;
  /** 本机是否装了这个客户端 */
  detected: boolean;
  registered: boolean;
  needsUpdate?: boolean;
  configError?: string;
  configPath: string;
}

const home = os.homedir();
const DSH_FILE = path.join(home, ".dsh", "cordis.patch.yml");
const CODEX_FILE = path.join(home, ".codex", "config.toml");
const CLAUDE_FILE = path.join(home, ".claude.json");
const WORKBUDDY_FILE = path.join(home, ".workbuddy", "mcp.json");
const DSH_ID = "mcp-screenlens";

const read = (f: string) => {
  try {
    return fs.readFileSync(f, "utf8");
  } catch {
    return "";
  }
};

function backupAndWrite(file: string, content: string) {
  if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.bak-screenlens-${Date.now()}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, "utf8");
}

export function mcpStatus(launch: McpLaunch): McpClientStatus[] {
  return [
    {
      client: "dsh",
      name: "DeepSeek Harness (DSH)",
      detected: fs.existsSync(path.join(home, ".dsh")),
      registered: new RegExp(`id:\\s*${DSH_ID}\\b`).test(read(DSH_FILE)),
      configPath: DSH_FILE,
    },
    {
      client: "codex",
      name: "Codex CLI",
      detected: fs.existsSync(path.join(home, ".codex")),
      registered: /^\[mcp_servers\.screenlens\]/m.test(read(CODEX_FILE)),
      configPath: CODEX_FILE,
    },
    {
      client: "claude",
      name: "Claude Code",
      detected: fs.existsSync(CLAUDE_FILE) || fs.existsSync(path.join(home, ".claude")),
      registered: /"screenlens"\s*:/.test(read(CLAUDE_FILE)),
      configPath: CLAUDE_FILE,
    },
    {
      client: "workbuddy",
      name: "WorkBuddy",
      detected: fs.existsSync(path.join(home, ".workbuddy")),
      ...workbuddyStatus(launch),
      configPath: WORKBUDDY_FILE,
    },
  ];
}

// YAML 单引号字符串：只需把 ' 写成 ''
const yq = (s: string) => `'${s.replace(/'/g, "''")}'`;
// TOML 字面量字符串（不转义反斜杠）；含单引号时退回基本字符串
const tq = (s: string) => (s.includes("'") ? JSON.stringify(s) : `'${s}'`);

function installDsh(l: McpLaunch) {
  const block = [
    "# ScreenLens：屏幕/摄像头视觉 + 屏幕标注（由 ScreenLens 一键接入写入）",
    "- insert:",
    `  - id: ${DSH_ID}`,
    "    name: '@deepseek-ai/dsh-mcp-client'",
    "    config:",
    "      serverName: screenlens",
    "      transport: stdio",
    `      command: ${yq(l.command)}`,
    "      args:",
    `      - ${yq(l.script)}`,
    `      cwd: ${yq(path.dirname(path.dirname(l.script)))}`,
    "      env:",
    "        ELECTRON_RUN_AS_NODE: '1'",
    "      toolCallTimeoutMs: 180000",
    "",
  ].join("\n");
  const cur = read(DSH_FILE);
  backupAndWrite(DSH_FILE, (cur && !cur.endsWith("\n") ? cur + "\n" : cur) + block);
}

function installCodex(l: McpLaunch) {
  const block = [
    "",
    "# ScreenLens：屏幕/摄像头视觉 + 屏幕标注（由 ScreenLens 一键接入写入）",
    "[mcp_servers.screenlens]",
    `command = ${tq(l.command)}`,
    `args = [${tq(l.script)}]`,
    "startup_timeout_sec = 40",
    "tool_timeout_sec = 180",
    "",
    "[mcp_servers.screenlens.env]",
    'ELECTRON_RUN_AS_NODE = "1"',
    "",
  ].join("\n");
  backupAndWrite(CODEX_FILE, read(CODEX_FILE).replace(/\s*$/, "\n") + block);
}

function installClaude(l: McpLaunch): Promise<void> {
  const json = JSON.stringify({ type: "stdio", command: l.command, args: [l.script], env: { ELECTRON_RUN_AS_NODE: "1" } });
  return new Promise((resolve, reject) => {
    // claude 在 Windows 上通常是 .cmd，需要经过 shell
    execFile("claude", ["mcp", "add-json", "-s", "user", "screenlens", json], { shell: process.platform === "win32", timeout: 30000 }, (err, _o, stderr) =>
      err ? reject(new Error(`claude mcp add-json 失败：${stderr || err.message}`)) : resolve(),
    );
  });
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// 只有不存在的文件可以从空配置开始。读取失败时不能覆盖原文件。
function readWorkbuddyText() {
  const stat = fs.lstatSync(WORKBUDDY_FILE, { throwIfNoEntry: false });
  if (!stat) return undefined;
  if (!stat.isFile()) throw new Error(`${WORKBUDDY_FILE} 不是普通文件，无法自动更新`);
  return fs.readFileSync(WORKBUDDY_FILE, "utf8");
}

function readWorkbuddy(l: McpLaunch) {
  const raw = readWorkbuddyText();
  let config: unknown;
  try {
    config = JSON.parse(raw?.replace(/^\uFEFF/, "") ?? "{}");
  } catch {
    throw new Error(`${WORKBUDDY_FILE} 不是合法 JSON，请先修复原文件`);
  }
  if (!isObject(config)) throw new Error(`${WORKBUDDY_FILE} 的根节点必须是 JSON 对象`);
  const servers = config.mcpServers === undefined ? {} : config.mcpServers;
  if (!isObject(servers)) throw new Error(`${WORKBUDDY_FILE} 中的 mcpServers 必须是 JSON 对象`);
  const entry = isObject(servers.screenlens) ? servers.screenlens : {};
  const env = isObject(entry.env) ? entry.env : {};
  const registered =
    entry.command === l.command && Array.isArray(entry.args) && entry.args.length === 1 &&
    entry.args[0] === l.script && env.ELECTRON_RUN_AS_NODE === "1";
  return { raw, config, servers, entry, env, registered };
}

function checkLaunch(client: McpClient, l: McpLaunch) {
  if (!fs.statSync(l.script, { throwIfNoEntry: false })?.isFile()) throw new Error(`找不到 MCP 脚本：${l.script}`);
  if (client === "workbuddy" && !fs.statSync(l.command, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`找不到 Electron：${l.command}`);
  }
}

function workbuddyStatus(l: McpLaunch) {
  try {
    const { servers, registered } = readWorkbuddy(l);
    if (registered) checkLaunch("workbuddy", l);
    return { registered, needsUpdate: !registered && servers.screenlens !== undefined };
  } catch (err) {
    // 单个客户端配置异常不影响其它客户端的检测。
    return { registered: false, configError: (err as Error).message };
  }
}

function installWorkbuddy(l: McpLaunch) {
  const { raw, config, servers, entry, env, registered } = readWorkbuddy(l);
  if (registered) return;
  servers.screenlens = { ...entry, command: l.command, args: [l.script], env: { ...env, ELECTRON_RUN_AS_NODE: "1" } };
  config.mcpServers = servers;

  // 同目录写好临时文件后再替换，防止写入中断留下半份 JSON。
  const file = WORKBUDDY_FILE;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temp, JSON.stringify(config, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    if (readWorkbuddyText() !== raw) throw new Error(`${file} 已被其他程序修改，请重试`);
    if (raw !== undefined) {
      fs.writeFileSync(`${file}.bak-screenlens-${Date.now()}`, raw, { flag: "wx", mode: 0o600 });
    }
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

export async function installMcp(client: McpClient, l: McpLaunch): Promise<McpClientStatus> {
  checkLaunch(client, l);
  if (client === "workbuddy") {
    installWorkbuddy(l);
  } else {
    const before = mcpStatus(l).find((s) => s.client === client);
    if (!before) throw new Error(`未知 MCP 客户端：${client}`);
    if (before.registered) return before;
    if (client === "dsh") installDsh(l);
    else if (client === "codex") installCodex(l);
    else await installClaude(l);
  }
  return mcpStatus(l).find((s) => s.client === client)!;
}
