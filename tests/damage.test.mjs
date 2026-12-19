import test from "node:test";
import assert from "node:assert/strict";
import {linkedAttack,attackForDamage,aggregateDamage,estimateDamage,hitFromRoll} from "../scripts/damage.mjs";
const make=(id,flags,timestamp=1)=>({id,timestamp,getFlag:(s,k)=>k.split(".").reduce((o,p)=>o?.[p],flags[s])});
const attack=make("a",{dnd5e:{roll:{type:"attack"},activity:{uuid:"activity"}},combatmoduleddm:{attack:{targetUuid:"t"}}});
const normal=make("b",{dnd5e:{roll:{type:"attack"},activity:{uuid:"activity"}}},2);
const origin={getAssociatedRolls:()=>[attack,normal]};
test("uses exact origin, never previous called shot when newer ordinary attack exists",()=>{
  assert.equal(linkedAttack(origin,"activity"),null);
  assert.equal(linkedAttack(origin,"activity",1),attack);
  assert.equal(linkedAttack(attack,"activity"),attack);
  assert.equal(linkedAttack(attack,"other"),null);
  assert.equal(linkedAttack(null,"activity"),null);
});
test("explicit damage link survives later unrelated activity; checked negative not inferred",()=>{
  const messages=new Map([["a",attack],["o",origin]]);
  const damage=make("d",{dnd5e:{roll:{type:"damage"},activity:{uuid:"activity"},originatingMessage:"o"},combatmoduleddm:{damageLink:{attackId:"a",checked:true}}});
  assert.equal(attackForDamage(damage,messages),attack);
  const ignored=make("n",{dnd5e:{roll:{type:"damage"},originatingMessage:"o"},combatmoduleddm:{damageLink:{attackId:null,checked:true}}});
  assert.equal(attackForDamage(ignored,messages),null);
});
test("sums damage, excludes healing, passes native resistances and uses dominant effective type",()=>{
  const rolls=[{total:10,options:{type:"fire",properties:["mgc"]}},{total:5,options:{type:"fire",properties:["mgc"]}},{total:8,options:{type:"cold"}},{total:12,options:{type:"healing"}}];
  assert.equal(aggregateDamage(rolls).length,2);
  const actor={calculateDamage(data){const entries=data.map(d=>({...d,value:d.type==="fire"?0:d.value/2}));return Object.assign(entries,{amount:4});}};
  const result=estimateDamage(actor,rolls);
  assert.equal(result.raw,23);assert.equal(result.damage,4);assert.equal(result.type,"cold");assert.equal(result.method,"system");
  assert.equal(estimateDamage({calculateDamage:()=>false},rolls).damage,0);
  assert.equal(estimateDamage({},rolls).damage,23);
  assert.equal(estimateDamage({},[{total:12,options:{type:"healing"}}]).damage,0);
});
test("natural one always misses, critical hits bypass AC",()=>{
  assert.equal(hitFromRoll({total:30,isFumble:true},16),false);
  assert.equal(hitFromRoll({total:5,isCritical:true},16),true);
  assert.equal(hitFromRoll({total:15},16),false);
});
