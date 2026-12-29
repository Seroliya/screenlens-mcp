import type { BBox } from "./types";

export type Card = {
  number: number;
  box: BBox;
  question: string;
  answer: string;
  status: string;
};
export type BoardState = { cards: Card[]; active: boolean; edit?: number; message?: string; blocked?:string; app?:string };
type Draft = {draft?:{number:number;question:string}};
export type Action =
  | ({ type: "draw"; box: BBox } & Draft)
  | ({ type: "edit"; number: number } & Draft)
  | { type:"remove";number:number }
  | { type: "submit" | "save"; number: number; question: string }
  | { type: "cancel" };

export function validBox(b: unknown): b is BBox {
  return Array.isArray(b) && b.length === 4 && b.every(v => Number.isFinite(v) && v >= 0 && v <= 1000)
    && b[0] < b[2] && b[1] < b[3];
}

// 屏幕上多个框共存时，优先把笔记放在对应的框旁，并避让其他框和笔记。
type Rect={x:number;y:number;w:number;h:number};
export function cardPosition(box:Rect, w:number, h:number, W:number, H:number, boxes:Rect[], cards:Rect[]) {
  const overlap = (p:Rect,q:Rect) =>
    Math.max(0,Math.min(p.x+p.w,q.x+q.w)-Math.max(p.x,q.x)) *
    Math.max(0,Math.min(p.y+p.h,q.y+q.h)-Math.max(p.y,q.y));
  let best=Infinity, result={x:0,y:0,w,h};
  function tryAt(x:number,y:number){
    const p={x:Math.max(6,Math.min(x,W-w-6)),y:Math.max(6,Math.min(y,H-h-6)),w,h};
    const score=cards.reduce((n,c)=>n+overlap(c,p)*12,0)+boxes.reduce((n,b)=>n+overlap(b,p)*3,0)
      +overlap(box,p)*3+Math.hypot(p.x+w/2-box.x-box.w/2,p.y+h/2-box.y-box.h/2);
    if(score<best){best=score;result=p;}
  }
  for(const x of [box.x+box.w+14,box.x-w-14]){
    tryAt(x,box.y);
    tryAt(x,box.y+(box.h-h)/2);
    for(const p of cards){tryAt(x,p.y+p.h+9);tryAt(x,p.y-h-9);}
  }
  for(const y of [box.y+box.h+14,box.y-h-14]){
    tryAt(box.x,y);tryAt(box.x+(box.w-w)/2,y);
  }
  for(const x of [8,W-w-8]){
    tryAt(x,8);tryAt(x,H-h-8);
    for(const c of cards) tryAt(x,c.y+c.h+9);
  }
  return result;
}
