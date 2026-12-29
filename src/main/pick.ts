import { BrowserWindow, desktopCapturer, globalShortcut, ipcMain, nativeImage, screen } from "electron";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { getFg, startFgHelper, stopFgHelper } from "./fg-helper";
import { clearAnnotations, showAnnotations } from "./overlay";
import { getSettings } from "./store";
import { noteFor, outline } from "../shared/pick";
import { denied, blackBox } from "../shared/app-access";
import type { BBox } from "../shared/types";

const KEY="F8";
function foreground() {
  const f=getFg();
  const settings=getSettings();
  if(!f || Date.now()-f.at>1400 || denied(f.proc,settings)) return null;
  if(!settings.pickAllowOnly && !/^Code( - Insiders)?$/i.test(f.proc)) return null;
  const t=f.targets[f.hwnd];
  if(!t?.alive || t.min || t.w<100 || t.h<100) return null;
  const physical={x:t.x,y:t.y,width:t.w,height:t.h};
  return {hwnd:f.hwnd,pid:f.pid,proc:f.proc,physical,bounds:screen.screenToDipRect(null,physical)};
}
type Target=NonNullable<ReturnType<typeof foreground>>;
type Pick={id:string; target:Target; frame?:Electron.NativeImage; box?:BBox};
const same=(a:Target,b:Target|null)=> b && a.hwnd===b.hwnd && a.pid===b.pid && a.proc===b.proc &&
  JSON.stringify(a.physical)===JSON.stringify(b.physical);

async function snapshot(t:Target, maxSide:number) {
  // 只取通过应用检查的窗口，找不到时禁止回退到整屏。
  const {width,height}=t.physical;
  const factor=Math.min(1,maxSide/Math.max(width,height));
  const sources=await desktopCapturer.getSources({types:["window"],thumbnailSize:{
    width:Math.round(width*factor),height:Math.round(height*factor)
  }});
  const src=sources.find(s=>s.id.split(":")[1]===t.hwnd);
  if(!src || src.thumbnail.isEmpty()) throw Error("无法获取选中的应用窗口，请重新框选");
  return src.thumbnail;
}
function capture(frame:Electron.NativeImage,box:BBox){
  const size=frame.getSize();
  const bitmap=frame.toBitmap();
  if(bitmap.length!==size.width*size.height*4) throw Error("窗口像素尺寸不匹配");
  if(blackBox(bitmap,size.width,size.height,box)) throw Error("选区画面全黑，未发送。请检查窗口是否支持截图。");
  outline(bitmap,size.width,size.height,box);
  const jpeg=nativeImage.createFromBitmap(bitmap,size).toJPEG(93);
  return {...size,dataUrl:"data:image/jpeg;base64,"+jpeg.toString("base64")};
}

type Packet={id:string;box:BBox;image:Awaited<ReturnType<typeof capture>>};
let active:Pick|null=null;
let picker:BrowserWindow|null=null;
let queued:Packet|null=null;
let waiter:((item:Packet|null|Error)=>void)|null=null;
let tick:NodeJS.Timeout|undefined, idle:NodeJS.Timeout|undefined, cancel:NodeJS.Timeout|undefined;
let bound=false, esc=false, ready=false;
let maxSide=2200;
export const selectionRunning=()=>!!picker;
function hidePicker(){
  if(esc) globalShortcut.unregister("Escape");
  esc=false;
  clearTimeout(cancel);
  if(picker && !picker.isDestroyed()){
    picker.hide();
    if(ready)picker.webContents.send("freeze",null);
  }
}
export function dismissSelection(){
  active=null;
  queued=null;
  hidePicker();
}
function reset(){
  const had=!!active;
  dismissSelection();
  if(had) clearAnnotations(false);
}
export function stopSelection(){
  if(!picker) return false;
  clearInterval(tick);
  clearTimeout(idle);
  reset();
  if(bound) globalShortcut.unregister(KEY);
  ready=bound=false;
  picker.destroy();
  picker=null;
  stopFgHelper("picker");
  waiter?.(Error("框选已停止，请结束等待"));
  return true;
}
function fail(err:unknown){
  waiter?.(err instanceof Error?err:Error(String(err)));
  stopSelection();
}
async function begin(){
  const target=foreground();
  if(!picker || !target || picker.isVisible() || (active && !active.box) || !ready) return;
  reset();
  clearAnnotations(false);
  const p:Pick={id:"pick-"+randomUUID(),target};
  active=p;
  esc=globalShortcut.register("Escape",reset);
  cancel=setTimeout(reset,30000);
  try{
    const frame=await snapshot(target,maxSide);
    if(active!==p || !picker)return;
    if(!same(target,foreground()))return reset();
    p.frame=frame;
    picker.webContents.send("freeze",frame.toJPEG(95));
  }catch(err){if(active===p)fail(err);return;}
  picker.setBounds(target.bounds);
  picker.webContents.send("pick:start",active.id);
  picker.showInactive();
  picker.moveTop();
}
function sync(){
  const target=foreground();
  if(active && !same(active.target,target)) reset();
  if(!target && bound) {globalShortcut.unregister(KEY);bound=false;}
  if(target && !bound && ready){
    bound=globalShortcut.register(KEY,begin);
    if(!bound) fail(Error("F8 已被占用，框选未启动"));
  }
}

