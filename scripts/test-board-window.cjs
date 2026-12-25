// Exercise the built renderer in a hidden Electron window. Capture and hotkeys use fakes.
const path=require("node:path");
const fs=require("node:fs");
const {spawnSync}=require("node:child_process");
const dir=path.resolve(".e2e/board");
fs.mkdirSync(dir,{recursive:true});
fs.cpSync("dist/overlay",path.join(dir,"overlay"),{recursive:true});
fs.copyFileSync("dist/overlay-preload.js",path.join(dir,"overlay-preload.js"));
const source=fs.readFileSync("src/main/board.ts","utf8")
  .replace(/import .* from "electron";/,"const {BrowserWindow,desktopCapturer,globalShortcut,ipcMain,nativeImage,screen}=global.api;")
  .replace(/import .* from ".\/fg-helper";/,"const {getFg,startFgHelper,stopFgHelper}=global.fixture;")
  .replace(/import .* from ".\/store";/,"const getSettings=()=>global.rules;");
require("esbuild").buildSync({stdin:{contents:source,resolveDir:path.resolve("src/main"),loader:"ts"},platform:"node",bundle:true,outfile:path.join(dir,"board.cjs")});
const run=async()=>{
  const {app,BrowserWindow,ipcMain,nativeImage}=require("electron");
  const assert=require("node:assert/strict");
  const delay=ms=>new Promise(r=>setTimeout(r,ms));
  const d={id:2,scaleFactor:1,bounds:{x:0,y:0,width:1450,height:850}};
  let win,cap=0,skip=false,proc="Test";
  const keys=new Map();
  await app.whenReady();
  global.rules={watchBlocklist:"Blocked",pickApps:"Chrome.exe,Blocked",pickAllowOnly:false};
  global.fixture={startFgHelper(){},stopFgHelper(){},getFg:()=>({proc,at:Date.now(),pid:42,hwnd:"88",
    targets:{"88":{alive:true,min:false,x:100,y:100,w:1000,h:600}}})};
  let black=false,missing=false,hover=true;
  global.api={
    ipcMain,nativeImage,screen:{on(){},off(){},screenToDipRect:(_,r)=>r,getDisplayNearestPoint:()=>d,getCursorScreenPoint:()=>({x:5,y:5}),getAllDisplays:()=>[d]},
    BrowserWindow:class extends BrowserWindow{
      constructor(opts){super(opts);win=this;}
      showInactive(){} show(){hover=false} focus(){hover=false} moveTop(){} setIgnoreMouseEvents(s){skip=s;}
    },
    desktopCapturer:{async getSources(opts){
      assert.deepEqual(opts.types,[global.rules.pickAllowOnly?"window":"screen"]);cap++;
      if(global.rules.pickAllowOnly)return [{id:missing?"window:87:0":"window:88:0",
        thumbnail:nativeImage.createFromBitmap(Buffer.alloc(1000*600*4,black?0:255),{width:1000,height:600})}];
      return [{display_id:"2",thumbnail:nativeImage.createFromBitmap(Buffer.alloc(1450*850*4,hover?255:128),d.bounds)}];
    }},
    globalShortcut:{register(k,fn){keys.set(k,fn);return true},unregister(k){keys.delete(k)}}
  };
  const board=require("./board.cjs");
  const pending=board.waitBoard({timeout_sec:8});
  await new Promise(r=>win.webContents.once("did-finish-load",r));
  await delay(100);
  const js=src=>win.webContents.executeJavaScript(src);
  const send=async args=>{win.webContents.sendInputEvent(args);await delay(55);};
  const key=async keyCode=>{await send({type:"keyDown",keyCode});await send({type:"keyUp",keyCode});};
  const gesture=async(x,y,x2=x,y2=y,button="left")=>{
    await keys.get("F8")();await delay(90);
    assert.equal(skip,false);
    await send({type:"mouseDown",x,y,button,clickCount:1});
    if(x2!==x || y2!==y)await send({type:"mouseMove",x:x2,y:y2,button,clickCount:1});
    await send({type:"mouseUp",x:x2,y:y2,button,clickCount:1});
  };
  const count=()=>js('document.querySelectorAll(".mark").length');
  const val=()=>js('document.querySelector("textarea").value');
  const set=async text=>{
    assert.equal(await js('document.activeElement.tagName'),"TEXTAREA");
    await js('document.querySelector("textarea").value='+JSON.stringify(text));
  };
  const position=selector=>js(`(()=>{
    const node=document.querySelector(${JSON.stringify(selector)});
    return [node.offsetLeft,node.offsetTop];
  })()`);
  const first='.card:not(.editor)[data-n="1"]';
  const dragTitle=async(selector,x,y)=>{
    const [left,top]=await position(selector);
    await gesture(left+30,top+20,x+30,y+20);
  };
  await gesture(120,150,460,260);
  assert.equal(await count(),1);assert.equal(cap,1);
  const preview=()=>js('document.body.style.backgroundImage');
  assert.match(await preview(),/blob:/);
  await js('new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(true);img.onerror=()=>reject(Error("preview decode"));img.src=document.body.style.backgroundImage.slice(5,-2)})');
  await set("为什么从1开始？");
  await dragTitle("#edit",850,240);
  assert.deepEqual(await position("#edit"),[850,240]);
  assert.equal(await val(),"为什么从1开始？");
  assert.equal(await count(),1);
  assert.equal(await js('document.activeElement.tagName'),"TEXTAREA");
  await js('document.querySelector("textarea").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,isComposing:true}))');
  await delay(50);assert.equal(cap,1);
  await key("Enter");
  const a=await pending;
  assert.equal(cap,1);
  assert.equal(await preview(),"");
  // The simulated tooltip vanishes when the overlay opens. The packet must still contain it.
  assert.equal(hover,false);
  const pixels=nativeImage.createFromDataURL(a.image.dataUrl).toBitmap();
  assert(pixels[(200*1450+250)*4]>245);
  assert.equal(a.kind,"trigger");assert.match(a.trigger.reason,/为什么从1开始/);assert(skip);
  assert.equal(await count(),1);
  console.log("OK draw, type, IME, full display submit and click-through");
  await gesture(120,480,460,620);await key("Enter");
  const b=await board.waitBoard({timeout_sec:5});
  assert.equal(await count(),2);assert.equal(cap,2);
  board.boardNote(b.trigger.shot.id,"第二段答案");
  board.boardNote(a.trigger.shot.id,"第一段答案");await delay(80);
  const text=n=>js('document.querySelector(".card[data-n=\\"'+n+'\\"]").textContent');
  assert.match(await text(1),/第一段答案/);assert.match(await text(2),/第二段答案/);
  console.log("OK two independent answers delivered in reverse order");
  assert.deepEqual(await position(first),[850,240]);
  await dragTitle(first,680,365);
  assert.deepEqual(await position(first),[680,365]);
  assert.equal(await count(),2);
  assert.deepEqual(await position('.mark[data-n="1"]'),[120,150]);
  await dragTitle(first,-22,-10);
  assert.deepEqual(await position(first),[6,6]);
  await dragTitle(first,680,365);
  await gesture(710,385);
  assert.deepEqual(await position("#edit"),[680,365]);
  assert.equal(await val(),"为什么从1开始？");
  console.log("OK drag editor and answer, preserve focus, pin, clamp, click to edit, fixed selection");
  await set("请再举例");await key("Enter");
  const c=await board.waitBoard({timeout_sec:5});
  assert.match(c.trigger.reason,/请再举例/);assert.match(c.trigger.reason,/第一段答案/);
  await gesture(230,190);await set("换个例子");await key("Enter");
  const f=await board.waitBoard({timeout_sec:5});
  assert.throws(()=>board.boardNote(c.trigger.shot.id,"迟到"),/过期/);
  board.boardNote(f.trigger.shot.id,"新答案");
  await delay(60);assert.match(await text(1),/新答案/);
  await gesture(230,190,230,190,"right");
  assert.equal(await count(),1);assert.match(await text(2),/第二段答案/);
  console.log("OK edit, stale response suppression, right-click delete");
  await gesture(110,140,330,240);await set("仅给自己看");
  await js('document.getElementById("save").click()');
  await delay(60);assert.equal(cap,6);assert.match(await text(3),/仅给自己看/);
  await gesture(760,300,1140,440);await key("Escape");
  assert.equal(await count(),2);assert.equal(cap,7);
  await gesture(200,160);await set("排队一");await key("Enter");
  await gesture(140,530);await set("排队二");await key("Enter");
  const g=await board.waitBoard({timeout_sec:5}),h=await board.waitBoard({timeout_sec:5});
  assert.match(g.trigger.reason,/排队一/);assert.match(h.trigger.reason,/排队二/);
  await gesture(140,530,140,530,"right");
  assert.throws(()=>board.boardNote(h.trigger.shot.id,"迟到"),/过期/);
  assert.equal(cap,10);
  console.log("OK local-only note, Esc, queued questions, deleted pending answer");
  await gesture(790,315,1120,400);
  await set("草稿甲");
  await gesture(790,715,1120,800);
  assert.equal(await count(),3);
  assert.equal(cap,11);assert.equal(await val(),"");
  await set("草稿乙");
  await js('document.getElementById("save").click()');await delay(70);
  assert.equal(cap,11);
  await gesture(815,359);
  assert.equal(await val(),"草稿甲");
  await key("Escape");
  console.log("OK consecutive draws without submission and draft recovery");
  proc="Blocked";await gesture(750,150,1100,225);await key("Enter");
  assert.equal(cap,12);
  board.clearBoard();await delay(60);assert.equal(await count(),0);
  global.rules.pickAllowOnly=true;
  proc="firefox";await gesture(180,180,510,320);
  assert(await js('document.querySelector("#send").disabled'));
  await key("Enter");assert.equal(cap,12);await key("Escape");
  proc="Blocked";await gesture(180,180,510,320);
  assert(await js('document.querySelector("#send").disabled'));
  await key("Escape");assert.equal(cap,12);
  proc="chrome";await gesture(200,220,600,400);await key("Enter");
  const allowed=await board.waitBoard({timeout_sec:5});
  assert.equal(allowed.image.width,1000);assert.match(allowed.trigger.reason,/100,200,500,500/);
  assert.equal(cap,13);
  board.clearBoard();await delay(80);
  await gesture(60,80,250,300);await key("Enter");await delay(140);
  assert.equal(cap,14);assert.match(await js('document.body.innerText'),/超出允许/);
  board.clearBoard();await delay(80);black=true;
  await gesture(200,220,600,400);await key("Enter");await delay(140);
  assert.match(await js('document.body.innerText'),/全黑/);
  board.clearBoard();await delay(80);black=false;missing=true;
  await gesture(200,220,600,400);await key("Enter");await delay(140);
  assert(await js('document.querySelector("#send").disabled'));
  assert.equal(await preview(),"");
  assert.match(await js('document.body.innerText'),/截图失败/);
  console.log("OK app whitelist, blocklist priority, mapped coordinates, black frame and no fullscreen fallback");
  const wait=board.waitBoard({timeout_sec:5});
  board.stopBoard();await assert.rejects(wait,/停止/);assert.equal(keys.size,0);
  console.log("OK blocklist, clear, stop and key release");
};
fs.writeFileSync(path.join(dir,"run.cjs"),"("+run.toString()+")().then(()=>require('electron').app.exit(0),err=>{console.error(err);require('electron').app.exit(1)})");
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const r=spawnSync(require("electron"),[path.join(dir,"run.cjs"),"--user-data-dir="+path.join(dir,"user")],{windowsHide:true,env,timeout:24000,stdio:"inherit"});
process.exit(r.status??1);
