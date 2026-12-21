import test from "node:test";
import assert from "node:assert/strict";
import {PROFILES,TYPE_NAMES,profileFor,weighted,groupedParts,anatomyFlag,attackableParts,visibleParts,presentParts,zoneStatus,setZoneState,canSetParent} from "../scripts/anatomy.mjs";
import {DEFAULTS,LIBRARY,score,eligible,propose,upgradeTier,libraryWith,goalsFor,ZONE_INTENTS,DAMAGE_TYPES,assignmentIds} from "../scripts/rules.mjs";

import {lossRecords,lossMovementChanges,blockedBy} from "../scripts/automation.mjs";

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
  assert.deepEqual(eligible({library:libraryWith([custom]),part:{id:"custom-core",group:"core",inherit:false,wounds:["custom"]},material:"organic",type:"force",tier:2}),[custom]);
  assert.equal(weighted([{weight:0},{id:"y",weight:3}],()=>0).id,"y");
  assert.equal(weighted([{weight:0}]),null);
});
test("severity accumulation, no stacking weaker wounds, chain priority",()=>{
  assert.equal(upgradeTier(1,1),2);assert.equal(upgradeTier(2,2),3);assert.equal(upgradeTier(3,1),3);assert.equal(upgradeTier(1,1,false),1);
  const part=PROFILES.humanoid.parts.find(p=>p.id==="right-leg");
  const old=LIBRARY.find(w=>w.id==="leg-strain-1");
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
  assert.equal(monster.length,20);
  assert.ok(groupedParts(monster).some(g=>g.id==="lower"&&g.parts.length===6));
  for(const group of ["knee","foot","paw"])assert.ok(eligible({library:LIBRARY,part:{id:"test",group},material:"organic",type:"bludgeoning",tier:2}).length);
});


test("strict zone categories across every damage, material and tier",()=>{
  for(const profile of Object.values(PROFILES))for(const part of profile.parts)
    for(const type of Object.keys(DAMAGE_TYPES))for(let tier=1;tier<=3;tier++){
      const found=eligible({library:LIBRARY,part,material:profile.material,type,tier});
      assert.ok(found.every(w=>ZONE_INTENTS[part.group].includes(w.intent)));
      if(part.group==="eyes")assert.ok(found.every(w=>w.intent==="vision"));
      if(part.group==="knee")assert.ok(found.every(w=>w.intent==="mobility"&&w.changes.every(c=>c.key.endsWith(".walk"))));
      if(part.group==="wing")assert.ok(found.every(w=>w.intent==="mobility"&&w.changes.every(c=>c.key.endsWith(".fly"))));
    }
});
test("goal menu only shows available categories, including restriction for damage type",()=>{
  const get=(group,types=[])=>Object.keys(goalsFor({library:LIBRARY,part:{id:group,group},material:"organic",types}));
  assert.deepEqual(get("eyes"),["vision"]);
  assert.deepEqual(get("knee",["slashing"]),["mobility"]);
  assert.deepEqual(get("wing",["fire"]),["mobility"]);
  assert.deepEqual(get("body",["slashing"]),["concentration","weaken","bleed"]);
  assert.deepEqual(get("body",["bludgeoning"]),["concentration","weaken"]);
  assert.deepEqual(get("eyes",["psychic"]),[]);
});
test("explicit custom assignments cannot bypass anatomical intent restrictions",()=>{
  const invalid={id:"invalid",name:"bad",groups:["any"],types:["any"],materials:["any"],tier:2,intent:"bleed",weight:100};
  const eye={id:"eye",group:"eyes",inherit:false,wounds:["invalid"]};
  const knee={id:"knee",group:"knee",inherit:false,wounds:["invalid"]};
  for(const part of [eye,knee])assert.deepEqual(eligible({library:[invalid],part,material:"organic",type:"slashing",tier:2}),[]);
});
test("iconic anatomical wounds use proper location, severity, and damage types",()=>{
  for(const [name,group,type,tier] of [["Перелом позвоночника","spine","bludgeoning",3],["Сломанная челюсть","jaw","bludgeoning",3],["Порванное крыло","wing","slashing",2]]){
    const part={id:group,group};
    const matches=eligible({library:LIBRARY,part,material:"organic",type,tier});
    assert.ok(matches.some(w=>w.name===name),name);
    assert.ok(!eligible({library:LIBRARY,part,material:"organic",type:"fire",tier}).some(w=>w.name===name));
  }
});
test("library has compatible physical and elemental wounds for all organic profile parts",()=>{
  for(const profile of Object.values(PROFILES).filter(p=>p.material==="organic"))for(const part of profile.parts)
    for(const type of ["bludgeoning","slashing","piercing","fire","cold","lightning","acid","necrotic","radiant","force","thunder"])
      for(let tier=1;tier<=3;tier++)assert.ok(eligible({library:LIBRARY,part,material:"organic",type,tier}).length,profile.id+" "+part.id+" "+type+" "+tier);
});

