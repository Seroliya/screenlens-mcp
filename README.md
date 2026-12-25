# ScreenLens MCP

按 F8 前先收起敏感信息，等悬浮提示出现后按键，保持鼠标不动直到画面定格。单框和多框会在框选层显示前将画面暂存在内存中，确认提交时才发送。仅捕获应用窗口时，系统或其他独立窗口绘制的提示可能无法截到。

## F8 应用白名单（Windows）

右键单击系统托盘的 ScreenLens 图标，打开「F8 应用白名单…」。勾选「仅允许名单内的前台应用使用 F8 截图」，点击常用应用、选择程序文件或输入进程名（如 `Code, chrome, msedge`），保存后生效。按进程名匹配，忽略大小写和 .exe 后缀。隐私黑名单优先。

启用后，单框和多框只发送按 F8 时前台应用的完整窗口，选区必须在窗口内。空名单会阻止所有 F8 截图。关闭时保留原行为，单框限 VS Code，多框发送整屏。自动观察和普通截图使用各自的设置。

## 全屏多框笔记（Windows）

向 Codex 说「开始全屏框选讲解」。等待期间 F8 是全局快捷键。按 F8 后在鼠标所在的显示器上操作。

| 操作 | 结果 |
| --- | --- |
| 左键拖框 | 松手保留编号框，打开输入框。直接在输入框外拖下一个框，上一条自动暂存。 |
| Enter 或「提交」 | 发送整屏图像（开启白名单后为前台窗口）和本框问题给 Codex。留空即讲解该框，Shift + Enter 换行。 |
| Ctrl + Enter 或「仅保存」 | 只暂存文字，不发送画面。 |
| F8 后拖动卡片标题栏 | 移动输入框或整张问答卡片，原选框保持不动。松手记住本次会话的位置，回复到达后沿用。可连续移动多张，按 Esc 恢复鼠标穿透。 |
| F8 后左键单击已有框或笔记 | 修改文字并再次提交。已有回复会作为上下文，新回复只更新本框。 |
| F8 后右键点击框或笔记 | 删除该框及对应笔记，丢弃尚未返回的回复。 |
| Esc | 取消本次编辑或退出操作，保留已保存的框。 |
| 「停止框选」或托盘的「停止 F8 框选」 | 结束会话、清空框与临时笔记，释放 F8。 |

框固定在显示器坐标上，切换窗口或滚动时不跟随原内容。提交时请先确认选框仍对准目标，收起屏幕其他位置的敏感内容。仅保存、取消或删除不会发送截图，截图不保存到 ScreenLens 的 shots 目录。问题与回复可能保留在 Codex 对话中。改动显示器布局或停止轮询数分钟后会结束会话。

客户端循环调用 `board_next`。旧版客户端在每次等待时使用 `watch_next({scope:"window",window:"@screen-pick",grid:false,max_side:2200})`。超时继续等，有提交时按该次 `shot_id` 调用 `annotate`，只传一个包含 `text` 的文字气泡。用户要求停止时调用 `watch_stop`。框已删除或更新导致旧回复被拒绝时，继续等待下一个框。不要回退为自动观察。运行 `node scripts/test-board-window.cjs` 可用隐藏窗口和模拟画面验证交互。

## 本机定制版 · VS Code 单条框选笔记（Windows）

向 Codex 说「开始框选讲解，只讲青色框内的代码」。保持这个会话运行，切回 VS Code，等约一秒，按 F8 后用鼠标左键拖框。可以按住 F8 拖动，也可以按一下再拖。松开鼠标提交。再次按 F8 会替换上次的选区。按 Esc 取消或清除，停止模式请说「停止框选」或在 ScreenLens 托盘选择「停止 F8 框选」。

等待期间只检查前台进程和窗口位置。框选确认后，完整的 VS Code 窗口图像（含侧栏和终端）会带青色边框交给 Codex 作为上下文。请先收起敏感内容。此模式不把截图写入 ScreenLens 的 shots 目录。切换应用、移动窗口或调整窗口大小会取消当前标注。笔记固定在屏幕位置，滚动后请重新选取。

客户端调用流程

1. 循环调用 `selection_next`。已经打开的旧客户端可用 `watch_next({scope:"window",window:"@vscode-pick",grid:false,max_side:2200})`，每次等待都保留该窗口标识。等待超时继续等待，用户停止或发生错误时退出，不能回退到整屏捕获。
2. 新选区返回后调用 `annotate({shot_id,annotations:[{type:"text",text:"简短中文解释"}],seconds:0})`。界面自动选择气泡位置，丢弃过期选区的回复。
3. 调用 `watch_stop` 释放 F8。仅在框选模式且 VS Code 位于前台时占用 F8，退出后恢复 VS Code 原快捷键。Codex 停止轮询后一段时间会自动释放。

测试命令为 `node scripts/build.mjs`、`node scripts/run-ts.mjs scripts/test-pick.ts` 和 `node scripts/test-pick-window.cjs`。最后一项使用隐藏窗口和模拟图像，不会截取真实桌面。

以下为上游项目说明。

让 AI Agent **看见你的屏幕、在屏幕上直接指给你看**的 MCP 服务。

配好就能用，不需要打开任何窗口——它在后台以无 GUI 服务运行，Agent 调用时才拉起。

