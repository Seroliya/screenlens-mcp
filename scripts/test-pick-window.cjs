// Run with node scripts/test-pick-window.cjs after building. No desktop capture or global key registration.
const {buildSync}=require("esbuild");
const path=require("node:path");
const fs=require("node:fs");
const {spawnSync}=require("node:child_process");
const dir=path.resolve(".e2e/pick");
fs.mkdirSync(dir,{recursive:true});
fs.cpSync("dist/overlay",path.join(dir,"overlay"),{recursive:true});
fs.copyFileSync("dist/overlay-preload.js",path.join(dir,"overlay-preload.js"));
const source=fs.readFileSync("src/main/pick.ts","utf8")
  .replace(/import .* from "electron";/, "const { BrowserWindow, desktopCapturer, globalShortcut, ipcMain, nativeImage, screen }=global.testElectron;")
  .replace(/import .* from ".\/fg-helper";/,"const {getFg,startFgHelper,stopFgHelper}=global.fixture;")
  .replace(/import .* from ".\/overlay";/,"const {showAnnotations,clearAnnotations}=global.fixture;")
  .replace(/import .* from ".\/store";/,"const getSettings=()=>({watchBlocklist:''});");
buildSync({stdin:{contents:source,resolveDir:path.resolve('src/main'),loader:'ts'},platform:'node',bundle:true,outfile:path.join(dir,'pick.cjs')});
const run=async()=>{
 const {app,BrowserWindow,ipcMain,nativeImage}=require('electron');
 const assert=require('node:assert/strict');
 const keys=new Map();
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 let win,visible=false,captures=0,notes=[];
 await app.whenReady();
 const rect={x:0,y:0,width:800,height:600};
 global.fixture={
   getFg:()=>({at:Date.now(),hwnd:"88",proc:"Code",targets:{88:{alive:true,x:0,y:0,w:800,h:600}}}),
   startFgHelper(){},stopFgHelper(){},clearAnnotations(){notes=[];},
   async showAnnotations(displayId,a){notes=a}
 };
 global.testElectron={
  BrowserWindow:class extends BrowserWindow{
    constructor(opts){super({...opts,width:800,height:600});win=this;}
    showInactive(){visible=true} isVisible(){return visible} hide(){visible=false} moveTop(){}
  },
  desktopCapturer:{async getSources(opts){
    assert(!visible);assert.deepEqual(opts.types,['window']);captures++;
    return [{id:"window:88:0",name:"Demo - Visual Studio Code",thumbnail:nativeImage.createFromBitmap(Buffer.alloc(800*600*4,255),{width:800,height:600})}];
  }},
  screen:{screenToDipRect:(_,r)=>r,getDisplayNearestPoint:()=>({id:1,bounds:rect})},
  globalShortcut:{register(k,fn){keys.set(k,fn);return true},unregister(k){keys.delete(k)}},ipcMain,nativeImage
 };
 const api=require('./pick.cjs');
 let pending=api.waitSelection({timeout_sec:6});
 for(let i=0;i<50&&!keys.has('F8');i++)await delay(60);
 assert(keys.has("F8"));
 await keys.get("F8")();await delay(75);
 assert(visible);assert.equal(captures,1);
 assert.match(await win.webContents.executeJavaScript('document.body.style.backgroundImage'),/blob:/);
 keys.get('Escape')();assert(!visible);assert.equal(captures,1);
 console.log('OK Esc cancelled without delivery');
 const drag=async ()=>{
   await keys.get("F8")();await delay(100);
   for(const [type,x,y] of [['mouseDown',120,135],['mouseMove',400,220],['mouseUp',400,220]]){
     win.webContents.sendInputEvent({type,x,y,button:'left',clickCount:1});
     await delay(70);
   }
 };
 await drag();
 const a=await pending;
 assert.equal(a.kind,"trigger");
 assert(a.image.dataUrl.startsWith("data:image/jpeg"));
 console.log("OK",a.trigger.reason);
 const id=a.trigger.shot.id;
 await api.selectionNote(id,"解释第一段");
 assert.equal(notes.length,1);assert.equal(notes[0].label,"解释第一段");
 await drag();
 const b=await api.waitSelection({timeout_sec:5});
 assert.equal(b.kind,"trigger");
 await assert.rejects(api.selectionNote(id,"迟到"),/过期/);
 await api.selectionNote(b.trigger.shot.id,"解释第二段");
 assert.equal(notes.length,1);assert.equal(notes[0].label,"解释第二段");
 assert.equal(captures,3);
 assert(api.stopSelection());assert(!keys.size);assert.equal(notes.length,0);
 console.log("OK latest selection, single note and stop");
};
fs.writeFileSync(path.join(dir,'run.cjs'),"("+run.toString()+")().then(()=>require('electron').app.exit(0),err=>{console.error(err);require('electron').app.exit(1)})");
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const r=spawnSync(require('electron'),[path.join(dir,'run.cjs'),'--user-data-dir='+path.join(dir,'user')],{windowsHide:true,env,timeout:16000,stdio:'inherit'});
process.exit(r.status??1);