test("legacy explicitly assigned standard wounds migrate only to allowed categories",()=>{
  const knee={id:"k",group:"knee",inherit:false,wounds:["organic-slashing-knee-2","bleed-slashing-knee-2"]};
  assert.deepEqual(assignmentIds(LIBRARY,knee),["knee-cut-2"]);
  assert.deepEqual(eligible({library:LIBRARY,part:knee,material:"organic",type:"slashing",tier:2}).map(w=>w.id),["knee-cut-2"]);
});

const fresh=(type="humanoid")=>structuredClone(PROFILES[type]);
const actor=(type="humanoid",flag)=>({system:{details:{type:{value:type}}},getFlag:()=>flag});
test("all default penalties are 5–7 and the legacy defaults migrate",()=>{
  for(const p of Object.values(PROFILES))for(const z of p.parts)assert.ok([5,6,7].includes(z.penalty));
  const p=fresh();
  assert.equal(p.parts.find(z=>z.id==="body").penalty,5);
  assert.equal(p.parts.find(z=>z.id==="head").penalty,6);
  assert.equal(p.parts.find(z=>z.id==="eyes").penalty,7);
  const old=actor("humanoid",{template:"humanoid",parts:p.parts.map(z=>({...z,penalty:z.legacyPenalty,parentId:undefined}))});
  const restored=profileFor(old);
  assert.equal(restored.parts.find(z=>z.id==="head").penalty,6);
  assert.equal(restored.parts.find(z=>z.id==="right-hand").penalty,7);
  assert.equal(restored.parts.find(z=>z.id==="right-hand").parentId,"right-arm");
});
test("missing parent hides dependent zones without mutating the template or other creatures",()=>{
  const p=fresh();
  setZoneState(p,"right-arm","missing");
  assert.equal(zoneStatus(p,"right-hand"),"missing");
  for(const list of [visibleParts(p),visibleParts(p,true),attackableParts(p),presentParts(p)]){
    assert.ok(!list.some(z=>["right-arm","right-hand"].includes(z.id)));
    assert.ok(list.some(z=>z.id==="left-arm"));
  }
  assert.ok(visibleParts(p,true,{editor:true}).some(z=>z.id==="right-hand"));
  const saved=profileFor(actor("humanoid",anatomyFlag(p)));
  assert.equal(zoneStatus(saved,"right-hand"),"missing");
  assert.equal(zoneStatus(profileFor(actor()),"right-hand"),"normal");
  setZoneState(saved,"right-hand","missing");
  setZoneState(saved,"right-arm","normal");
  assert.equal(zoneStatus(saved,"right-hand"),"missing");
  setZoneState(saved,"right-hand","normal");
  assert.equal(zoneStatus(saved,"right-hand"),"normal");
});
test("block, hide, delete and cyclic parent checks",()=>{
  const p=fresh("dragon");
  setZoneState(p,"right-hind","blocked");
  assert.equal(zoneStatus(p,"right-hind-paw"),"blocked");
  assert.ok(visibleParts(p).some(z=>z.id==="right-hind-paw"));
  assert.ok(!attackableParts(p).some(z=>z.id==="right-hind-paw"));
  p.parts.find(z=>z.id==="right-hind").hidden=true;
  assert.ok(!visibleParts(p).some(z=>z.id==="right-hind-paw"));
  assert.ok(visibleParts(p,true).some(z=>z.id==="right-hind-paw"));
  setZoneState(p,"right-hind","removed");
  assert.ok(!presentParts(p).some(z=>z.id==="right-hind-paw"));
  assert.equal(canSetParent(p.parts,"right-hind","right-hind-paw"),false);
  assert.equal(canSetParent(p.parts,"right-hind","unknown"),false);
  assert.equal(canSetParent(p.parts,"right-hind",""),true);
});
test("restrict wound categories without enabling impossible injuries",()=>{
  const p=fresh().parts.find(z=>z.id==="right-arm");
  p.intents=["bleed","vision"];
  assert.deepEqual(Object.keys(goalsFor({part:p,material:"organic",types:["slashing"]})),["bleed"]);
  assert.ok(eligible({library:LIBRARY,part:p,material:"organic",type:"slashing",tier:3}).every(w=>w.intent==="bleed"));
  p.intents=[];
  assert.deepEqual(goalsFor({part:p,material:"organic"}),{});
});
test("loss has permanent movement penalties and blocks explicit activities until restored",()=>{
  const p=fresh();
  setZoneState(p,"right-leg","missing");
  setZoneState(p,"right-arm","missing");
  assert.deepEqual(lossMovementChanges(p),[{key:"system.attributes.movement.walk",mode:1,value:"0.5",priority:50}]);
  const a={ids:["right-hand"],groups:["hand"],explicit:true,attack:true};
  assert.ok(blockedBy(lossRecords(p),{profile:p,activity:a}));
  assert.equal(blockedBy(lossRecords(p),{profile:p,activity:{...a,ids:["left-hand"]}}),null);
  setZoneState(p,"right-leg","normal");
  setZoneState(p,"right-arm","normal");
  assert.deepEqual(lossMovementChanges(p),[]);
  assert.equal(blockedBy(lossRecords(p),{profile:p,activity:a}),null);
  const d=fresh("dragon");setZoneState(d,"left-wing","missing");
  assert.deepEqual(lossMovementChanges(d),[{key:"system.attributes.movement.fly",mode:5,value:"0",priority:50}]);
});
