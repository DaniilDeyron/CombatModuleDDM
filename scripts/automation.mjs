/**
 * Mechanical effects of wounds for Foundry 13 / dnd5e 5.x.
 * No chat messages or text parsing of wound descriptions. Activity links are
 * explicit when the system cannot identify anatomy from an item's metadata.
 */
import {zoneStatus} from "./anatomy.mjs";
const ID="combatmoduleddm";
const arr=value=>Array.from(value??[]);
const flag=e=>e?.getFlag?.(ID,"wound");
const normalize=s=>String(s??"").toLowerCase().replace(/ё/g,"е");
const isActive=e=>!e.disabled&&!e.isSuppressed&&e.active!==false;
export const activeWounds=actor=>arr(actor?.effects).filter(e=>isActive(e)&&flag(e));
const statusSet=actor=>new Set(arr(actor?.statuses));
const hasStatus=(actor,id)=>statusSet(actor).has(id);
const immune=(actor,id)=>arr(actor?.system?.traits?.ci?.value).includes(id);
const actorOf=subject=>subject?.actor??subject;
export const bindingsFor=actor=>actor?.getFlag?.(ID,"actionBindings")??{};
const values=collection=>arr(collection?.values?.()??collection);

/** Rules are attached to each catalog record (including optional custom presets). */
export function preset(group,intent,tier){
  const rolls=[], blocks=[], immediate=[];
  const roll=(test,scope,mode,when="persistent")=>rolls.push({key:"r"+rolls.length,test,scope,mode,when});
  const block=(kind,scope,when="persistent")=>blocks.push({kind,scope,when});
  const now=(kind,value)=>immediate.push({kind,value});
  const zone=group==="body"||group==="spine"?"physical":"zone";
  switch(intent){
    case "disorient":
      roll("skill","perception","disadvantage");
      if(tier===1)block("reaction","all","nextStart");
      if(tier===2)roll("attack","all","disadvantage","once");
      if(tier===3){now("status",{id:"stunned",when:"nextEnd"});block("action","all","nextEnd");blocks.at(-1).condition="stunned";}
      break;
    case "vision":
      roll("skill","perception","disadvantage");
      roll("attack","all","disadvantage",tier===1?"once":"persistent");
      if(tier===3){
        now("status",{id:"blinded",when:"nextEnd"});
        for(const penalty of rolls)penalty.blockedByImmunity="blinded";
      }
      break;
    case "concentration":
      roll("concentration","all","disadvantage",tier===1?"once":"persistent");
      if(tier===3)now("endConcentration");
      break;
    case "weaken":
      if(tier===1)roll("attack",zone,-2,"once");
      if(tier===2){roll("attack",zone,"disadvantage","once");roll("attack",zone,-2);}
      if(tier===3){
        if(zone==="physical")roll("attack",zone,"disadvantage");
        else block("attack",zone);
      }
      break;
    case "disarm":
      if(tier===1)roll("skill","grip","disadvantage","once");
      if(tier===2){now("disarm");roll("attack","zone",-2);}
      if(tier===3){now("disarm");block("activity","zone");}
      break;
    case "suppress":
      if(group==="jaw"){
        if(tier===1)roll("attack","bite",-2,"once");
        if(tier===2){block("activity","bite","nextEnd");roll("attack","bite","disadvantage");}
        if(tier===3)block("activity","zone");
      }else{
        if(tier===1)block("reaction","zone","nextStart");
        if(tier===2){block("activity","zone","nextEnd");roll("attack","zone",-2);}
        if(tier===3)block("activity","zone");
      }
      break;
    case "mobility":
      if(group==="tail"){
        roll("skill","acrobatics","disadvantage",tier===1?"once":"persistent");
        if(tier===2)block("dash","all","nextEnd");
        if(tier===3){now("prone");block("dash","all");}
      }else if(group==="wing"){
        if(tier===1)block("dash","flight","nextStart");
        if(tier>=2)now("flight",tier);
      }else{
        if(tier===1)block("dash","all","nextStart");
        if(tier>=2)now("prone");
        if(tier===3)block("dash","all");
      }
      break;
    case "bleed":return {rolls,blocks,immediate,bleed:["1d4","1d6","2d4"][tier-1]};
  }
  return {rolls,blocks,immediate};
}

