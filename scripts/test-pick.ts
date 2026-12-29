import {strict as assert} from "node:assert";
import {selection,outline,noteFor} from "../src/shared/pick";
import {bubbleLayout} from "../src/shared/annot-layout";
import type {BBox} from "../src/shared/types";

const test=(name:string, fn:()=>void)=>{fn(); console.log("OK",name)};
test("reverse, clipped drag and tiny click",()=>{
  assert.deepEqual(selection([750,300],[250,100],1000,500),[250,200,750,600]);
  assert.deepEqual(selection([-15,10],[900,200],500,100),[0,100,1000,1000]);
  assert.equal(selection([0,0],[1,1],500,500),null);
});
test("one adjacent note on each side, inside display",()=>{
  for(const rect of [[0,0,350,190],[870,760,1000,1000],[350,400,650,600],[0,400,1000,590]] as BBox[]){
    const text="第 29 行把平均参数写入模型。";
    const note=noteFor(rect,text,1600,900);
    assert(note.type==="text");
    const r=bubbleLayout(note.at,text,1600,900);
    const [l,t,e,b]=rect;
    assert.deepEqual(note.to,[(l+e)/2,(t+b)/2]);
    assert(r.x>=0 && r.y>=0 && r.x+r.w<=1600 && r.y+r.h<=900);
    assert(r.x+r.w<=l*1.6 || r.x>=e*1.6 || r.y+r.h<=t*.9 || r.y>=b*.9);
  }
});
test("outline leaves code inside untouched",()=>{
  const buf=Buffer.alloc(101*101*4);
  outline(buf,101,101,[100,200,900,800]);
  assert.equal(buf.readUInt32LE((20*101+10)*4),0xff00e5ff);
  assert.equal(buf.readUInt32LE((50*101+50)*4),0);
  outline(buf,101,101,[0,0,1000,1000]);
  assert.equal(buf.readUInt32LE(0),0xff00e5ff);
});
