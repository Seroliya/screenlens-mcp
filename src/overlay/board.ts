import { cardPosition, type Action, type BoardState, type Card } from "../shared/board";
import type { Point } from "../shared/types";
import { selection } from "../shared/pick";

const api=(window as unknown as {overlay:{onBoard(fn:(s:BoardState)=>void):void;board(a:Action):void}}).overlay;
const el=(id:string)=>document.getElementById(id)!;
const editor=el("edit"), tip=el("tip"), rubber=el("rubber"), input=editor.querySelector("textarea")!;
const palette=["#57e3ff","#ffcb75","#7aefb9","#d9b0ff","#ff9b99","#b7e977"];
const tone=(n:number)=>palette[(n-1)%palette.length];
let state:BoardState={cards:[],active:false};
let start:Point|null=null, hit=0;
// Positions belong to this display's overlay only. Never move the source selection.
const pinned=new Map<number,Point>();
let drag:{number:number;pointer:number;origin:Point;offset:Point;at?:Point}|null=null;
function bounded(n:HTMLElement,[x,y]:Point){
  const w=n.offsetWidth,h=n.offsetHeight;
  return {x:Math.max(6,Math.min(x,innerWidth-w-6)),y:Math.max(6,Math.min(y,innerHeight-h-6)),w,h};
}
function manual(number:number){
  return (drag?.number===number && drag.at) || pinned.get(number);
}
const px=(c:Card)=>{
  const [l,t,r,b]=c.box;
  return {x:l*innerWidth/1000,y:t*innerHeight/1000,w:(r-l)*innerWidth/1000,h:(b-t)*innerHeight/1000};
};
function place(node:HTMLElement,r:ReturnType<typeof px>){
  Object.assign(node.style,{left:r.x+"px",top:r.y+"px",width:r.w+"px",height:r.h+"px"});
}
function tag(parent:HTMLElement,name:string,cls:string,txt:string){
  const n=document.createElement(name);
  n.className=cls;
  n.textContent=txt;
  parent.append(n);
  return n;
}
function render(){
  const {cards,active,edit}=state;
  document.body.classList.toggle("active",active);
  tip.hidden=!active || !!edit || !!start || !!drag;
  el("hint").textContent=state.blocked ? state.blocked+"。仅可保存文字，不发送画面。" :
    state.app ? "仅发送 "+state.app+" 当前窗口和文字，请在该窗口内框选。" :
    "提交会发送按 F8 时定格的整屏和文字。拖下一个框会暂存本条。";
  (el("send") as HTMLButtonElement).disabled=!!state.blocked;
  tip.querySelector("span")!.textContent=state.message||"左键拖框　拖动标题移动笔记　单击编辑　右键删除　Esc 退出操作";
  el("marks").replaceChildren();el("cards").replaceChildren();
  const boxes=cards.map(px);
  const occupied:ReturnType<typeof px>[]=[];
  for(const card of cards){
    const r=px(card), number=String(card.number);
    const mark=tag(el("marks"),"div","mark","");
    mark.dataset.n=number;
    mark.style.setProperty("--tone",tone(card.number));
    if(r.y<24)mark.classList.add(r.x+r.w>innerWidth-40?"corner":"near");
    tag(mark,"span","tag",number);
    place(mark,r);
  }
  editor.hidden=!edit;
  // Reserve manually placed cards before arranging the other notes.
  const priority=(c:Card)=>manual(c.number)?2:c.number===edit?1:0;
  const order=cards.slice().sort((a,b)=>priority(b)-priority(a));
  for(const card of order){
    const r=px(card);
    let n:HTMLElement;
    if(edit===card.number){
      n=editor;
      editor.querySelector("header span")!.textContent="第 "+card.number+" 框 · Esc 取消编辑";
    }else{
      n=tag(el("cards"),"section","card","");
      const h=tag(n,"header","","#"+card.number+"　"+(card.answer?"讲解":"笔记"));
      tag(h,"span","",card.status || (active?"单击编辑 · 右键删除":""));
      if(card.question)tag(n,"div","question",card.question);
      if(card.answer)tag(n,"div","answer",card.answer);
    }
    n.dataset.n=String(card.number);
    n.style.setProperty("--tone",tone(card.number));
    n.classList.toggle("moving",drag?.number===card.number && !!drag.at);
    const position=manual(card.number);
    const dest=position?bounded(n,position):cardPosition(r,n.offsetWidth,n.offsetHeight,innerWidth,innerHeight,boxes,occupied);
    n.style.left=dest.x+"px";n.style.top=dest.y+"px";
    occupied.push(dest);
  }
}
api.onBoard(s=>{
  const changed=state.edit!==s.edit;
  const ids=new Set(s.cards.map(c=>c.number));
  for(const id of pinned.keys())if(!ids.has(id))pinned.delete(id);
  if(drag && (!s.active || changed || !ids.has(drag.number)))drag=null;
  state=s;
  if(!s.active || changed){start=null;rubber.hidden=true;}
  if(changed && s.edit)input.value=s.cards.find(c=>c.number===s.edit)?.question||"";
  render();
  if(s.edit && changed){input.focus();input.setSelectionRange(input.value.length,input.value.length);}
});
function submit(type:"submit"|"save"){
  if(type==="submit" && state.blocked)return;
  if(state.edit)api.board({type,number:state.edit,question:input.value.trim()});
}
el("send").onclick=()=>submit("submit");
el("save").onclick=()=>submit("save");
window.onkeydown=e=>{
  if(e.isComposing||e.keyCode===229||!state.active)return;
  if(e.key==="Escape"){e.preventDefault();api.board({type:"cancel"});}
  if(e.key==="Enter" && state.edit && !e.shiftKey && e.target===input){
    e.preventDefault(); if(!e.repeat)submit(e.ctrlKey?"save":"submit");
  }
};
document.body.onpointerdown=e=>{
  if(!state.active||start||drag)return;
  const header=(e.target as HTMLElement).closest(".card header");
  if(e.button===0 && header){
    e.preventDefault();
    const card=header.parentElement!;
    const r=card.getBoundingClientRect();
    drag={number:Number(card.dataset.n),pointer:e.pointerId,origin:[e.clientX,e.clientY],
      offset:[e.clientX-r.left,e.clientY-r.top]};
    document.body.setPointerCapture(e.pointerId);
    tip.hidden=true;
    return;
  }
  if(editor.contains(e.target as Node))return;
  const node=(e.target as HTMLElement).closest<HTMLElement>("[data-n]");
  hit=Number(node?.dataset.n||0);
  if(e.button===2){e.preventDefault();document.body.setPointerCapture(e.pointerId);return;}
  if(e.button!==0)return;
  start=[e.clientX,e.clientY];
  document.body.setPointerCapture(e.pointerId);
  tip.hidden=true;
};
function moveCard(e:PointerEvent){
  if(!drag || drag.pointer!==e.pointerId)return;
  const [x,y]=drag.origin;
  if(!drag.at && Math.hypot(e.clientX-x,e.clientY-y)<4)return;
  const node=drag.number===state.edit?editor:el("cards").querySelector<HTMLElement>('[data-n="'+drag.number+'"]');
  if(!node)return;
  const dest=bounded(node,[e.clientX-drag.offset[0],e.clientY-drag.offset[1]]);
  drag.at=[dest.x,dest.y];
  node.classList.add("moving");
  node.style.left=dest.x+"px";
  node.style.top=dest.y+"px";
}
document.body.onpointermove=e=>{
  if(drag)return moveCard(e);
  if(!start)return;
  const [x,y]=start;
  rubber.hidden=false;
  place(rubber,{x:Math.min(x,e.clientX),y:Math.min(y,e.clientY),w:Math.abs(x-e.clientX),h:Math.abs(y-e.clientY)});
};
document.body.onpointerup=e=>{
  if(drag){
    if(drag.pointer!==e.pointerId || e.button!==0)return;
    moveCard(e);
    const {number,at}=drag;
    drag=null;
    if(at)pinned.set(number,at);
    else if(number!==state.edit){
      const draft=state.edit?{number:state.edit,question:input.value.trim()}:undefined;
      api.board({type:"edit",number,draft});
    }
    render();
    return;
  }
  if(e.button===2 && state.active && !editor.contains(e.target as Node) && !start){
    if(hit)api.board({type:"remove",number:hit});
    else if(!state.edit)api.board({type:"cancel"});
    hit=0;return;
  }
  if(!start||e.button!==0)return;
  const rect=selection(start,[e.clientX,e.clientY],innerWidth,innerHeight);
  rubber.hidden=true;start=null;
  const draft=state.edit?{number:state.edit,question:input.value.trim()}:undefined;
  if(rect)api.board({type:"draw",box:rect,draft});
  else if(hit)api.board({type:"edit",number:hit,draft});
  else if(!state.edit)api.board({type:"cancel"});
  if(state.edit)input.focus();
};
document.body.onlostpointercapture=e=>{
  if(drag?.pointer===e.pointerId){drag=null;render();}
};
document.body.onpointercancel=()=>{drag=null;start=null;rubber.hidden=true;render();};
document.oncontextmenu=e=>e.preventDefault();
window.addEventListener("resize",render);