async function show(p:Pick,label:string,seconds:number){
  if(active!==p || !p.box || !same(p.target,foreground())) throw Error("选区已过期");
  const r=p.target.bounds, [x,y,x2,y2]=p.box;
  const mid={x:Math.round(r.x+(x+x2)*r.width/2000),y:Math.round(r.y+(y+y2)*r.height/2000)};
  const d=screen.getDisplayNearestPoint(mid);
  const {width:w,height:h}=d.bounds;
  const dx=(r.x-d.bounds.x)*1000/w,dy=(r.y-d.bounds.y)*1000/h;
  const rect:BBox=[dx+x*r.width/w,dy+y*r.height/h,dx+x2*r.width/w,dy+y2*r.height/h];
  await showAnnotations(d.id,[noteFor(rect,label,w,h)],seconds,()=>active===p);
}
export async function selectionNote(id:string,text:string,seconds=0){
  if(!active || id!==active.id || !active.box) throw Error("选区已过期，忽略旧笔记");
  if(!text?.trim()) throw Error("请提供一条文字笔记");
  await show(active,text.trim().slice(0,240),seconds);
}
ipcMain.on("pick:done",async (e,id:string,box:BBox|null)=>{
  const p=active;
  if(!p?.frame || id!==p.id || e.sender!==picker?.webContents || p.box) return;
  hidePicker();
  if(!Array.isArray(box)||box.length!==4||box.some(n=>!Number.isFinite(n)||n<0||n>1000)
    ||box[0]>=box[2]||box[1]>=box[3]||!same(p.target,foreground())) return reset();
  p.box=box;
  try{
    const image=capture(p.frame,box);
    p.frame=undefined;
    if(active!==p) return;
    await show(p,"正在解释所选内容…",0);
    if(active!==p) return;
    const packet={id,box,image};
    if(waiter) waiter(packet);
    else queued=packet;
  }catch(err){if(active===p) fail(err);}
});

function start(){
  const w=new BrowserWindow({show:false,transparent:true,frame:false,hasShadow:false,
    focusable:false,skipTaskbar:true,resizable:false,movable:false,enableLargerThanScreen:true,
    webPreferences:{preload:join(__dirname,"overlay-preload.js"),sandbox:true,contextIsolation:true,nodeIntegration:false}});
  picker=w;
  w.setAlwaysOnTop(true,"screen-saver");
  w.setContentProtection(true);
  startFgHelper();
  w.loadFile(join(__dirname,"overlay","picker.html")).then(()=>{if(w===picker)ready=true;})
    .catch(err=>{if(w===picker)fail(err);});
  const since=Date.now();
  tick=setInterval(()=>{
    if(!getFg() && Date.now()-since>8000) return fail(Error("未收到前台窗口信息，已安全停止框选"));
    sync();
  },120);
}

export async function waitSelection(params:Record<string,unknown>){
  if(process.platform!=="win32") throw Error("框选只支持 Windows");
  if(waiter) throw Error("已有会话在等待框选");
  const sec=Math.max(5,Math.min(170,Number(params.timeout_sec)||100));
  maxSide=Math.max(720,Math.min(3840,Number(params.max_side)||2200));
  const started=!picker;
  if(!picker) start();
  clearTimeout(idle);
  idle=setTimeout(stopSelection,(sec+60)*1000);
  const state={scopeLabel:getSettings().pickAllowOnly?"应用白名单 · F8 框选":"VS Code · F8 框选",phase:"等待框选",sent:0};
  const data=queued ?? await new Promise<Packet|null>((resolve,reject)=>{
    const timer=setTimeout(()=>waiter?.(null),sec*1000);
    waiter=item=>{
      clearTimeout(timer);
      waiter=null;
      if(item instanceof Error) reject(item); else resolve(item);
    };
  });
  queued=null;
  if(!data) return {kind:"timeout",waitedSec:sec,started,state};
  const {id,box,image}=data;
  const reason="青色选框 bbox=["+box.map(Math.round).join(",")+"]。只解释框内内容，用本次 shot_id 调用 annotate，传一个 text 气泡，位置自动计算。";
  return {kind:"trigger",started,state:{...state,phase:"正在解释",sent:1},image,
    trigger:{shot:{id},reason,scopeLabel:state.scopeLabel}};
}
