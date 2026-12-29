# ScreenLens MCP

让 AI Agent **看见你的屏幕，在屏幕上直接指给你看**。你可以让它找出代码里的错误，也可以按 **F8** 框住看不懂的地方，让它在旁边写下解释。

[快速开始](#快速开始) · [F8 框选指南](docs/f8-guide.md) · [工具说明](#工具说明) · [隐私](#隐私)

> 支持 Windows 10/11。服务由客户端按需启动，无需手动打开主窗口。

- **F8 框选** — 单框快速讲解，多框分别提问。拖动问答卡片时，选框留在原处。
- **屏幕与摄像头** — 截取带坐标网格的屏幕画面，或经授权后获取摄像头画面。
- **屏幕标注** — 在桌面上画框、圈、箭头或文字气泡，普通标注默认 5 秒后消失。
- **自动观察** — 在本地检测画面变化，变化达到阈值后再返回截图。

## 实际效果

### 代码纠错与题目讲解

| 找 bug | 讲解题目 |
|---|---|
| ![代码纠错](docs/images/code.jpg) | ![数学讲解](docs/images/math.jpg) |
| 圈出 `i<=input` 多算了自身，红框 + 标签直接压在出错的那一行上 | 蓝色引线指向可疑式子，红标签给出结论「可去间断点」 |

### 摄像头电路指导

![摄像头电路指导](docs/images/circuit.jpg)

左侧是摄像头画面（正对着桌上的面包板），右侧是 Agent 的解释。①②③ 三个标号把「先接这里」「先确认极性」「把镜头放大」直接指在实物上。

### F8 框选讲解

在 VS Code 里按 **F8** 框住一段代码，就能在旁边查看讲解。单框模式每次显示一条讲解，多框模式可以保留多个带编号的选框和回复。

<!-- F8 配图：保留代码、青色选框和紧邻选框的讲解气泡。
![在 VS Code 中框选循环并查看退出条件的解释](docs/images/f8-selection.png)
-->

下图中，AI 在第 3 框旁解释了 `AgentWatchParams` 的可选字段，以及 `scope`、`sensitivity` 和 `timeout_sec` 分别控制什么。

![VS Code 中第 3 框选中了 AgentWatchParams 接口，下方同编号的讲解卡片解释了观察参数](docs/images/f8-board.png)

[查看如何框选、提问和追问](docs/f8-guide.md#多框笔记)

---

## 快速开始

安装 Node.js 18+，将 `<this-repo>` 替换为仓库的克隆地址。

```bash
git clone <this-repo> screenlens-mcp
cd screenlens-mcp
npm install
npm run build
```

然后接入你用的客户端（可多选）：

```bash
node scripts/install-mcp.mjs dsh        # DeepSeek Harness
node scripts/install-mcp.mjs codex      # Codex
node scripts/install-mcp.mjs claude     # Claude Code
node scripts/install-mcp.mjs workbuddy  # WorkBuddy
```

脚本会为所选客户端注册 ScreenLens。写入 DeepSeek Harness 或 Codex 配置前，会将已有文件备份为 `*.bak-screenlens-<时间戳>`。

重启客户端后，直接对 Agent 说「看一下我的屏幕，告诉我哪里报错了」即可。

**WorkBuddy 还需要手动信任。** 看到「已配置」后，打开 **连接器管理 → 自定义连接器**，给 `screenlens` 点「信任」。脚本只检查本地配置，无法确认客户端是否已信任或连接。

- 直接运行 `node scripts/install-mcp.mjs` 可以查看状态。项目移动后若显示「需更新」，重新运行 `node scripts/install-mcp.mjs workbuddy`，或在设置页点「更新配置」。
- 安装器只更新 `~/.workbuddy/mcp.json` 中 `mcpServers.screenlens` 的启动命令、参数和 `ELECTRON_RUN_AS_NODE`。其他服务和自定义环境变量会保留。配置一致时跳过写入和备份。
- 修改已有文件前会在同一目录备份为 `mcp.json.bak-screenlens-<时间戳>`。如果文件为空、JSON 无效，或根节点和已有的 `mcpServers` 不是对象，安装器会保留原文件并报错。

### 手动配置

使用安装脚本后可跳过本节。手动配置时，请把示例路径换成本机脚本的绝对路径。

**Codex** 的 `~/.codex/config.toml` 可使用以下配置。工具超时时间要留出等待用户按 F8 的时间。

```toml
[mcp_servers.screenlens]
command = "node"
args = ["C:/projects/screenlens-mcp/mcp/screenlens-mcp.mjs"]
startup_timeout_sec = 40
tool_timeout_sec = 180
```

**Claude Code** 等使用 `mcpServers` 的客户端可参考以下 JSON 配置。

```json
{
  "mcpServers": {
    "screenlens": {
      "command": "node",
      "args": ["C:/projects/screenlens-mcp/mcp/screenlens-mcp.mjs"]
    }
  }
}
```

首次调用工具时，客户端会在后台启动 ScreenLens。右键单击系统托盘图标即可调整设置。也可以手动启动服务。

```bash
node scripts/start.mjs --service
```

---

## F8 交互式框选

> **按 F8 前先收起敏感内容。** 选框标出要讲解的位置。默认情况下，单框会发送整个 VS Code 窗口，多框会发送鼠标所在显示器的完整画面。启用 [F8 应用白名单](docs/f8-guide.md#应用白名单) 后，两种模式都只发送获准的前台窗口全图。

以 Codex 为例，从下表选一句发到对话中。等 Codex 提示可以框选后，切到目标窗口。

| 模式 | 对 Codex 说 | 如何提交 |
| --- | --- | --- |
| 单框讲解 | 开始框选讲解，只讲青色框内的代码。 | 按 **F8**，用鼠标左键拖框，松手即提交。 |
| 多框笔记 | 开始全屏框选讲解。 | 按 **F8** 拖框，输入问题后按 **Enter** 提交。按 **Ctrl + Enter** 只暂存文字。 |

多框模式下，再按 **F8** 可拖动卡片标题栏或单击已有框追问。按 **Esc** 退出当前操作。要结束整个会话，对 Codex 说「停止框选」，或在系统托盘选择「停止 F8 框选」。

[查看 F8 使用指南](docs/f8-guide.md)，了解如何定格悬浮提示、管理多条笔记和排查快捷键问题。

---

## 工具说明

坐标一律是**归一化 0~1000**：图片左上角 `(0,0)`，右下角 `(1000,1000)`，与分辨率无关。
普通截屏默认叠加半透明橙色网格（每 100 一条），用来精确读坐标，网格不属于画面内容。

| 工具 | 作用 | 关键参数 |
|---|---|---|
| `screen_capture` | 截屏 | `display`（cursor/primary/序号）、`grid`、`max_side` |
| `camera_capture` | 摄像头取一帧 | `reason`（**显示在确认框里**）、`device_id` |
| `annotate` | 在屏幕上标注 | `annotations[]`、`seconds`（默认 5，0 = 直到按 Esc） |
| `clear_annotations` | 清除标注 | — |
| `selection_next` | 等待 F8 单框提交，返回带青色选框的窗口图像 | `timeout_sec`、`max_side` |
| `board_next` | 等待多框笔记中某一框提交，返回画面和该框的问题 | `timeout_sec`、`max_side` |
| `watch_next` | 阻塞观察画面变化 | `window`、`sensitivity`、`timeout_sec` |
| `watch_stop` | 停止观察或结束 F8 框选 | — |
| `list_displays` | 列出显示器 | — |
| `list_cameras` | 列出摄像头（不打开设备） | — |
| `list_windows` | 列出窗口 | — |

### 标注类型

```jsonc
[
  {"type": "box",    "bbox": [x1, y1, x2, y2], "label": "说明"},
  {"type": "circle", "bbox": [x1, y1, x2, y2], "label": "说明"},
  {"type": "arrow",  "from": [x, y], "to": [x, y], "label": "说明"},
  {"type": "text",   "at": [x, y], "text": "可以多行\n也可以带尾巴", "to": [x, y]}
]
```

`text` 是独立文字气泡：`at` 是气泡中心，自动折行、超出屏幕自动内收，`to` 可选，
画一条引线指向目标。适合直接在画面上写解释和改法。

---

## 隐私

- **摄像头必须确认**：每次 `camera_capture` 都会弹出系统对话框，可选「拒绝 / 仅这一次 / 10 分钟内允许」，
  60 秒不选视为拒绝。拒绝后 30 秒内的重复请求直接被拒，防止 Agent 反复弹窗。
  授权只存在内存里，服务重启即失效，托盘菜单可随时撤销。
- **标注不会挡住观察**：`watch_next` 会忽略屏幕上标注所覆盖的区域，所以标注挂着也能继续观察，
  且标注的出现/消失本身不会触发提醒。
- **F8 框选** — 按键时画面暂存在内存中，单框松手或多框提交后才发送。F8 截图不会写入 ScreenLens 的 `shots` 目录。多框「仅保存」只在本次会话中暂存文字。
- **应用范围** — 隐私黑名单中的程序位于前台时，自动观察暂停，F8 截图也会被阻止。F8 应用白名单只约束框选，普通截图和自动观察各自使用独立设置。
- **画面去向** — ScreenLens 将画面交给调用工具的客户端。客户端可能将画面发送给模型服务，问题和回复也可能保留在对话中。

---

## 工作原理

```
┌────────────┐   stdio (MCP)    ┌──────────────────┐   127.0.0.1 + token   ┌───────────────────┐
│  AI Agent  │ ◄──────────────► │ screenlens-mcp   │ ◄───────────────────► │ ScreenLens 服务   │
│ (DSH/Codex)│                  │  .mjs（零依赖）  │                       │ (Electron 无窗口) │
└────────────┘                  └──────────────────┘                       └───────────────────┘
```

- `mcp/screenlens-mcp.mjs` 是零依赖的 stdio MCP 服务，只做协议转换。
- ScreenLens 服务以 Electron 进程运行。`--service` 模式下默认隐藏主窗口，可通过托盘图标打开设置、停止框选、撤销摄像头授权或退出。
- 两者通过 `%APPDATA%\ScreenLens\bridge.json` 里的端口和一次性 token 通信，只监听 `127.0.0.1`。
- 服务没起来时，MCP 会自动拉起它，用户无需手动启动。

### 为什么需要 Electron

截屏、屏幕覆盖层、摄像头取帧都要 Chromium 的能力（`desktopCapturer`、透明置顶窗口、`getUserMedia`）。
Electron 二进制随 `npm install` 自动下载，**不需要你额外安装或打开任何应用**。

---

## 目录结构

```
mcp/screenlens-mcp.mjs     stdio MCP 服务（协议层，零依赖）
src/main/                  主进程：服务模式、截屏、覆盖层、摄像头确认、观察循环、本地 bridge
src/shared/                标注解析、几何布局、SVG 绘制、画面 diff（纯逻辑，可单测）
src/renderer/              渲染进程：加网格/缩放、摄像头取帧（服务模式下窗口不显示）
src/overlay/               屏幕覆盖层页面
scripts/                   build / setup / start / e2e / 可视化测试
```

`src/renderer` 里的聊天界面是可选的调试与设置入口，MCP 用法完全不需要它。

## 开发

```bash
npm run build      # 构建
npm run typecheck  # 类型检查
npm run test:workbuddy  # 在临时用户目录测试 WorkBuddy 配置读写
npm start          # 带 GUI 启动（调试用）
npm run visual     # 无头可视化测试，输出 .e2e/*.png
npm run e2e        # MCP 端到端测试
node scripts/run-ts.mjs scripts/test-diff.ts   # 观察算法单测
```

F8 相关测试请先运行 `npm run build`。窗口测试使用隐藏窗口和模拟数据。

```bash
node scripts/run-ts.mjs scripts/test-pick.ts  # 选区与笔记布局
node scripts/test-pick-window.cjs             # 单框交互
node scripts/test-board-window.cjs            # 多框笔记与卡片拖动
node scripts/test-app-access.cjs              # 白名单设置
```

[查看 F8 客户端调用流程](docs/f8-guide.md#客户端调用流程)

## License

MIT
