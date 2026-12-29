import type { BBox, Settings } from "./types";
import { parseProcList, procIn } from "./frame-diff";

type Rules = Pick<Settings, "pickAllowOnly" | "pickApps" | "watchBlocklist">;
export const processKey = (value: string) => value.trim().replace(/\.exe$/i,"").toLowerCase();

// Process names can contain spaces, e.g. "Code - Insiders".
export function appNames(value: string): string[] {
  const names = new Map<string,string>();
  for (const raw of value.split(/[,，;；\r\n]+/)) {
    const name = raw.trim().replace(/\.exe$/i, "").trim();
    if (name && !names.has(processKey(name))) names.set(processKey(name),name);
  }
  return [...names.values()];
}

export function denied(proc: string, s: Rules): string | null {
  if (!proc?.trim()) return "尚未识别前台应用，请稍后再按 F8";
  if (procIn(proc,parseProcList(s.watchBlocklist)) || appNames(s.watchBlocklist).some(n => processKey(n)===processKey(proc)))
    return proc+" 在隐私黑名单中";
  if (s.pickAllowOnly && !appNames(s.pickApps).some(n => processKey(n)===processKey(proc)))
    return proc+" 未加入 F8 应用白名单";
  return null;
}

type Rect = {x:number;y:number;width:number;height:number};
export function windowBox(box:BBox, display:Rect, target:Rect):BBox | null {
  if (target.width<=0 || target.height<=0) return null;
  const mapped = box.map((v,i) => i%2
    ? ((display.y-target.y)*1000+v*display.height)/target.height
    : ((display.x-target.x)*1000+v*display.width)/target.width);
  if (mapped.some(v => !Number.isFinite(v) || v < -0.5 || v > 1000.5)) return null;
  return mapped.map(v=>Math.max(0,Math.min(1000,v))) as BBox;
}

// Test the original selection before drawing its outline. Ignore the taskbar outside it.
export function blackBox(pixels:Uint8Array,w:number,h:number,box:BBox) {
  const [l,t,r,b]=box.map((v,i)=>Math.round(v*(i%2?h:w)/1000));
  if(r<=l || b<=t) return false;
  for(let y=t;y<b;y++)for(let x=l;x<r;x++){
    const i=(y*w+x)*4;
    if(pixels[i]>3 || pixels[i+1]>3 || pixels[i+2]>3)return false;
  }
  return true;
}
