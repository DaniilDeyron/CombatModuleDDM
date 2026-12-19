/** Standard D&D 5e activity-roll association and non-mutating damage estimation. */
export const MODULE_ID="combatmoduleddm";
export const rollType=m=>m?.getFlag?.("dnd5e","roll.type");
const moduleAttack=m=>m?.getFlag?.(MODULE_ID,"attack");
const activityUuid=m=>m?.getFlag?.("dnd5e","activity.uuid");

/**
 * Only use the exact native origin (item-use card or attack). Never reuse an
 * earlier called shot when the latest native attack on the card is ordinary.
 */
export function linkedAttack(origin,activity,before=Infinity){
  if(!origin)return null;
  const candidate=rollType(origin)==="attack"?origin:
    (origin.getAssociatedRolls?.("attack")??[]).filter(m=>!Number.isFinite(Number(m.timestamp))||Number(m.timestamp)<=before).at(-1);
  if(!candidate||!moduleAttack(candidate))return null;
  const sourceActivity=activityUuid(candidate);
  if(activity&&sourceActivity&&activity!==sourceActivity)return null;
  return candidate;
}
export function originFromConfig(config,message,messages){
  const eventId=config?.event?.target?.closest?.("[data-message-id]")?.dataset?.messageId;
  const data=message?.data;
  const id=eventId??data?.["flags.dnd5e.originatingMessage"]??data?.flags?.dnd5e?.originatingMessage;
  return id?messages?.get?.(id):null;
}
export function attackForDamage(message,messages){
  if(rollType(message)!=="damage")return null;
  const metadata=message.getFlag?.(MODULE_ID,"damageLink");
  const link=metadata?.attackId;
  if(metadata?.checked&&!link)return null;
  if(link){
    const attack=messages?.get?.(link);
    if(!attack||!moduleAttack(attack))return null;
    const a=activityUuid(attack),d=activityUuid(message);
    return a&&d&&a!==d?null:attack;
  }
  const originId=message.getFlag?.("dnd5e","originatingMessage");
  return linkedAttack(originId?messages?.get?.(originId):null,activityUuid(message),Number(message.timestamp)||Infinity);
}

/** Mirror the system's grouping by damage type and properties; healing is excluded. */
export function aggregateDamage(rolls,defaultType="other"){
  const map=new Map();
  for(const roll of rolls??[]){
    const type=roll.options?.type??defaultType??"other";
    if(["healing","temphp"].includes(type))continue;
    const value=Number(roll.total);
    if(!Number.isFinite(value)||value<=0)continue;
    const properties=[...new Set(roll.options?.properties??[])].sort();
    const key=JSON.stringify([type,properties]);
    const found=map.get(key);
    if(found)found.value+=value;
    else map.set(key,{type,value,properties:new Set(properties)});
  }
  return [...map.values()];
}
function dominantType(entries,fallback){
  const totals=new Map();
  for(const e of entries){const val=Math.max(0,Number(e.value)||0); if(val)totals.set(e.type,(totals.get(e.type)??0)+val);}
  return [...totals.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0]??fallback;
}
export function estimateDamage(actor,rolls,fallback="other"){
  const entries=aggregateDamage(rolls,fallback);
  const raw=entries.reduce((a,d)=>a+d.value,0);
  if(!entries.length)return {raw:0,damage:0,type:fallback,method:"empty",entries:[]};
  if(typeof actor?.calculateDamage==="function"){
    try{
      const calculated=actor.calculateDamage(entries,{multiplier:1,only:"damage"});
      if(calculated===false)return {raw,damage:0,type:fallback,method:"cancelled",entries:[]};
      if(calculated&&Number.isFinite(Number(calculated.amount))&&Array.isArray(calculated)){
        return {raw,damage:Math.max(0,Number(calculated.amount)),type:dominantType(calculated,fallback),method:"system",entries:calculated.map(d=>({type:d.type,value:d.value}))};
      }
    }catch(e){console.warn(MODULE_ID,"Damage estimate unavailable",e);}
  }
  return {raw,damage:Math.floor(raw),type:dominantType(entries,fallback),method:"raw",entries:entries.map(d=>({type:d.type,value:d.value}))};
}
export function hitFromRoll(roll,ac){
  return !!roll&&!roll.isFumble&&(!!roll.isCritical||Number(roll.total)>=Number(ac));
}