function combatantsOf(combat){return arr(combat?.turns??combat?.combatants);}
function findCombatant(combat,actor){
  return combatantsOf(combat).find(c=>c.actor?.uuid===actor?.uuid);
}
const clock=()=>({combat:globalThis.game?.combat??null,worldTime:Number(globalThis.game?.time?.worldTime??0)});
export function makeDeadline(actor,when,{combat,worldTime}=clock()){
  const c=combat?.started&&findCombatant(combat,actor);
  if(!c)return {worldTime:worldTime+(when==="nextEnd"?12:6)};
  const i=combatantsOf(combat).findIndex(x=>x.id===c.id);
  // "Next turn" is the next start of this combatant, not the remainder of its current turn.
  const round=Number(combat.round)+(Number(combat.turn)>=i?1:0);
  return {combatId:combat.id,combatantId:c.id,round,edge:when==="nextEnd"?"end":"start",worldTime:worldTime+12};
}
export function expired(deadline,{combat,worldTime}=clock()){
  if(!deadline)return true;
  if(!deadline.combatId)return worldTime>=deadline.worldTime;
  if(!combat?.started||combat.id!==deadline.combatId)return true;
  const i=combatantsOf(combat).findIndex(c=>c.id===deadline.combatantId);
  if(i<0)return true;
  return Number(combat.round)>deadline.round||
    (Number(combat.round)===deadline.round&&(deadline.edge==="end"?Number(combat.turn)>i:Number(combat.turn)>=i));
}
export function makeRuntime(actor,spec,env=clock()){
  const deadlines={};
  for(const r of [...spec.rolls,...spec.blocks,...spec.immediate.filter(x=>x.kind==="status").map(x=>x.value)]){
    if(r.when==="nextStart"||r.when==="nextEnd")deadlines[r.when]??=makeDeadline(actor,r.when,env);
  }
  return {spent:[],deadlines};
}
function enabledWhen(data,rule,env){
  if(rule.when==="persistent")return true;
  if(rule.when==="once")return !!data.runtime&&!data.runtime.spent?.includes(rule.key);
  return !!data.runtime&&!expired(data.runtime.deadlines?.[rule.when],env);
}
function specOf(data,resolve){
  // Stored automation is the source of truth for new effects. For older wounds,
  // only explicitly recognized catalog records get persistent mechanics.
  if(data.automation)return data.automation;
  const def=resolve?.(data);
  if(!def||def.automationMode==="none")return null;
  return preset(data.group??def.groups[0],def.intent,data.tier);
}
function rollImmunity(rule,data,spec){
  if(rule.blockedByImmunity)return rule.blockedByImmunity;
  // v0.4.0 already stored this preset on the wound. Honor the link on
  // existing wounds without rewriting effects or replaying the status.
  if(data.intent==="vision"&&data.tier===3&&rule.mode==="disadvantage"&&
    (rule.test==="attack"&&rule.scope==="all"||rule.test==="skill"&&rule.scope==="perception")&&
    spec.immediate?.some(a=>a.kind==="status"&&a.value?.id==="blinded"))return "blinded";
  return null;
}
export function skippedWoundConditions(actor,spec){
  const ids=(spec?.immediate??[]).map(a=>a.kind==="prone"?"prone":a.kind==="status"?a.value?.id:null);
  return [...new Set(ids.filter(id=>id&&immune(actor,id)))];
}

/** Prefer precise actor-level links. The fallback recognizes obvious named
 * monster attacks without guessing which hand is holding a weapon. */
