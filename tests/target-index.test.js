import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ZTargetIndex} from '../src/core/z-target-index.js';
import {sweptHit} from '../src/core/swept-hit.js';

test('indexed queries match brute-force swept hits in source order across negative cells, large bodies and bit boundaries',()=>{
  const source=Array.from({length:640},(_,i)=>({x:Math.sin(i*7)*4,z:(i*97%640)-320,radius:i%31===0?4:.3+(i%4)*.2,dead:i%17===0,consumed:i%19===0}));
  const index=new ZTargetIndex();index.rebuild(source);assert.equal(index.linear,false);
  for(let i=0;i<400;i++) {
    const ax=Math.sin(i)*5,az=i*43%660-330,bx=Math.cos(i*3)*5,bz=az+Math.sin(i*5)*24;
    const hit=e=>!e.dead && !e.consumed && sweptHit(ax,az,bx,bz,e.x,e.z,e.radius+.22,e.radius+.35);
    assert.deepEqual(index.query(az,bz).filter(hit),source.filter(hit));
  }
  assert.ok(index.stats.candidates<index.stats.indexed*index.stats.queries*.1,'short bullet paths avoid over 90% of irrelevant candidates in this stress scene');
});

test('knockback relocates a record across buckets without duplicates or changed source priority; obsolete records cannot corrupt a rebuilt index',()=>{
  const source=Array.from({length:80},(_,i)=>({z:i,radius:.6})),index=new ZTargetIndex();index.rebuild(source);
  const moved=source[5];moved.z=64;index.relocate(moved);
  let result=index.query(63,65);assert.equal(result.filter(e=>e===moved).length,1);assert.equal(result[0],moved);
  assert.ok(!index.query(4,6).includes(moved));
  const replacement=Array.from({length:80},(_,i)=>({z:i,radius:.6}));index.rebuild(replacement);
  moved.z=-100;index.relocate(moved);result=index.query(63,65);
  assert.ok(result.includes(replacement[64]));assert.ok(!result.includes(moved));
});

test('small scenes use the direct snapshot; bucket storage and bit masks stop growing after warmup and clear releases entity references',()=>{
  const index=new ZTargetIndex(),source=Array.from({length:200},(_,i)=>({z:i,radius:.5}));index.rebuild(source);
  const records=index.records.slice(),bits=index.bits,storage=index.free.length+index.buckets.size;
  for(let round=0;round<100;round++) {index.rebuild(source);index.query(round,round+2);}
  assert.equal(index.bits,bits);assert.deepEqual(index.records,records);assert.equal(index.free.length+index.buckets.size,storage);
  index.rebuild(source.slice(0,12));assert.equal(index.linear,true);assert.equal(index.query(0,2),index.all);
  assert.ok(index.records.slice(12).every(r=>r.entity===null && r.bucket===null));
  index.clear();assert.ok(index.records.every(r=>r.entity===null));assert.equal(index.all.length,0);assert.equal(index.result.length,0);
});

test('swept hits cover diagonal/reverse crossings, parallel and stationary shots, with no hit when the path misses the footprint',()=>{
  assert.equal(sweptHit(-5,0,5,20,0,10,.5,.5),true);
  assert.equal(sweptHit(5,20,-5,0,0,10,.5,.5),true);
  assert.equal(sweptHit(-5,0,5,20,0,18,.5,.5),false);
  assert.equal(sweptHit(2,0,2,20,0,10,.5,.5),false);
  assert.equal(sweptHit(0,10,0,10,0,10,.5,.5),true);
  assert.equal(sweptHit(-5,10,5,10,0,10,.5,.5),true);
  assert.equal(sweptHit(-5,9,5,9,0,10,.5,.5),false);
});
