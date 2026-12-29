import { useEffect, useState } from "react";
import type { McpClientStatus } from "../../main/mcp-install";

export async function loadMcpStatus(): Promise<McpClientStatus[]> {
  return window.api.mcp.status();
}

/** 各 Agent 客户端的接入状态 + 一键接入按钮。设置页和首页提示卡共用。 */
export function McpConnect({ compact, onChange }: { compact?: boolean; onChange?(list: McpClientStatus[]): void }) {
  const [list, setList] = useState<McpClientStatus[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");

  const refresh = async () => {
    const l = await loadMcpStatus();
    setList(l);
    onChange?.(l);
  };
  useEffect(() => {
    refresh();
  }, []);

  const install = async (c: McpClientStatus["client"]) => {
    setBusy(c);
    setErr("");
    try {
      await window.api.mcp.install(c);
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(null);
    refresh();
  };

  const shown = compact ? list.filter((s) => s.detected) : list;
  return (
    <div className="mcp-connect">
      {shown.map((s) => (
        <div key={s.client} className="mcp-row">
          <div className="mcp-name">
            <b>{s.name}</b>
            {s.configError ? (
              <small className="muted" title={s.configError}>{s.configError}</small>
            ) : !compact && <small className="muted">{s.detected ? s.configPath : "未检测到该客户端"}</small>}
          </div>
          {s.configError ? (
            <span title={s.configError}>配置异常</span>
          ) : s.registered ? (
            <span className="mcp-ok">{s.client === "workbuddy" ? "✓ 已配置" : "✓ 已接入"}</span>
          ) : (
            <button className="primary tiny" disabled={!s.detected || !!busy} onClick={() => install(s.client)}>
              {busy === s.client ? "接入中…" : s.needsUpdate ? "更新配置" : "一键接入"}
            </button>
          )}
        </div>
      ))}
      {err && <div className="error-box">{err}</div>}
      {shown.some((s) => s.client === "workbuddy" && s.detected && !s.configError) && (
        <small className="muted">配置后，请在 WorkBuddy 的「连接器管理 → 自定义连接器」中信任 screenlens。</small>
      )}
      {!compact && <small className="muted">写入前会自动备份原配置（*.bak-screenlens-时间戳）。</small>}
    </div>
  );
}