export function classifyActivity(activity,actor,profile){
  if(!activity)return {ids:[],groups:[],physical:false,bite:false,dash:false,reaction:false,explicit:false};
  const item=activity.item??activity.parent;
  const name=normalize((activity.name??"")+" "+(item?.name??""));
  const saved=bindingsFor(actor);
  const key=(item?.id??"")+":"+(activity.id??"");
  const itemKey=(item?.id??"")+":*";
  const exact=Array.isArray(saved[key])?saved[key]:Array.isArray(saved[itemKey])?saved[itemKey]:null;
  const parts=profile?.parts??[];
  const groups=new Set(), ids=new Set();
  const add=group=>groups.add(group);
  let bite=/\b(bite|maw)\b|укус|пасть|челюст/.test(name);
  const breath=/\bbreath\b|дыхани/.test(name);
  if(bite||breath||item?.type==="spell"&&item.system?.properties?.has?.("vocal"))add("jaw");
  if(/\b(tail|stinger|sting)\b|хвост|жал[оа]/.test(name))add("tail");
  if(/\b(wing|wings)\b|крыл/.test(name))add("wing");
  if(/\b(claw|claws|talon|talons|paw|paws)\b|когт|лап[ауы]/.test(name))add("paw");
  if(/\b(tentacle|tentacles|tendril|tendrils)\b|щупальц|отрост/.test(name))add("appendage");
  if(/\b(core)\b|ядр[оа]/.test(name))add("core");
  if(/\b(kick|hoof|hooves|stomp)\b|копыт|пинок/.test(name))add("leg");
  const attackType=activity.attack?.type?.value??activity.attack?.type;
  const physical=item?.type==="weapon"||attackType==="weapon"||["mwak","rwak"].includes(activity.actionType)||item?.type!=="spell"&&groups.size>0;
  // Explicit per-activity assignments override name-based anatomy entirely.
  if(Array.isArray(exact)){
    groups.clear();
    for(const id of exact){ids.add(id);const p=parts.find(x=>x.id===id);if(p)groups.add(p.group);}
    if(!groups.has("jaw"))bite=false;
  }else{
    // Two-handed weapons need both hands; a sole equipped ordinary weapon
    // uses the right hand by default (a configurable game convention).
    if(item?.type==="weapon"&&!groups.size&&item.system?.type?.value!=="natural"){
      if(item.system?.properties?.has?.("two")){
        for(const p of parts.filter(p=>["arm","hand"].includes(p.group)))ids.add(p.id);
      }else{
        const weapons=values(actor?.items).filter(i=>i.type==="weapon"&&i.system?.type?.value!=="natural");
        const equipped=weapons.filter(i=>i.system?.equipped);
        const main=equipped.length===1?equipped[0]:weapons.length===1?weapons[0]:null;
        if(main?.id===item.id&&parts.some(p=>p.id==="right-hand"))ids.add("right-hand");
      }
    }
  }
  const dash=activity.type==="utility"&&/(^|\W)dash($|\W)|рывок/.test(name)||/^(dash|рывок)$/.test(normalize(item?.name))||/^(dash|рывок)$/.test(normalize(activity.name));
  return {ids:[...ids],groups:[...groups],physical,bite,dash,reaction:activity.activation?.type==="reaction",explicit:Array.isArray(exact),attack:activity.type==="attack"||!!activity.attack};
}
export function matchesZone(data,a,profile){
  if(a.ids.includes(data.partId))return true;
  if(data.loss){
    // Never assume a generic claw/kick uses the missing side if another
    // compatible limb is intact. Explicit activity links remain exact.
    if(a.explicit||a.ids.length)return false;
    const group=data.group, related=profile?.parts?.filter(p=>p.group===group)??[];
    return a.groups.includes(group)&&related.length>0&&related.every(p=>zoneStatus(profile,p.id)==="missing"||zoneStatus(profile,p.id)==="removed");
  }
  const part=profile?.parts?.find(p=>p.id===data.partId);
  const group=data.group??part?.group;
  // Linked wrists and arms on the same side are affected by the same task.
  const side=String(data.partId??"").match(/^(left|right)-/)?.[1];
  if(side&&["arm","hand","paw"].includes(group)&&a.ids.some(id=>{
    const p=profile?.parts?.find(x=>x.id===id);
    return id.startsWith(side+"-")&&["arm","hand","paw"].includes(p?.group);
  }))return true;
  if(a.explicit)return false;
  if(a.groups.includes(group))return true;
  return group==="arm"&&a.groups.includes("paw");
}
function scopeMatches(scope,record,context){
  const {kind,skill,activity,profile,actor}=context;
  if(scope==="all")return true;
  if(scope==="perception")return skill==="prc";
  if(scope==="acrobatics")return skill==="acr";
  if(scope==="grip")return ["ath","slt"].includes(skill)||kind==="tool"||kind==="ability"&&["str","dex"].includes(context.ability);
  if(scope==="physical")return activity?.physical;
  if(scope==="bite")return activity?.bite;
  if(scope==="zone")return activity&&matchesZone(record,activity,profile);
  if(scope==="flight"){
    if(activity?.groups.includes("wing"))return true;
    const m=actor?.system?.attributes?.movement??{};
    return Number(m.fly)>0&&!["walk","swim","climb","burrow"].some(k=>Number(m[k])>0);
  }
  return false;
}
export function rollPlan(records,context,resolve,env=clock()){
  const modes=[], consume=[];
  for(const {data,id} of records){
    const spec=specOf(data,resolve);
    if(!spec)continue;
    for(const r of spec.rolls??[]){
      const testMatches=r.test===context.kind||r.test==="skill"&&r.scope==="grip"&&["ability","tool"].includes(context.kind);
      if(!testMatches||!enabledWhen(data,r,env)||!scopeMatches(r.scope,data,context))continue;
      const immunity=rollImmunity(r,data,spec);
      if(immunity&&immune(context.actor,immunity))continue;
      modes.push(r.mode);
      if(r.when==="once")consume.push({effectId:id,key:r.key});
    }
  }
  // Identical wound penalties do not stack endlessly; disadvantage remains a
  // single disadvantage and flat penalties use the worst applicable value.
  return {bonus:Math.min(0,...modes.filter(x=>typeof x==="number")),disadvantage:modes.includes("disadvantage"),consume};
}
export function blockedBy(records,context,resolve,env=clock()){
  for(const {data} of records){
    const spec=specOf(data,resolve);if(!spec)continue;
    for(const r of spec.blocks??[]){
      if(r.condition&&(immune(context.actor,r.condition)||!hasStatus(context.actor,r.condition)))continue;
      if(!enabledWhen(data,r,env)||!scopeMatches(r.scope,data,context))continue;
      const a=context.activity;
      if(r.kind==="action"||r.kind==="activity"&&a||r.kind==="attack"&&a?.attack||r.kind==="reaction"&&a?.reaction||r.kind==="dash"&&a?.dash)return data;
    }
  }
  return null;
}
export function lossRecords(profile){
  return (profile?.parts??[]).filter(p=>zoneStatus(profile,p.id)==="missing").map(p=>({
    id:"loss:"+p.id,data:{loss:true,partId:p.id,partName:p.name,group:p.group,name:"Утрата: "+p.name,
      automation:{rolls:[],blocks:[{kind:"activity",scope:"zone",when:"persistent"}],immediate:[]}}
  }));
}
export function lossMovementChanges(profile){
  const parts=profile.parts.filter(p=>zoneStatus(profile,p.id)!=="removed");
  const missing=p=>zoneStatus(profile,p.id)==="missing";
  const wings=parts.filter(p=>p.group==="wing");
  const changes=[];
  if(wings.some(missing))changes.push({key:"system.attributes.movement.fly",mode:5,value:"0",priority:50});
  const supports=parts.filter(p=>p.group==="leg"||p.group==="arm"&&parts.some(q=>q.parentId===p.id&&q.group==="paw"));
  const impaired=supports.filter(p=>missing(p)||parts.some(q=>missing(q)&&["knee","foot","paw"].includes(q.group)&&ancestorOf(profile,p.id,q.id)));
  if(impaired.length){
    const factor=(supports.length-impaired.length)/supports.length;
    changes.push({key:"system.attributes.movement.walk",mode:factor===0?5:1,value:String(factor),priority:50});
  }
  return changes;
}
function ancestorOf(profile,ancestor,id){
  const seen=new Set();
  for(let p=profile.parts.find(q=>q.id===id);p?.parentId&&!seen.has(p.id);p=profile.parts.find(q=>q.id===p.parentId)){
    if(p.parentId===ancestor)return true;seen.add(p.id);
  }
  return false;
}
const recordsOf=(actor,profile)=>[...activeWounds(actor).map(e=>({id:e.id,data:flag(e)})),...lossRecords(profile)];

