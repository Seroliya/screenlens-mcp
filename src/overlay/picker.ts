import { selection } from "../shared/pick";
import type { Point, BBox } from "../shared/types";

const api = (window as unknown as {overlay:{
  onPick(fn:(id:string)=>void):void;
  picked(id:string, box:BBox|null):void;
}}).overlay;
const box = document.getElementById("box")!;
const tip = document.getElementById("tip")!;
let active = "", start: Point|null = null;
api.onPick(id=>{
  active=id; start=null; box.hidden=true; tip.hidden=false;
});
function finish(rect:BBox|null) {
  if(active) api.picked(active,rect);
  active=""; start=null; box.hidden=true;
}
document.body.onpointerdown=e=>{
  if(!active) return;
  if(e.button!==0) return finish(null);
  document.body.setPointerCapture(e.pointerId);
  start=[e.clientX,e.clientY]; tip.hidden=true;
};
document.body.onpointermove=e=>{
  if(!start) return;
  const [x,y]=start;
  box.hidden=false;
  Object.assign(box.style,{
    left:Math.min(x,e.clientX)+"px", top:Math.min(y,e.clientY)+"px",
    width:Math.abs(x-e.clientX)+"px", height:Math.abs(y-e.clientY)+"px"
  });
};
document.body.onpointerup=e=>{
  if(start) finish(selection(start,[e.clientX,e.clientY],innerWidth,innerHeight));
};
document.body.onpointercancel=()=>finish(null);
document.oncontextmenu=e=>e.preventDefault();
