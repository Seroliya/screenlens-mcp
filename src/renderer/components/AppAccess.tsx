import { useState } from "react";
import "./app-access.css";
import type { Settings } from "../../shared/types";
import { appNames, denied, processKey } from "../../shared/app-access";

const examples=[
  ["VS Code","Code"],["Chrome","chrome"],["Edge","msedge"],["Firefox","firefox"],
  ["Word","WINWORD"],["Excel","EXCEL"],["PowerPoint","POWERPNT"],["记事本","notepad"]
];

export function AppAccess({value,change}:{
  value:Settings;change:<K extends keyof Settings>(key:K,value:Settings[K])=>void;
}){
  const [error,setError]=useState("");
  const names=appNames(value.pickApps||"");
  const contains=(name:string)=>names.some(n=>processKey(n)===processKey(name));
  const blocked=names.filter(n=>denied(n,{...value,pickAllowOnly:false}));
  const add=(items:string[])=>{
    if(!items.length)return;
    change("pickApps",appNames([...names,...items].join(",")).join(", "));
    change("pickAllowOnly",true);
  };
  const browse=async()=>{
    try{setError("");add(await window.api.settings.pickApp());}
    catch(e){setError((e as Error).message);}
  };
  return <div className="app-access">
    <div className="app-rule">
      <label className="check">
        <input type="checkbox" checked={!!value.pickAllowOnly} onChange={e=>change("pickAllowOnly",e.currentTarget.checked)}/>
        <strong>仅允许名单内的前台应用使用 F8 截图</strong>
      </label>
      <div>{value.pickAllowOnly
        ?"单框和多框只发送按 F8 时所选应用的完整窗口。选区需在该窗口内。"
        :"白名单已关闭。单框只看 VS Code，多框会发送鼠标所在显示器的整个画面。"}</div>
    </div>
    <div className="app-quick">
      <strong>快速添加</strong>
      <button onClick={browse}>选择程序文件…</button>
    </div>
    <div className="presets">
      {examples.map(([label,proc])=><button key={proc} className={"chip"+(contains(proc)?" on":"")}
        title={proc+".exe"} aria-pressed={contains(proc)}
        onClick={()=>contains(proc)?change("pickApps",names.filter(n=>processKey(n)!==processKey(proc)).join(", ")):add([proc])}>
        {contains(proc)?"✓ ":"＋ "}{label}</button>)}
    </div>
    <label className="field">
      <span>允许的进程名 · {names.length} 个</span>
      <textarea rows={3} spellCheck={false} placeholder="Code, chrome, msedge, WINWORD" value={value.pickApps||""}
        onChange={e=>change("pickApps",e.currentTarget.value)}/>
      <small>可直接编辑，用逗号或换行分隔。忽略大小写和 .exe 后缀。选择文件只读取文件名，不启动应用。</small>
    </label>
    {error && <div className="access-alert" role="alert">{error}</div>}
    {value.pickAllowOnly && !names.length && <div className="access-alert">白名单为空，所有应用的 F8 截图都会被阻止。</div>}
    {blocked.length>0 && <div className="access-alert">隐私黑名单优先，以下应用仍被阻止：{blocked.join("、")}</div>}
    <div className="app-scope">仅影响 F8 框选。自动观察和普通截图使用各自的设置。应用自身的截屏保护仍有效。</div>
  </div>;
}