/** Apply once at confirmation, never on merely opening a dialog. */
export async function applyImmediate(actor,effect,profile,{notify=()=>{}}={}){
  if(!effect)return;
  const data=flag(effect),spec=data?.automation;
  if(!spec)return;
  for(const action of spec.immediate??[]){
    if(action.kind==="endConcentration"&&typeof actor.endConcentration==="function"){
      await actor.endConcentration();
    }else if(action.kind==="prone"){
      if(!immune(actor,"prone")&&!hasStatus(actor,"prone"))await actor.toggleStatusEffect?.("prone",{active:true});
    }else if(action.kind==="status"){
      const {id,when}=action.value;
      const deadline=data.runtime?.deadlines?.[when];
      if(immune(actor,id)||!deadline)continue;
      const configured=globalThis.CONFIG?.statusEffects?.find(s=>s.id===id);
      const statuses=[id,...arr(configured?.statuses??(id==="stunned"?["incapacitated"]:[]))].filter(x=>!immune(actor,x));
      await actor.createEmbeddedDocuments("ActiveEffect",[{name:id==="stunned"?"Ошеломление":id==="blinded"?"Ослепление":id,img:configured?.img??"icons/svg/daze.svg",statuses,description:"",flags:{[ID]:{woundCondition:{parentId:effect.id,deadline}}}}]);
      if(statuses.includes("incapacitated")&&typeof actor.endConcentration==="function")await actor.endConcentration();
    }else if(action.kind==="disarm"){
      const equipped=values(actor.items).filter(i=>i.system?.equipped===true&&["weapon","equipment"].includes(i.type));
      const matched=equipped.filter(i=>values(i.system?.activities).some(a=>matchesZone(data,classifyActivity(a,actor,profile),profile))||
        matchesZone(data,classifyActivity({id:"*",item:i},actor,profile),profile));
      // The system has no left/right-hand equipment slots. Never unequip a
      // random item or delete it from inventory.
      if(matched.length===1)await matched[0].update({"system.equipped":false});
      else notify("CombatModuleDDM: "+actor.name+" — укажите, какой предмет выпал из повреждённой кисти.");
    }else if(action.kind==="flight"){
      // Elevation is not distance above the ground. Do not move a token or
      // apply guessed fall damage; the reduction of fly speed is already an AE.
      if(arr(actor.getActiveTokens?.()).some(t=>Number(t.document?.elevation)>0)||Number(actor.token?.elevation)>0)
        notify("CombatModuleDDM: "+actor.name+" — проверьте снижение высоты или падение.");
    }
  }
}

