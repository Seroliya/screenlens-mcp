import { contextBridge, ipcRenderer } from "electron";

// Keep the preview in the isolated preload world. Drop it as soon as picking ends.
let preview:string|undefined;
ipcRenderer.on("freeze",(_event,bytes:Uint8Array|null,r?:Electron.Rectangle)=>{
  if(preview)URL.revokeObjectURL(preview);
  preview=undefined;
  const style=document.body.style;
  style.removeProperty("background-image");
  if(!bytes)return;
  preview=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:"image/jpeg"}));
  style.backgroundPosition=r? r.x+"px "+r.y+"px":"0 0";
  style.backgroundSize=r? r.width+"px "+r.height+"px":"100% 100%";
  style.backgroundRepeat="no-repeat";
  style.backgroundImage='url("'+preview+'")';
});

contextBridge.exposeInMainWorld("overlay", {
  onBoard: (fn: (state: unknown) => void) => ipcRenderer.on("board:state", (_e, state) => fn(state)),
  board: (action: unknown) => ipcRenderer.send("board:action", action),
  onPick: (fn: (id: string) => void) => ipcRenderer.on("pick:start", (_e, id) => fn(id)),
  picked: (id: string, box: number[] | null) => ipcRenderer.send("pick:done", id, box),
  onDraw: (fn: (anns: unknown) => void) => ipcRenderer.on("overlay:draw", (_e, a) => fn(a)),
  onClear: (fn: () => void) => ipcRenderer.on("overlay:clear", () => fn()),
});
