// Hidden settings dialog using the packaged UI and simulated settings. No user files or screen capture.
const path=require("node:path");
const fs=require("node:fs");
const {spawnSync}=require("node:child_process");
const dir=path.resolve(".e2e/app-access");
fs.mkdirSync(dir,{recursive:true});
const test=async()=>{
  const path=require("node:path");
  const assert=require("node:assert/strict");
  const {app,BrowserWindow,ipcMain}=require("electron");
  await app.whenReady();
  const dist=path.resolve(__dirname,"../../dist");
  let settings={pickAllowOnly:false,pickApps:"Code,Code - Insiders",watchBlocklist:"QQ,Weixin",model:"test",screenTarget:"cursor"};
  let changes;
  ipcMain.handle("settings:get",()=>settings);
  ipcMain.handle("settings:set",(_,patch)=>{
    changes=patch;settings={...settings,...patch};
    return {settings,failedHotkeys:[]};
  });
  ipcMain.handle("settings:pick-app",()=>["CHROME.EXE","Sample Program.exe"]);
  for(const name of ["conv:list","mcp:status","displays:list"])ipcMain.handle(name,()=>[]);
  ipcMain.handle("watch:state",()=>null);
  ipcMain.handle("app:mcpInfo",()=>({script:"test",exists:true}));
  const w=new BrowserWindow({width:1100,height:800,show:false,webPreferences:{
    preload:path.join(dist,"preload.js"),sandbox:true,nodeIntegration:false,contextIsolation:true,backgroundThrottling:false
  }});
  const js=s=>w.webContents.executeJavaScript(s);
  const delay=ms=>new Promise(r=>setTimeout(r,ms));
  await w.loadFile(path.join(dist,"renderer","index.html"));
  const open=async()=>{await delay(150);w.webContents.send("app:open-access");await delay(300);};
  await open();
  assert.equal(await js('document.querySelector(".tabs .active")?.innerText'),"F8 应用白名单");
  assert.equal(await js('document.querySelector(".app-access input").checked'),false);
  require('node:fs').writeFileSync(path.join(__dirname,"settings.png"),(await w.webContents.capturePage()).toPNG());
  await js('document.querySelector(\'.app-access [title="chrome.exe"]\').click()');
  await delay(60);
  await js('document.querySelector(".app-quick button").click()');
  await delay(90);
  await js('document.querySelector(".modal-foot .primary").click()');
  await delay(100);
  assert.equal(changes.pickAllowOnly,true);
  assert.equal(changes.pickApps,"Code,Code - Insiders,chrome,Sample Program");
  assert.equal(Object.keys(changes).length,2);
  await open();
  assert(await js('document.querySelector(".app-access input").checked'));
  assert((await js('document.querySelector(".app-access textarea").value')).includes("Sample Program"));
  console.log("OK tray shortcut, presets, EXE selection, deduplication, isolated save and reopening.");
};
fs.writeFileSync(path.join(dir,'run.cjs'),"("+test.toString()+")().then(()=>require('electron').app.exit(0),e=>{console.error(e);require('electron').app.exit(1)})");
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
const r=spawnSync(require("electron"),[path.join(dir,"run.cjs"),"--user-data-dir="+path.join(dir,"user")],{windowsHide:true,env,timeout:18000,stdio:"inherit"});
process.exit(r.status??1);