function conditionInfo(effect){return effect?.getFlag?.(ID,"woundCondition");}
async function cleanup(actor,env,removed=null){
  const ids=arr(actor?.effects).filter(e=>{
    const c=conditionInfo(e);if(!c)return false;
    return removed===c.parentId||!activeWounds(actor).some(w=>w.id===c.parentId)||expired(c.deadline,env);
  }).map(e=>e.id);
  if(ids.length)await actor.deleteEmbeddedDocuments("ActiveEffect",ids);
}
function contextOf(config,profileFor){
  const subject=config.subject, actor=actorOf(subject), profile=profileFor(actor);
  const hooks=config.hookNames??[];
  const kind=hooks.includes("attack")?"attack":config.isConcentration||hooks.includes("concentration")?"concentration":
    hooks.includes("skill")?"skill":hooks.includes("tool")||hooks.includes("toolCheck")?"tool":hooks.includes("abilityCheck")?"ability":"other";
  return {actor,profile,kind,skill:config.skill,ability:config.ability,activity:kind==="attack"?classifyActivity(subject,actor,profile):null};
}
function notifyBlock(data){globalThis.ui?.notifications?.warn("CombatModuleDDM: действие недоступно — "+data.name+".");}
const consumed=new WeakSet();
async function consumeRolls(rolls,actor){
  if(!actor||!actor.isOwner&&!globalThis.game?.user?.isGM)return;
  const byEffect=new Map();
  for(const roll of rolls??[]){
    if(!roll||roll._evaluated===false||consumed.has(roll))continue;
    consumed.add(roll);
    for(const c of roll.options?.ddmWoundConsume??[]){
      const keys=byEffect.get(c.effectId)??new Set();keys.add(c.key);byEffect.set(c.effectId,keys);
    }
  }
  for(const [id,keys] of byEffect){
    const e=actor.effects?.get?.(id)??arr(actor.effects).find(x=>x.id===id);
    const data=flag(e);if(!data?.runtime)continue;
    await e.setFlag(ID,"wound",{...data,runtime:{...data.runtime,spent:[...new Set([...(data.runtime.spent??[]),...keys])]}});
  }
}
async function bleedAtTurn(actor,key,resolve){
  if(!actor||!Number(actor.system?.attributes?.hp?.value)||hasStatus(actor,"dead"))return;
  for(const e of activeWounds(actor)){
    const data=flag(e),spec=specOf(data,resolve);
    if(!spec?.bleed||data.stabilized||data.runtime?.lastBleedTurn===key||data.runtime?.bleedTicks?.includes(key))continue;
    // Persist the tick marker before applying damage. Multiple GM clients and
    // repeated updates of the same turn must not apply the damage twice.
    const runtime={...(data.runtime??{spent:[],deadlines:{}}),lastBleedTurn:key,bleedTicks:[...(data.runtime?.bleedTicks??[]),key].slice(-60)};
    await e.setFlag(ID,"wound",{...data,runtime});
    const roll=await new Roll(spec.bleed).evaluate({allowInteractive:false});
    if(Number.isFinite(roll.total)&&roll.total>0)await actor.applyDamage(roll.total,{ignore:true});
  }
}

