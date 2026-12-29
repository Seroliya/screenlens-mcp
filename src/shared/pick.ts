import type { Annotation, BBox, Point } from "./types";
import { bubbleLayout } from "./annot-layout";

export function selection(a: Point, b: Point, w: number, h: number): BBox | null {
  const [x1,x2] = [a[0],b[0]].map(x=>Math.max(0,Math.min(w,x))).sort((a,b)=>a-b);
  const [y1,y2] = [a[1],b[1]].map(y=>Math.max(0,Math.min(h,y))).sort((a,b)=>a-b);
  if (x2-x1 < 6 || y2-y1 < 6) return null;
  return [x1/w*1000,y1/h*1000,x2/w*1000,y2/h*1000];
}

export function noteFor(box: BBox, label: string, w: number, h: number): Annotation {
  const [l,t,r,b] = box;
  const to: Point = [(l+r)/2,(t+b)/2];
  const k = Math.max(.8,Math.min(1.6,w/1600));
  const size = bubbleLayout(to,label,w,h,k);
  const dx = (size.w/2+22)*1000/w, dy = (size.h/2+22)*1000/h;
  const options: Point[] = [[r+dx,to[1]],[l-dx,to[1]],[to[0],b+dy],[to[0],t-dy]];
  let best = Infinity, at = options[0];
  for (const pt of options) {
    const p = bubbleLayout(pt,label,w,h,k);
    const overlap = Math.max(0,Math.min(p.x+p.w,r*w/1000)-Math.max(p.x,l*w/1000)) *
      Math.max(0,Math.min(p.y+p.h,b*h/1000)-Math.max(p.y,t*h/1000));
    if (overlap < best) {
      best = overlap;
      at = [(p.x+p.w/2)*1000/w,(p.y+p.h/2)*1000/h];
    }
  }
  return {type:"text",at,to,label,color:"blue"};
}

// 在内存里的窗口图像上画选框，避免把桌面或标注层叠进图片。
export function outline(data: Buffer, w: number, h: number, box: BBox) {
  const [l,t,r,b] = box.map((n,i)=>Math.round(n*((i%2?h:w)-1)/1000));
  for(let y=Math.max(0,t-3);y<=Math.min(h-1,b+3);y++){
    for(let x=Math.max(0,l-3);x<=Math.min(w-1,r+3);x++){
      const d=Math.max(l-x,x-r,t-y,y-b);
      if(d>=0 && d<=3) data.writeUInt32LE(d===3?0xff10243a:0xff00e5ff,4*(y*w+x));
    }
  }
}
