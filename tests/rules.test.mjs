import test from "node:test";
import assert from "node:assert/strict";
import {PROFILES,TYPE_NAMES,profileFor,weighted,groupedParts} from "../scripts/anatomy.mjs";
import {DEFAULTS,LIBRARY,score,eligible,propose,upgradeTier,libraryWith} from "../scripts/rules.mjs";

test("all 14 creature types have distinct profiles and valid zones",()=>{
  assert.equal(Object.keys(PROFILES).length,14);
  for(const [key,p] of Object.entries(PROFILES)){
    assert.equal(p.name,TYPE_NAMES[key]);assert.ok(p.parts.length>2);
    assert.equal(new Set(p.parts.map(x=>x.id)).size,p.parts.length);
    for(const x of p.parts){assert.ok(x.penalty>=0);assert.ok(x.weight>=0);assert.ok(x.shape||Number.isFinite(x.x));}
  }
  assert.ok(PROFILES.dragon.parts.some(x=>x.group==="wing"));
  assert.ok(PROFILES.ooze.parts.some(x=>x.group==="core"));
});
test("actor type and manual profile override",()=>{
  const actor={system:{details:{type:{value:"dragon"}}},getFlag:()=>null};
  assert.equal(profileFor(actor).id,"dragon");
  actor.getFlag=()=>({template:"ooze",material:"energy",parts:[{id:"a",name:"Ядро",group:"core",penalty:4}]});
  assert.equal(profileFor(actor).id,"ooze");
  assert.equal(profileFor(actor).parts[0].id,"a");
});
test("combined wound score and area downgrade",()=>{
  assert.deepEqual(score({damage:18,maxHP:100,margin:7}),{pct:18,precision:1,power:2,points:3,tier:1});
  assert.equal(score({damage:35,maxHP:100,margin:10}).tier,3);
  assert.equal(score({damage:35,maxHP:100,margin:10,area:true}).tier,2);
  assert.equal(score({damage:10,maxHP:100,margin:5,area:true}).tier,1);
  assert.equal(score({damage:0,maxHP:100,margin:25,critical:true}).tier,0);
  assert.equal(score({damage:90,maxHP:100,margin:25,hit:false}).tier,0);
  assert.equal(score({damage:90,maxHP:100,margin:25,maxHP:0}).tier,0);
});
test("wound filter, choice, custom and anatomy",()=>{
  const part=PROFILES.humanoid.parts.find(p=>p.id==="right-leg");
  const found=eligible({library:LIBRARY,part,material:"organic",type:"slashing",tier:2,intent:"mobility"});
  assert.ok(found.length>=2);assert.ok(found.every(w=>w.tier===2&&w.intent==="mobility"));
  assert.equal(eligible({library:LIBRARY,part,material:"undead",type:"slashing",tier:2,intent:"bleed"}).length,0);
  assert.equal(eligible({library:LIBRARY,part,material:"organic",type:"psychic",tier:2}).length,0);
  const custom={id:"custom",name:"Crystal crack",groups:["core"],types:["force"],materials:["energy"],tier:2,intent:"suppress",weight:100};
  assert.deepEqual(eligible({library:libraryWith([custom]),part:{...part,inherit:false,wounds:["custom"]},material:"organic",type:"force",tier:2}),[custom]);
  assert.equal(weighted([{weight:0},{id:"y",weight:3}],()=>0).id,"y");
  assert.equal(weighted([{weight:0}]),null);
});
test("severity accumulation, no stacking weaker wounds, chain priority",()=>{
  assert.equal(upgradeTier(1,1),2);assert.equal(upgradeTier(2,2),3);assert.equal(upgradeTier(3,1),3);assert.equal(upgradeTier(1,1,false),1);
  const part=PROFILES.humanoid.parts.find(p=>p.id==="right-leg");
  const old=LIBRARY.find(w=>w.id==="balance-slashing-1");
  const result=propose({library:LIBRARY,part,material:"organic",type:"slashing",tier:1,intent:"mobility",existing:old,rules:DEFAULTS,rng:()=>0});
  assert.equal(result.tier,2);assert.equal(result.chosen.id,old.next);
  assert.equal(propose({library:LIBRARY,part,material:"organic",type:"slashing",tier:1,intent:"mobility",existing:{tier:2}}).unchanged,true);
});
test("library identifiers are unique and progression links resolve",()=>{
  const ids=new Set(LIBRARY.map(w=>w.id));assert.equal(ids.size,LIBRARY.length);assert.ok(LIBRARY.length>100);
  for(const w of LIBRARY)if(w.next)assert.ok(ids.has(w.next),w.next);
});

test("limbs have separately targetable hands, knees and feet and manticore has wings and stinger",()=>{
  for(const id of ["humanoid","giant","undead","construct","celestial","fiend"]){
    const parts=PROFILES[id].parts;
    for(const g of ["hand","knee","foot"])assert.equal(parts.filter(p=>p.group===g).length,2,id+" "+g);
  }
  const monster=PROFILES.monstrosity.parts;
  assert.equal(monster.filter(p=>p.group==="wing").length,2);
  assert.ok(monster.some(p=>p.id==="stinger"));
  assert.equal(monster.length,19);
  assert.ok(groupedParts(monster).some(g=>g.id==="lower"&&g.parts.length===6));
  for(const group of ["knee","foot","paw"])assert.ok(eligible({library:LIBRARY,part:{id:"test",group},material:"organic",type:"bludgeoning",tier:2}).length);
});