/** Register against the native 5.2.0 hook sequence; no wrappers or Midi-QOL dependency. */
export function registerAutomation({profileFor,resolve,primaryGM,enabled=()=>true}){
  const safeAsync=fn=>Promise.resolve().then(fn).catch(err=>console.error(ID,"wound automation",err));
  const configs=new WeakSet();
  Hooks.on("dnd5e.preRollD20Test",(config)=>{
    if(!enabled()||configs.has(config))return;
    configs.add(config);
    const ctx=contextOf(config,profileFor), records=recordsOf(ctx.actor,ctx.profile);
    if(!records.length)return;
    if(ctx.kind==="attack"){
      const blocked=blockedBy(records,ctx,resolve);
      if(blocked){notifyBlock(blocked);return false;}
    }
    let pending=records;
    for(const r of config.rolls??[]){
      const plan=rollPlan(pending,ctx,resolve);
      if(plan.consume.length){
        // Several attack rolls can share one process. A "next roll" penalty
        // applies to the first compatible roll, not to every attack in it.
        pending=pending.map(rec=>{
          const keys=plan.consume.filter(c=>c.effectId===rec.id).map(c=>c.key);
          if(!keys.length)return rec;
          return {...rec,data:{...rec.data,runtime:{...rec.data.runtime,spent:[...(rec.data.runtime?.spent??[]),...keys]}}};
        });
      }
      r.options??={};
      if(plan.bonus){r.parts??=[];r.parts.push(String(plan.bonus));}
      if(plan.disadvantage){
        r.options.ddmWoundDisadvantage=true;
        r.options.ddmWoundBaseAdvantage=!!(r.options.advantage||config.advantage);
        r.options.disadvantage=true;
      }
      if(plan.consume.length)r.options.ddmWoundConsume=plan.consume;
    }
  });
  Hooks.on("dnd5e.postD20TestRollConfiguration",(rolls,config,dialog)=>{
    if(!enabled())return;
    for(const roll of rolls??[]){
      const o=roll.options;
      if(!o?.ddmWoundDisadvantage||typeof roll.configureModifiers!=="function")continue;
      // The 5.2 dialog lets the clicked button overwrite advantageMode. A
      // regular click must not erase an injury. An actual advantage cancels it.
      const mode=o.advantageMode;
      let final=mode;
      if(mode===1)final=0;
      else if(mode===0&&dialog?.configure!==false&&!o.ddmWoundBaseAdvantage)final=-1;
      if(final!==mode){o.advantageMode=final;roll.configureModifiers();}
    }
  });
  Hooks.on("dnd5e.preUseActivity",(activity)=>{
    if(!enabled())return;
    const actor=activity.actor,profile=profileFor(actor);
    const record=blockedBy(recordsOf(actor,profile),{actor,profile,activity:classifyActivity(activity,actor,profile)},resolve);
    if(record){notifyBlock(record);return false;}
  });
  const done=(rolls,data)=>safeAsync(()=>consumeRolls(rolls,actorOf(data?.subject)));
  // Attack, skills, tool checks, raw checks and concentration all have native
  // post-evaluation hooks. WeakSet prevents double consumption on overlap.
  for(const name of ["rollAttack","rollSkill","rollToolCheck","rollAbilityCheck","rollSavingThrow","rollConcentration"])Hooks.on("dnd5e."+name,done);
  let queue=Promise.resolve();
  const enqueue=fn=>queue=queue.then(()=>safeAsync(fn));
  Hooks.on("updateCombat",(combat,changes)=>{
    if(!primaryGM()||!enabled()||(!("turn" in changes)&&!("round" in changes)&&!("started" in changes)))return;
    const snapshot={id:combat.id,started:combat.started,round:combat.round,turn:combat.turn,turns:combatantsOf(combat)};
    const actor=combat.combatant?.actor,key=combat.id+":"+snapshot.round+":"+combat.combatant?.id;
    const env={combat:snapshot,worldTime:clock().worldTime};
    return enqueue(async()=>{
      for(const a of new Map(snapshot.turns.filter(c=>c.actor).map(c=>[c.actor.uuid,c.actor])).values())await cleanup(a,env);
      if(snapshot.started&&actor)await bleedAtTurn(actor,key,resolve);
    });
  });
  Hooks.on("deleteCombat",combat=>{
    if(!primaryGM())return;
    return enqueue(async()=>{for(const c of combatantsOf(combat))if(c.actor)await cleanup(c.actor,{combat:null,worldTime:clock().worldTime});});
  });
  Hooks.on("updateWorldTime",()=>{
    if(!primaryGM())return;
    const actors=new Map(values(game.actors).map(a=>[a.uuid,a]));
    for(const token of values(globalThis.canvas?.tokens?.placeables))if(token.actor)actors.set(token.actor.uuid,token.actor);
    return enqueue(async()=>{for(const a of actors.values())await cleanup(a,clock());});
  });
  Hooks.on("deleteActiveEffect",(effect)=>{
    if(!primaryGM()||!flag(effect)||!effect.parent)return;
    return enqueue(()=>cleanup(effect.parent,clock(),effect.id));
  });
  Hooks.on("updateActiveEffect",(effect,changes)=>{
    if(!primaryGM()||!flag(effect)||!effect.parent||!("disabled" in changes)||!effect.disabled)return;
    return enqueue(()=>cleanup(effect.parent,clock(),effect.id));
  });
}
