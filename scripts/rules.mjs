import {weighted} from "./anatomy.mjs";
import {LIBRARY,ZONE_INTENTS,zoneIntents} from "./injuries.mjs";
export {LIBRARY,ZONE_INTENTS,zoneIntents};
export const DEFAULTS={precision:[5,10,15],damage:[5,10,20,35],severity:[2,4,6],aim:2,critical:1,areaReduction:1,accumulate:true,days:[1,3,10],medicine:[10,15,20],enabled:true,areaEnabled:true};
export const TIERS=["Без ранения","Лёгкое","Среднее","Тяжёлое"];
export const DAMAGE_TYPES={slashing:"Рубящий",piercing:"Колющий",bludgeoning:"Дробящий",fire:"Огонь",cold:"Холод",lightning:"Электричество",acid:"Кислота",poison:"Яд",necrotic:"Некротический",radiant:"Излучение",force:"Силовое поле",thunder:"Звук",psychic:"Психический",other:"Другой"};
export const INTENTS={any:"Любой эффект",weaken:"Ослабить атаки",disarm:"Нарушить хват",mobility:"Ограничить подвижность",disorient:"Дезориентировать",vision:"Нарушить зрение",concentration:"Нарушить концентрацию",suppress:"Подавить способность",bleed:"Вызвать кровотечение"};
export function score({damage,maxHP,margin,critical=false,hit=true,area=false},rules=DEFAULTS){
  const pct=maxHP>0?100*Math.max(0,damage)/maxHP:0;
  if(!hit||damage<=0||maxHP<=0)return {pct,precision:0,power:0,points:0,tier:0};
  const precision=rules.precision.filter(n=>margin>=n).length;
  const power=rules.damage.filter(n=>pct>=n).length;
  const points=precision+power+(critical&&!area?rules.critical:0);
  let tier=rules.severity.filter(n=>points>=n).length;
  if(area&&tier) tier=Math.max(1,tier-rules.areaReduction);
  return {pct,precision,power,points,tier};
}
export function libraryWith(custom=[]){const map=new Map(LIBRARY.map(w=>[w.id,w])); for(const w of custom)if(w?.id)map.set(w.id,w); return [...map.values()];}
/** Keep explicit links to compatible 0.2 standard wounds usable after catalog replacement. */
export function assignmentIds(library,part){
  if(!part?.wounds?.length)return [];
  const result=new Set(), byId=new Map(library.map(w=>[w.id,w]));
  for(const id of part?.wounds??[]){
    if(byId.has(id)){result.add(id);continue;}
    const old=id.match(/^(organic|solid|undead|amorphous|plant|energy)-(\w+)-(\w+)-([123])$/);
    const special=id.match(/^(bleed|grip)-(\w+)-(\w+)-([123])$/);
    const balance=id.match(/^balance-(\w+)-([123])$/);
    let material,type,group,tier,intent;
    if(old){[,material,type,group,tier]=old;intent=zoneIntents({group})[0];}
    else if(special){[,intent,type,group,tier]=special;material="organic";if(intent==="grip")intent="disarm";}
    else if(balance){[,type,tier]=balance;material="organic";group="leg";intent="mobility";}
    else continue;
    // Removed categories (e.g. bleeding knees) are deliberately not migrated.
    if(!zoneIntents(part).includes(intent)||!zoneIntents({group}).includes(intent))continue;
    const matching=library.find(w=>w.tier===Number(tier)&&w.intent===intent&&w.groups.includes(group)&&w.materials.includes(material)&&(w.types.includes(type)||w.types.includes("any")));
    if(matching)result.add(matching.id);
  }
  return [...result];
}
export function eligible({library,part,material,type,tier,intent="any"}){
  if(!part||!tier||part.immune)return [];
  // Explicit assignment can override zone and material, never the tactical category or severity.
  const assigned=new Set(assignmentIds(library,part));
  const typeOk=w=>w.types.includes(type)||(w.types.includes("any")&&(!["psychic","poison"].includes(type)||assigned.has(w.id)));
  return library.filter(w=>w.tier===tier&&typeOk(w)&&Number(w.weight)>0&&zoneIntents(part).includes(w.intent)&&(intent==="any"||w.intent===intent)
    &&(assigned.has(w.id)||(part.inherit!==false&&(w.groups.includes(part.group)||w.groups.includes("any"))&&(w.materials.includes(material)||w.materials.includes("any")))));
}
/** Available categories are derived from actual compatible library records, not a global menu. */
export function goalsFor({library=LIBRARY,part,material,types=[]}){
  const damageTypes=types.length?types:Object.keys(DAMAGE_TYPES);
  const found=new Set();
  for(const type of damageTypes) for(let tier=1;tier<=3;tier++){
    for(const w of eligible({library,part,material,type,tier}))found.add(w.intent);
  }
  return Object.fromEntries(zoneIntents(part).filter(k=>found.has(k)).map(k=>[k,INTENTS[k]]));
}
export function upgradeTier(existing,incoming,accumulate=true){
  if(!existing)return incoming;
  if(!incoming)return existing;
  if(!accumulate)return Math.max(existing,incoming);
  if(existing===incoming)return Math.min(3,existing+1);
  return Math.max(existing,incoming);
}
export function propose({library,part,material,type,tier,intent,existing,rules=DEFAULTS,rng=Math.random}){
  if(!tier)return {tier:0,candidates:[],chosen:null};
  const finalTier=upgradeTier(existing?.tier??0,tier,rules.accumulate);
  if(existing&&finalTier<=existing.tier)return {tier:finalTier,candidates:[],chosen:null,unchanged:true};
  const candidates=eligible({library,part,material,type,tier:finalTier,intent});
  const chain=existing&&finalTier>existing.tier?library.find(x=>x.id===existing.next&&x.tier===finalTier):null;
  return {tier:finalTier,candidates,chosen:chain&&candidates.includes(chain)?chain:weighted(candidates,rng)};
}
