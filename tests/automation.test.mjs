import test from "node:test";
import assert from "node:assert/strict";
import {PROFILES,profileFor} from "../scripts/anatomy.mjs";
import {LIBRARY} from "../scripts/rules.mjs";
import {preset,makeRuntime,makeDeadline,expired,classifyActivity,matchesZone,rollPlan,blockedBy,applyImmediate,skippedWoundConditions,registerAutomation} from "../scripts/automation.mjs";
const ID="combatmoduleddm";
const profile=PROFILES.humanoid,dragon=PROFILES.dragon;
const actor={uuid:"Actor.x",name:"Hero",system:{attributes:{movement:{walk:30,fly:0},hp:{value:40}},traits:{ci:{value:new Set()}},details:{type:{value:"humanoid"}}},items:[],effects:[],statuses:new Set(),isOwner:true,getFlag:()=>undefined};
const combatants=[{id:"a",actor:{uuid:"Actor.other"}},{id:"b",actor}];
const env=(round=1,turn=0)=>({combat:{id:"combat",started:true,round,turn,turns:combatants},worldTime:0});
function record(group,intent,tier,partId=group,clock=env()){
  const automation=preset(group,intent,tier);
  return {id:"w-"+partId,data:{id:"w-"+partId,name:partId,group,intent,tier,partId,automation,runtime:makeRuntime(actor,automation,clock),stabilized:false}};
}
const ctx=(kind,activity=null,skill=null)=>({kind,activity,skill,actor,profile});
test("every stock wound uses a defined automation preset and retains typed mechanics",()=>{
  for(const w of LIBRARY){
    assert.equal(w.automationMode,"category");
    const a=preset(w.groups[0],w.intent,w.tier);
    assert.ok(a.rolls.length||a.blocks.length||a.immediate.length||a.bleed||w.changes.length,w.id);
    assert.ok(a.rolls.every(r=>r.when&&r.test&&r.scope));
  }
});
test("turn durations expire at the correct start/end of the injured actor's NEXT turn",()=>{
  const start=makeDeadline(actor,"nextStart",env(1,0)),end=makeDeadline(actor,"nextEnd",env(1,0));
  assert.equal(start.round,1);assert.equal(expired(start,env(1,0)),false);
  assert.equal(expired(start,env(1,1)),true);assert.equal(expired(end,env(1,1)),false);
  assert.equal(expired(end,env(2,0)),true);
  const ownTurn=makeDeadline(actor,"nextEnd",env(1,1));
  assert.equal(ownTurn.round,2);assert.equal(expired(ownTurn,env(2,1)),false);
  assert.equal(expired(ownTurn,env(3,0)),true);
  assert.equal(expired(makeDeadline(actor,"nextStart",{combat:null,worldTime:40}),{combat:null,worldTime:45}),false);
  assert.equal(expired(makeDeadline(actor,"nextStart",{combat:null,worldTime:40}),{combat:null,worldTime:46}),true);
});
test("vision and concussion distinguish perception, attacks, reactions and one-shot use",()=>{
  const eye=record("eyes","vision",1);
  assert.equal(rollPlan([eye],ctx("skill",null,"prc"),null,env()).disadvantage,true);
  assert.equal(rollPlan([eye],ctx("skill",null,"ath"),null,env()).disadvantage,false);
  const first=rollPlan([eye],ctx("attack"),null,env());
  assert.equal(first.disadvantage,true);assert.equal(first.consume.length,1);
  eye.data.runtime.spent.push(first.consume[0].key);
  assert.equal(rollPlan([eye],ctx("attack"),null,env()).disadvantage,false);
  assert.equal(rollPlan([eye],ctx("skill",null,"prc"),null,env()).disadvantage,true);
  const head=record("head","disorient",1);
  assert.ok(blockedBy([head],ctx("attack",{reaction:true}),null,env(1,0)));
  assert.equal(blockedBy([head],ctx("attack",{reaction:true}),null,env(1,1)),null);
});
test("concentration penalties are specific to concentration, not every saving throw",()=>{
  const wound=record("body","concentration",3);
  assert.ok(wound.data.automation.immediate.some(x=>x.kind==="endConcentration"));
  assert.equal(rollPlan([wound],ctx("concentration"),null,env()).disadvantage,true);
  assert.equal(rollPlan([wound],ctx("other"),null,env()).disadvantage,false);
});
test("blindness immunity suppresses only linked severe vision penalties, including existing wounds",()=>{
  const target={...actor,system:{...actor.system,traits:{ci:{value:new Set(["blinded"])}}}};
  const c=(kind,skill)=>({...ctx(kind,null,skill),actor:target});
  const eye=record("eyes","vision",3);
  const legacy=structuredClone(eye);
  for(const r of legacy.data.automation.rolls)delete r.blockedByImmunity;
  for(const wound of [eye,legacy]){
    assert.equal(rollPlan([wound],ctx("attack"),null,env()).disadvantage,true);
    assert.equal(rollPlan([wound],ctx("skill",null,"prc"),null,env()).disadvantage,true);
    assert.equal(rollPlan([wound],c("attack"),null,env()).disadvantage,false);
    assert.equal(rollPlan([wound],c("skill","prc"),null,env()).disadvantage,false);
  }
  const mild=record("eyes","vision",1), medium=record("eyes","vision",2);
  assert.equal(rollPlan([mild],c("attack"),null,env()).consume.length,1);
  assert.equal(rollPlan([medium],c("skill","prc"),null,env()).disadvantage,true);
  const independent=record("head","disorient",1);
  assert.equal(rollPlan([eye,independent],c("skill","prc"),null,env()).disadvantage,true);
});
test("tested condition immunity skips the status but not independent mobility penalties",async()=>{
  const calls=[];
  const target={...actor,system:{...actor.system,traits:{ci:{value:new Set(["blinded","prone"])}}},
    toggleStatusEffect:async(...v)=>calls.push(v),createEmbeddedDocuments:async(t,docs)=>calls.push(...docs)};
  const eye=record("eyes","vision",3), knee=record("knee","mobility",3);
  const apply=(a,r)=>applyImmediate(a,{id:r.id,getFlag:()=>r.data},profile);
  await apply(target,eye);await apply(target,knee);
  assert.deepEqual(calls,[]);
  assert.deepEqual(skippedWoundConditions(target,eye.data.automation),["blinded"]);
  assert.deepEqual(skippedWoundConditions(target,knee.data.automation),["prone"]);
  assert.deepEqual(skippedWoundConditions(actor,eye.data.automation),[]);
  const dash={...ctx("other",{dash:true}),actor:target};
  assert.equal(blockedBy([knee],dash,null,env()),knee.data);
  const changes=LIBRARY.find(w=>w.tier===3&&w.groups.includes("knee")&&w.intent==="mobility"&&w.changes.length)?.changes;
  assert.ok(changes?.some(c=>c.key==="system.attributes.movement.walk"));
  await apply({...target,system:actor.system},eye);
  assert.deepEqual(calls.map(c=>c.statuses),[["blinded"]]);
});
test("explicit activity links distinguish right and left; unrelated abilities are not blocked",()=>{
  const a={...actor,getFlag:(ns,k)=>k==="actionBindings"?{"sword:atk":["right-hand"],"off:atk":["left-hand"]}:undefined};
  const sword=classifyActivity({id:"atk",type:"attack",item:{id:"sword",type:"weapon"}},a,profile);
  const off=classifyActivity({id:"atk",type:"attack",item:{id:"off",type:"weapon"}},a,profile);
  const wound=record("arm","weaken",3,"right-arm");
  assert.ok(matchesZone(wound.data,sword,profile));
  assert.ok(!matchesZone(wound.data,off,profile));
  assert.ok(blockedBy([wound],ctx("attack",sword),null,env()));
  assert.equal(blockedBy([wound],ctx("attack",off),null,env()),null);
  const claw=classifyActivity({id:"claw",name:"Claw",type:"attack",item:{id:"claw",type:"weapon"}},a,dragon);
  assert.ok(claw.groups.includes("paw"));
  const jaw=record("jaw","suppress",3,"jaw");
  const vocal=classifyActivity({name:"Spell",type:"save",item:{type:"spell",system:{properties:new Set(["vocal"])}}},a,dragon);
  assert.ok(blockedBy([jaw],{...ctx("other",vocal),profile:dragon},null,env()));
});
test("medium attack penalties apply to bound attacks and do not stack duplicates",()=>{
  const a={...actor,getFlag:()=>({"sword:atk":["right-hand"]})};
  const act=classifyActivity({id:"atk",type:"attack",item:{id:"sword",type:"weapon"}},a,profile);
  const r=record("arm","weaken",2,"right-arm"),h=record("hand","disarm",2,"right-hand");
  const plan=rollPlan([r,h],ctx("attack",act),null,env());
  assert.deepEqual({bonus:plan.bonus,disadvantage:plan.disadvantage},{bonus:-2,disadvantage:true});
  r.data.runtime.spent.push(plan.consume[0].key);
  assert.deepEqual(rollPlan([r,h],ctx("attack",act),null,env()).bonus,-2);
  assert.equal(rollPlan([r,h],ctx("attack",act),null,env()).disadvantage,false);
});
test("dash penalties apply to the appropriate movement type",()=>{
  const dash=classifyActivity({type:"utility",name:"Рывок",item:{name:"Рывок"}},actor,profile);
  assert.ok(dash.dash);
  assert.ok(blockedBy([record("knee","mobility",3)],ctx("other",dash),null,env()));
  assert.equal(blockedBy([record("wing","mobility",1)],ctx("other",dash),null,env()),null);
  const flying={...actor,system:{attributes:{movement:{fly:60,walk:0}}}};
  assert.ok(blockedBy([record("wing","mobility",1)],{...ctx("other",dash),actor:flying},null,env()));
});
test("immediate conditions respect immunity; disarm never deletes inventory",async()=>{
  const calls=[];
  const sword={id:"sword",type:"weapon",name:"Sword",system:{equipped:true},async update(v){calls.push(v);}};
  const a={...actor,items:[sword],endConcentration:async()=>calls.push("concentration"),toggleStatusEffect:async(id,o)=>calls.push([id,o]),createEmbeddedDocuments:async(t,docs)=>{calls.push(...docs);},getFlag:()=>({"sword:*":["right-hand"]})};
  const effect=r=>({id:r.id,getFlag:()=>r.data});
  await applyImmediate(a,effect(record("knee","mobility",2)),profile);
  await applyImmediate(a,effect(record("body","concentration",3)),profile);
  await applyImmediate(a,effect(record("hand","disarm",2,"right-hand")),profile);
  await applyImmediate(a,effect(record("head","disorient",3)),profile);
  assert.deepEqual(calls.slice(0,3),[["prone",{active:true}],"concentration",{"system.equipped":false}]);
  assert.equal(calls[3].description,"");assert.deepEqual(calls[3].statuses,["stunned","incapacitated"]);
  const before=calls.length;
  a.system={traits:{ci:{value:new Set(["prone","stunned"])}}};
  await applyImmediate(a,effect(record("knee","mobility",2)),profile);
  await applyImmediate(a,effect(record("head","disorient",3)),profile);
  assert.equal(calls.length,before);
});
test("integration: native roll penalties, final mode, consume only after roll, disable and heal",async()=>{
  const hooks=new Map();
  globalThis.Hooks={on:(key,fn)=>hooks.set(key,fn)};
  globalThis.game={combat:env().combat,time:{worldTime:0},user:{isGM:true}};
  globalThis.ui={notifications:{warn:()=>{}}};
  registerAutomation({profileFor,resolve:()=>null,primaryGM:()=>true});
  const a={...actor,effects:[]};
  const eye=record("eyes","vision",1);
  const effect={id:eye.id,disabled:false,getFlag:()=>eye.data,setFlag:async(ns,k,v)=>{eye.data=v;}};
  a.effects=[effect];
  const build=()=>({subject:{actor:a,name:"Sword",type:"attack",item:{type:"weapon"}},hookNames:["attack","d20Test"],rolls:[{parts:["5"],options:{}}]});
  let cfg=build();hooks.get("dnd5e.preRollD20Test")(cfg);
  assert.equal(cfg.rolls[0].options.disadvantage,true);
  assert.equal(eye.data.runtime.spent.length,0);
  const multi=build();multi.rolls.push({parts:["5"],options:{}});
  hooks.get("dnd5e.preRollD20Test")(multi);
  assert.equal(multi.rolls[0].options.disadvantage,true);
  assert.equal(multi.rolls[1].options.disadvantage,undefined);
  // Closing a prompt never consumes the pending effect.
  cfg=build();hooks.get("dnd5e.preRollD20Test")(cfg);
  const opts={...cfg.rolls[0].options,advantageMode:0};let rebuilt=0;
  const roll={options:opts,configureModifiers(){rebuilt++;}};
  hooks.get("dnd5e.postD20TestRollConfiguration")([roll],cfg,{configure:true});
  assert.equal(roll.options.advantageMode,-1);assert.equal(rebuilt,1);
  await hooks.get("dnd5e.rollAttack")([roll],{subject:{actor:a}});
  assert.equal(eye.data.runtime.spent.length,1);
  cfg=build();hooks.get("dnd5e.preRollD20Test")(cfg);assert.equal(cfg.rolls[0].options.disadvantage,undefined);
  const medium=record("eyes","vision",2);eye.data=medium.data;
  cfg=build();hooks.get("dnd5e.preRollD20Test")(cfg);
  const adv={options:{...cfg.rolls[0].options,advantageMode:1},configureModifiers(){}};
  hooks.get("dnd5e.postD20TestRollConfiguration")([adv],cfg,{configure:true});
  assert.equal(adv.options.advantageMode,0);
  eye.data=record("eyes","vision",3).data;
  a.system={...actor.system,traits:{ci:{value:new Set()}}};
  const perception=()=>({subject:a,hookNames:["skill","d20Test"],skill:"prc",rolls:[{parts:["2"],options:{}}]});
  for(const make of [build,perception]){
    a.system.traits.ci.value.clear();
    const normal=make();hooks.get("dnd5e.preRollD20Test")(normal);
    assert.equal(normal.rolls[0].options.disadvantage,true);
    a.system.traits.ci.value.add("blinded");
    const immune=make();hooks.get("dnd5e.preRollD20Test")(immune);
    assert.equal(immune.rolls[0].options.disadvantage,undefined);
  }
  a.system.traits.ci.value.clear();
  effect.disabled=true;cfg=build();hooks.get("dnd5e.preRollD20Test")(cfg);assert.equal(cfg.rolls[0].options.disadvantage,undefined);
});
test("integration: automatic bleeding once per turn, stabilization, timed status cleanup",async()=>{
  const hooks=new Map();
  globalThis.Hooks={on:(key,fn)=>hooks.set(key,fn)};
  globalThis.game={combat:null,time:{worldTime:0},user:{isGM:true},actors:[]};
  let damage=0,deleted=[];
  globalThis.Roll=class{async evaluate(){return {total:3}}};
  const blood=record("body","bleed",2);
  const e={id:blood.id,getFlag:(ns,k)=>k==="wound"?blood.data:undefined,setFlag:async(ns,k,v)=>{blood.data=v}};
  const a={...actor,effects:[e],applyDamage:async n=>{damage+=n},deleteEmbeddedDocuments:async(t,ids)=>{deleted.push(...ids);a.effects=a.effects.filter(x=>!ids.includes(x.id));}};
  const c={id:"combat",round:1,turn:0,started:true,turns:[{id:"b",actor:a}],combatant:{id:"b",actor:a}};
  globalThis.game.combat=c;
  registerAutomation({profileFor,resolve:()=>null,primaryGM:()=>true});
  await hooks.get("updateCombat")(c,{turn:0});
  await hooks.get("updateCombat")(c,{turn:0});
  assert.equal(damage,3);
  c.round=2;await hooks.get("updateCombat")(c,{round:2});assert.equal(damage,6);
  blood.data.stabilized=true;c.round=3;await hooks.get("updateCombat")(c,{round:3});assert.equal(damage,6);
  const wound=record("head","disorient",3,"head",{combat:c,worldTime:0});
  const parent={id:wound.id,getFlag:(ns,k)=>k==="wound"?wound.data:undefined};
  const child={id:"status",getFlag:(ns,k)=>k==="woundCondition"?{parentId:parent.id,deadline:wound.data.runtime.deadlines.nextEnd}:undefined};
  a.effects.push(parent,child);
  c.round=4;await hooks.get("updateCombat")(c,{round:4});assert.equal(deleted.length,0);
  c.round=5;await hooks.get("updateCombat")(c,{round:5});assert.deepEqual(deleted,["status"]);
});