- 🖥 **screen_capture** — 截取屏幕，返回带坐标网格的图片
- 📷 **camera_capture** — 拍一张摄像头画面（**每次都会弹窗请你确认**）
- ✏️ **annotate** — 在真实屏幕上画框 / 圈 / 箭头 / 文字气泡，默认 5 秒后自动消失
- 👁 **watch_next** — 阻塞观察，画面出现变化才返回截图，本地检测不花 token
- 🗂 **list_displays / list_cameras / list_windows** — 枚举屏幕、摄像头、窗口

> Windows 10/11。macOS / Linux 未实现。

## 实际效果

以下都截自真实使用录像，标注画在用户自己的屏幕上。

| 找 bug | 讲解题目 |
|---|---|
| ![代码纠错](docs/images/code.jpg) | ![数学讲解](docs/images/math.jpg) |
| 圈出 `i<=input` 多算了自身，红框 + 标签直接压在出错的那一行上 | 蓝色引线指向可疑式子，红标签给出结论「可去间断点」 |

![摄像头电路指导](docs/images/circuit.jpg)

左侧是摄像头画面（正对着桌上的面包板），右侧是 Agent 的解释。①②③ 三个标号把「先接这里」「先确认极性」「把镜头放大」直接指在实物上。

---

## 快速开始

需要 Node.js 18+。

```bash
git clone <this-repo> screenlens-mcp
cd screenlens-mcp
npm install
npm run build
```

然后接入你用的客户端（可多选）：

```bash
node scripts/install-mcp.mjs dsh     # DeepSeek Harness
node scripts/install-mcp.mjs codex   # Codex
node scripts/install-mcp.mjs claude  # Claude Code
```

脚本会写入对应客户端的 MCP 配置，并把原有配置备份成 `*.bak-screenlens-<时间戳>`。

重启客户端后，直接对 Agent 说「看一下我的屏幕，告诉我哪里报错了」即可。

### 手动配置

想自己写配置的话（以 Claude Code / Codex 的 stdio 格式为例）：

```json
{
  "mcpServers": {
    "screenlens": {
      "command": "node",
      "args": ["/绝对路径/screenlens-mcp/mcp/screenlens-mcp.mjs"]
    }
  }
}
```

首次调用工具时，它会自动在后台启动 ScreenLens 服务（无窗口、无托盘弹窗），
之后所有调用都走这个常驻服务。你也可以手动启动：

```bash
node scripts/start.mjs --service
```

---

## 工具说明

坐标一律是**归一化 0~1000**：图片左上角 `(0,0)`，右下角 `(1000,1000)`，与分辨率无关。
返回的图片默认叠加半透明橙色网格（每 100 一条），用来精确读坐标，网格不属于画面内容。

| 工具 | 作用 | 关键参数 |
|---|---|---|
| `screen_capture` | 截屏 | `display`（cursor/primary/序号）、`grid`、`max_side` |
| `camera_capture` | 摄像头取一帧 | `reason`（**显示在确认框里**）、`device_id` |
| `annotate` | 在屏幕上标注 | `annotations[]`、`seconds`（默认 5，0 = 直到按 Esc） |
| `clear_annotations` | 清除标注 | — |
| `watch_next` | 阻塞观察画面变化 | `window`、`sensitivity`、`timeout_sec` |
| `watch_stop` | 停止观察 | — |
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

这几条是**代码层强制**的，改参数绕不过去：

- **摄像头必须确认**：每次 `camera_capture` 都会弹出系统对话框，可选「拒绝 / 仅这一次 / 10 分钟内允许」，
  60 秒不选视为拒绝。拒绝后 30 秒内的重复请求直接被拒，防止 Agent 反复弹窗。
  授权只存在内存里，服务重启即失效，托盘菜单可随时撤销。
- **标注不会挡住观察**：`watch_next` 会忽略屏幕上标注所覆盖的区域，所以标注挂着也能继续观察，
  且标注的出现/消失本身不会触发提醒。
- **数据不出本机**：截图、摄像头画面只回传给调用你的那个 Agent，ScreenLens 自己不做任何上传。
- **隐私黑名单**：可在设置里配置程序名单，这些程序在前台时自动观察一律暂停。

---

## 工作原理

```
┌────────────┐   stdio (MCP)    ┌──────────────────┐   127.0.0.1 + token   ┌───────────────────┐
│  AI Agent  │ ◄──────────────► │ screenlens-mcp   │ ◄───────────────────► │ ScreenLens 服务   │
│ (DSH/Codex)│                  │  .mjs（零依赖）  │                       │ (Electron 无窗口) │
└────────────┘                  └──────────────────┘                       └───────────────────┘
```

- `mcp/screenlens-mcp.mjs` 是零依赖的 stdio MCP 服务，只做协议转换。
- 干活的 ScreenLens 服务是个 Electron 进程，但**以 `--service` 模式运行：窗口永不显示**，
  只保留托盘图标（打开设置 / 撤销摄像头授权 / 退出）。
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
npm start          # 带 GUI 启动（调试用）
npm run visual     # 无头可视化测试，输出 .e2e/*.png
npm run e2e        # MCP 端到端测试
node scripts/run-ts.mjs scripts/test-diff.ts   # 观察算法单测
```

## License

MIT
