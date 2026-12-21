import {profileFor,creatureType,PROFILES,TYPE_NAMES,GROUPS,MATERIALS,visibleParts,weighted,attackableParts,presentParts,isPresent,zoneStatus,canSetParent,setZoneState,anatomyFlag,clampPenalty,defaultPenalty,normalizeParts} from "./anatomy.mjs";
import {DEFAULTS,TIERS,INTENTS,DAMAGE_TYPES,LIBRARY,libraryWith,eligible,score,propose,goalsFor,zoneIntents,assignmentIds} from "./rules.mjs";
import {E,node,options,dialog,anatomySvg,attackPanel,groupedOptions} from "./ui.mjs";
import {preset,makeRuntime,applyImmediate,skippedWoundConditions,registerAutomation,bindingsFor,classifyActivity,lossMovementChanges} from "./automation.mjs";
import {attackForDamage,linkedAttack,originFromConfig,estimateDamage,hitFromRoll,rollType} from "./damage.mjs";
const ID="combatmoduleddm";
const stateByConfig=new WeakMap(), seen=new WeakSet(), busy=new Set();
let damageQueue=Promise.resolve();
const setting=key=>game.settings.get(ID,key);
function rules(){return {...DEFAULTS,...setting("rules")};}
function customWounds(){return setting("customWounds")?.entries??[];}
function library(){return libraryWith(customWounds());}
function resolveAutomation(data){
  const def=library().find(w=>w.id===data.id);
  if(!def||def.automationMode!=="category")return null;
  return def;
}

function checkedGM(){if(!game.user.isGM){ui.notifications.warn("Эта функция доступна только мастеру.");return false;}return true;}
function safe(fn){return (...args)=>Promise.resolve().then(()=>fn(...args)).catch(err=>{console.error(ID,err);ui.notifications.error("CombatModuleDDM: "+(err.message??err));});}
function selectedActor(){
  const selected=canvas?.tokens?.controlled??[];
  if(selected.length===1)return selected[0].actor;
  return game.user.character??null;
}
function targets(){return [...(game.user.targets??[])].filter(t=>t.actor);}
function currentTarget(){const list=targets();return list.length===1?list[0]:null;}
function uuidOf(t){return t.document?.uuid??t.actor?.uuid;}
async function getActor(uuid){const doc=await fromUuid(uuid);return doc?.actor??(doc?.documentName==="Actor"?doc:null);}
function acOf(actor){const ac=Number(actor?.system?.attributes?.ac?.value);return Number.isFinite(ac)?ac:0;}
function hpOf(actor){return Number(actor?.system?.attributes?.hp?.max)||0;}
function wounds(actor){return [...(actor?.effects??[])].filter(e=>e.getFlag(ID,"wound"));}
function partWound(actor,id){return wounds(actor).find(e=>e.getFlag(ID,"wound").partId===id);}
function knownDamageTypes(activity){
  const raw=Array.from(activity?.damage?.parts??[]).flatMap(p=>Array.from(p?.types??[]));
  raw.push(...Array.from(activity?.item?.system?.damage?.base?.types??[]));
  return [...new Set(raw.filter(t=>t in DAMAGE_TYPES&&t!=="other"))];
}
function spellDamageType(activity){const p=activity?.damage?.parts?.[0];return [...(p?.types??[])][0]??"other";}
function formatTier(t){return TIERS[t]??"Без ранения";}
function aimTurn(actor){
  const combat=game.combat;
  if(!combat?.started||!actor)return null;
  const combatant=combat.combatants?.find(c=>c.actor?.uuid===actor.uuid);
  if(!combatant||combat.combatant?.id!==combatant.id)return null;
  return combat.id+":"+combat.round+":"+combatant.id;
}
function aimIsSpent(actor,key){return !!key&&actor?.getFlag(ID,"aimTurn")===key;}

Hooks.once("init",()=>{
  game.settings.register(ID,"rules",{scope:"world",config:false,type:Object,default:DEFAULTS});
  game.settings.register(ID,"anatomyTemplates",{scope:"world",config:false,type:Object,default:{entries:[]}});
  game.settings.register(ID,"customWounds",{scope:"world",config:false,type:Object,default:{entries:[]}});
  game.settings.register(ID,"nativeDialog",{name:"CombatModuleDDM: окно прицельных атак",hint:"Показывать карту анатомии в штатном диалоге атаки при выборе одной цели.",scope:"client",config:true,type:Boolean,default:true});
});
Hooks.once("ready",()=>{
  if(game.system.id!=="dnd5e")return;
  game.modules.get(ID).api={open:safe(openDashboard),editAnatomy:safe(editAnatomy),quickZone:safe(quickZone),openWounds:safe(openWounds),editBindings:safe(editBindings),area:safe(areaDialog),score,profiles:PROFILES};
  console.info(ID,"0.5.0 ready · dnd5e",game.system.version);
});
Hooks.on("getSceneControlButtons",controls=>{
  if(game.system.id!=="dnd5e")return;
  if(controls?.tokens?.tools && !Array.isArray(controls.tokens.tools)){
    controls.tokens.tools[ID]={name:ID,title:"CombatModuleDDM",icon:"fa-solid fa-crosshairs",order:Object.keys(controls.tokens.tools).length,button:true,visible:true,onChange:safe(openDashboard)};
  } else if(Array.isArray(controls)){
    const tools=controls.find(c=>c.name==="token")?.tools;
    tools?.push({name:ID,title:"CombatModuleDDM",icon:"fas fa-crosshairs",button:true,onClick:safe(openDashboard)});
  }
});
Hooks.on("getHeaderControlsActorSheetV2",(app,controls)=>{
  if(game.system.id!=="dnd5e")return;
  const actor=app.actor??app.document;
  if(!actor||actor.documentName!=="Actor"||(!game.user.isGM&&!actor.isOwner))return;
  if(!controls.some(c=>c.action==="ddm-wounds"))controls.push({action:"ddm-wounds",icon:"fa-solid fa-heart-pulse",label:"CombatModuleDDM · Ранения",onClick:safe(()=>openWounds(actor))});
  if(game.user.isGM&&!controls.some(c=>c.action==="ddm-bindings"))controls.push({action:"ddm-bindings",icon:"fa-solid fa-link",label:"CombatModuleDDM · Привязки действий",onClick:safe(()=>editBindings(actor))});
  if(game.user.isGM&&!controls.some(c=>c.action==="ddm-anatomy"))controls.push({action:"ddm-anatomy",icon:"fa-solid fa-person",label:"CombatModuleDDM · Анатомия",onClick:safe(()=>editAnatomy(actor))});
});
/** Extend the system's own AttackRollConfigurationDialog instead of intercepting item use or rolling separate dice. */
function configureAttack(config,dialogConfig,message){
  if(!rules().enabled||!setting("nativeDialog")||seen.has(config)||!config.subject||!dialogConfig?.applicationClass||dialogConfig.configure===false)return;
  seen.add(config);
  const target=currentTarget();
  if(!target||!target.actor||config.rolls?.length!==1)return;
  let profile=profileFor(target.actor), parts=attackableParts(profile);
  if(!parts.length&&!game.user.isGM)return;
  const rule=rules(), state={partId:"",aim:false,intent:"any"};
  const attacker=config.subject.actor, turnKey=aimTurn(attacker);
  const Base=dialogConfig.applicationClass;
  if(typeof Base.prototype?.rebuild!=="function")return;
  const opts=dialogConfig.options??={};
  const originalBuild=opts.buildConfig;
  function refreshProfile(){
    profile=profileFor(target.actor);parts=attackableParts(profile);
    if(state.partId&&!parts.some(p=>p.id===state.partId)){
      state.partId="";state.intent="any";state.aim=false;
      ui.notifications.warn("Зона больше недоступна. Выберите другую часть тела.");
    }
    return parts;
  }
  opts.buildConfig=function(process,roll,formData,index){
    originalBuild?.call(this,process,roll,formData,index);
    const part=refreshProfile().find(p=>p.id===state.partId);
    if(!part||index!==0)return;
    if(aimIsSpent(attacker,turnKey))state.aim=false;
    const modifier=-Number(part.penalty)+(state.aim?rule.aim:0);
    if(modifier!==0){roll.parts??=[];roll.parts.push(String(modifier));}
  };
  opts.position={...(opts.position??{}),width:Math.min(680,window.innerWidth-32),left:Math.max(12,window.innerWidth-710),top:Math.max(12,Math.min(opts.position?.top??80,window.innerHeight-640))};
  dialogConfig.applicationClass=class DDMAttackDialog extends Base{
    async _onRender(context,options){
      await super._onRender(context,options);
      this.ddmRefresh();
    }
    ddmRefresh(force=false){
      const form=this.form??this.element?.querySelector("form");
      if(!form)return;
      try{
        refreshProfile();
        const tiers=woundTiers(target.actor),signature=JSON.stringify([profile,tiers]);
        const existing=form.querySelector(".ddm-attack");
        if(existing&&!force&&this.ddmSignature===signature)return false;
        this.ddmSignature=signature;
        const edit=safe(async id=>{if(!game.user.isGM)return;const changed=id?await quickZone(target.actor,id):await editAnatomy(target.actor);if(changed){this.ddmRefresh(true);this.rebuild();}});
        const panel=attackPanel({profile,target:{name:target.name,img:target.actor.img},aimBonus:rule.aim,state,aimSpent:aimIsSpent(attacker,turnKey),gm:game.user.isGM,library:library(),damageTypes:knownDamageTypes(config.subject),tiers,onEdit:()=>edit(),onZone:id=>edit(id),onChange:()=>this.rebuild()});
        if(existing)existing.replaceWith(panel);else form.prepend(panel);
        this.element?.classList.add("ddm-attack-window");
        this.ddmHookIds??=["updateActor","updateToken","createActiveEffect","updateActiveEffect","deleteActiveEffect"].map(event=>[event,Hooks.on(event,()=>{const activeForm=this.form??this.element?.querySelector("form");if(!activeForm?.isConnected)return;if(this.ddmRefresh())this.rebuild();})]);
        return true;
      }catch(err){console.error(ID,"Unable to render anatomy",err);}
    }
    async _onClose(options){
      for(const [event,id] of this.ddmHookIds??[])Hooks.off?.(event,id);
      this.ddmHookIds=null;
      await super._onClose?.(options);
    }
  };
  const context={state,get parts(){return refreshProfile();},target,activity:config.subject,rule,attacker,turnKey};
  stateByConfig.set(config,context);
}
Hooks.on("dnd5e.preRollAttack",configureAttack);
Hooks.on("dnd5e.preRollAttackV2",configureAttack);
Hooks.on("dnd5e.postAttackRollConfiguration",(rolls,config,dialogConfig,message)=>{
  const c=stateByConfig.get(config);
  if(!c||!rolls?.length)return;
  const part=c.parts.find(p=>p.id===c.state.partId);
  if(!part)return;
  const data={targetUuid:uuidOf(c.target),targetName:c.target.name,partId:part.id,partName:part.name,intent:c.state.intent,aim:c.state.aim,modifier:-Number(part.penalty)+(c.state.aim?c.rule.aim:0),ac:Number.isFinite(Number(config.target))?Number(config.target):acOf(c.target.actor),damageType:spellDamageType(c.activity),sourceName:c.activity.item?.name??"Атака",attackerUuid:c.attacker?.uuid,turnKey:c.turnKey};
  message.data??={};message.data.flags??={};message.data.flags[ID]={attack:data};
});
/** At configuration time the native originating card and latest attack are known exactly. */
Hooks.on("dnd5e.postDamageRollConfiguration",(rolls,config,dialogConfig,message)=>{
  if(!rules().enabled||!rolls?.length)return;
  const origin=originFromConfig(config,message,game.messages);
  const attack=linkedAttack(origin,config.subject?.uuid);
  // Persist an explicit negative association too: a normal attack must never
  // accidentally fall back to a prior called shot on the same usage card.
  message.data??={};message.data.flags??={};
  message.data.flags[ID]={...(message.data.flags[ID]??{}),damageLink:{attackId:attack?.id??null,checked:!!origin}};
});
function primaryGM(){
  if(!game.user.isGM)return false;
  const active=game.users?.activeGM??[...(game.users??[])].filter(u=>u.isGM&&u.active).sort((a,b)=>a.id.localeCompare(b.id))[0];
  return !active||active.id===game.user.id;
}
registerAutomation({profileFor,resolve:resolveAutomation,primaryGM,enabled:()=>game.system.id==="dnd5e"&&rules().enabled});
Hooks.on("createChatMessage",(message,options,userId)=>{
  const data=message.getFlag(ID,"attack");
  if(userId===game.user.id&&data?.aim&&data.turnKey&&data.attackerUuid){
    safe(async()=>{const actor=await getActor(data.attackerUuid);if(actor?.isOwner)await actor.setFlag(ID,"aimTurn",data.turnKey);})();
  }
  if(!primaryGM()||!rules().enabled||rollType(message)!=="damage")return;
  // Only the active GM processes a new damage card. Sequential dialogs avoid
  // opening several wound proposals over one another during extra attacks.
  const attack=attackForDamage(message,game.messages);
  if(attack){
    damageQueue=damageQueue.then(safe(async()=>{
      if(!message.getFlag(ID,"damageLink")?.attackId)await message.setFlag(ID,"damageLink",{attackId:attack.id,checked:true});
      await reviewDamage(message,attack);
    })).catch(console.error);
    return damageQueue;
  }
});
/** No public chat decoration or announcements. Keep the existing native-card fallback for the GM only. */
Hooks.on("renderChatMessageHTML",(message,html)=>{
  if(!game.user.isGM||!html?.querySelector||html.querySelector(".ddm-chat-attack"))return;
  let label, action;
  if(rollType(message)==="damage"){
    const linked=attackForDamage(message,game.messages);
    if(!linked||message.getFlag(ID,"review")||linked.getFlag(ID,"review"))return;
    label="Рассмотреть ранение";
    action=()=>reviewDamage(message,linked);
  }else{
    const attack=message.getFlag(ID,"attack"), resolved=message.getFlag(ID,"review");
    if(!attack||!message.rolls?.[0]||(resolved&&!resolved.noWound))return;
    label="Ручной расчёт ранения";
    action=()=>reviewAttack(message,attack);
  }
  const root=node('<button type="button"><i class="fa-solid fa-heart-pulse"></i> '+E(label)+'</button>','ddm ddm-chat-attack');
  root.querySelector("button").onclick=safe(action);
  (html.querySelector(".message-content")??html).append(root);
});
function existingData(actor,part){return partWound(actor,part.id)?.getFlag(ID,"wound");}
function allowedChanges(actor,changes){
  // Avoid negative/undefined movement and don't create unsupported custom actor fields.
  return (changes??[]).filter(c=>["system.attributes.movement.walk","system.attributes.movement.fly"].includes(c.key))
    .flatMap(c=>{const value=Number(c.value),current=Number(foundry.utils.getProperty(actor,c.key));
      if(!Number.isFinite(value)||!Number.isFinite(current)||current<=0)return [];
      return [{key:c.key,mode:Number(c.mode)===5?5:2,value:String(Number(c.mode)===5?Math.max(0,value):Math.max(-current,value)),priority:20}];
    });
}
async function applyWound(actor,part,wound,sourceId=""){
  if(!checkedGM())return false;
  const latest=profileFor(actor);part=presentParts(latest).find(p=>p.id===part.id);
  if(!part||part.immune)return false;
  const old=partWound(actor,part.id), rule=rules(), tier=wound.tier;
  if(old?.getFlag(ID,"wound")?.tier>=tier)return false;
  const data={id:wound.id,name:wound.name,tier,partId:part.id,partName:part.name,immediate:wound.immediate,persistent:wound.persistent,next:wound.next??"",progress:0,days:rule.days[tier-1],medicine:rule.medicine[tier-1],stabilized:false,sourceId};
  data.group=part.group;data.intent=wound.intent;
  if(wound.automationMode==="category"){
    data.automation=preset(part.group,wound.intent,tier);
    data.runtime=makeRuntime(actor,data.automation);
  }else data.automation={rolls:[],blocks:[],immediate:[]};
  // Calculate movement changes with the old modifier removed, if possible; old effects are replaced.
  const recovery=old?.toObject();
  if(old)await old.delete();
  let created;
  try{
    [created]=await actor.createEmbeddedDocuments("ActiveEffect",[{name:part.name+" — "+wound.name,img:"icons/svg/blood.svg",description:"",changes:allowedChanges(actor,wound.changes),disabled:false,flags:{[ID]:{wound:data}}}]);
  }catch(err){if(old)await actor.createEmbeddedDocuments("ActiveEffect",[recovery]).catch(console.error);throw err;}
  // The wound is already committed. A failed one-off system action must not
  // cause a duplicate wound if the same damage card is reviewed again.
  try{await applyImmediate(actor,created,profileFor(actor),{notify:m=>ui.notifications.warn(m)});}
  catch(err){console.error(ID,"Immediate wound consequence",err);ui.notifications.warn("CombatModuleDDM: ранение наложено; проверьте немедленные последствия.");}
  return true;
}
async function reviewDamage(message,attackMessage){
  if(!checkedGM())return;
  const attack=attackMessage?.getFlag(ID,"attack");
  if(!attack||attackMessage.getFlag(ID,"review")||message.getFlag(ID,"review")||busy.has(attackMessage.id))return;
  busy.add(attackMessage.id);
  try{
    const actor=await getActor(attack.targetUuid), roll=attackMessage.rolls?.[0];
    if(!actor||!roll)return;
    const previous=wounds(actor).find(e=>e.getFlag(ID,"wound").sourceId===attackMessage.uuid);
    if(previous){
      const review={label:"Ранение уже применено"};
      await attackMessage.setFlag(ID,"review",review);await message.setFlag(ID,"review",review);return;
    }
    const profile=profileFor(actor),part=presentParts(profile).find(p=>p.id===attack.partId);
    if(!part||part.immune)return;
    const estimate=estimateDamage(actor,message.rolls,attack.damageType);
    const hit=hitFromRoll(roll,attack.ac);
    const result=score({damage:estimate.damage,maxHP:hpOf(actor),margin:Number(roll.total)-Number(attack.ac),critical:!!roll.isCritical,hit},rules());
    if(!hit||estimate.method==="cancelled"||!result.tier){
      const label=!hit?"Промах · без ранения":estimate.method==="cancelled"?"Расчёт урона отменён системой":"Без ранения · "+result.points+" ОР";
      // A miss or insufficient damage has no automatic wound; the GM may use
      // the manual fallback on the original attack to correct circumstances.
      const review={label,noWound:true,damageMessageId:message.id};
      await attackMessage.setFlag(ID,"review",review);await message.setFlag(ID,"review",review);
      return;
    }
    const label=await chooseWound(actor,profile,part,estimate.type,attack.intent,result,attackMessage.uuid,{
      damage:estimate,targetName:attack.targetName
    });
    if(label){const review={label,damageMessageId:message.id};await attackMessage.setFlag(ID,"review",review);await message.setFlag(ID,"review",review);}
  }finally{busy.delete(attackMessage.id);}
}
async function reviewAttack(message,attack){
  if(!checkedGM()||(message.getFlag(ID,"review")&&!message.getFlag(ID,"review").noWound)||busy.has(message.id))return;
  busy.add(message.id);
  try{
    const actor=await getActor(attack.targetUuid), roll=message.rolls?.[0];
    if(actor&&wounds(actor).some(e=>e.getFlag(ID,"wound").sourceId===message.uuid)){await message.setFlag(ID,"review",{label:"Ранение уже применено"});return;}
    if(!actor||!roll){ui.notifications.warn("Цель или бросок больше не доступны.");return;}
    const profile=profileFor(actor),part=presentParts(profile).find(p=>p.id===attack.partId);
    if(!part||part.immune){ui.notifications.warn("Выбранная часть тела больше не доступна для ранения.");return;}
    const hit=hitFromRoll(roll,attack.ac);
    const panel=node('<p><b>'+E(actor.name)+'</b> · '+E(part.name)+' · '+E(attack.sourceName)+'</p><div class="ddm-fields"><label>Итог атаки<input data-roll type="number" value="'+Number(roll.total)+'"></label><label>КД в момент броска<input data-ac type="number" value="'+Number(attack.ac)+'"></label><label>Фактически нанесённый урон<input data-damage type="number" min="0" value="" placeholder="После сопротивлений"></label><label>Тип урона<select data-type>'+options(DAMAGE_TYPES,attack.damageType)+'</select></label><label>Намерение<select data-intent>'+options({any:INTENTS.any,...goalsFor({library:library(),part,material:profile.material,types:[attack.damageType]})},attack.intent)+'</select></label><label>Макс. ОЗ<input data-hp type="number" min="1" value="'+hpOf(actor)+'"></label></div><label class="ddm-check"><input data-hit type="checkbox" '+(hit?"checked":"")+'> Попадание подтверждено мастером</label><label class="ddm-check"><input data-crit type="checkbox" '+(roll.isCritical?"checked":"")+'> Критическое попадание</label><p class="ddm-small">Урон применяется штатной системой. Это окно не уменьшает ОЗ повторно.</p>');
    bindGoalSelect(panel,()=>part,profile,attack.intent);
    const v=await dialog("CombatModuleDDM · расчёт ранения",panel,[{action:"calculate",label:"Рассчитать",default:true,callback:()=>({damage:Number(panel.querySelector("[data-damage]").value),type:panel.querySelector("[data-type]").value,intent:panel.querySelector("[data-intent]").value,hit:panel.querySelector("[data-hit]").checked,critical:panel.querySelector("[data-crit]").checked,maxHP:Number(panel.querySelector("[data-hp]").value),margin:Number(panel.querySelector("[data-roll]").value)-Number(panel.querySelector("[data-ac]").value)})},{action:"cancel",label:"Отмена",callback:()=>null}]);
    if(!v||typeof v!=="object")return;
    if(panel.querySelector("[data-damage]").value.trim()===""||v.damage<0||v.maxHP<=0){ui.notifications.warn("Укажите нанесённый урон и максимальные ОЗ.");return;}
    const result=score(v,rules());
    const reviewed=await chooseWound(actor,profile,part,v.type,v.intent,result,message.uuid,{targetName:attack.targetName});
    if(reviewed)await message.setFlag(ID,"review",{label:reviewed});
  }finally{busy.delete(message.id);}
}
async function chooseWound(actor,profile,part,type,intent,result,sourceId="",context={}){
  if(!result.tier)return "Без ранения · "+result.points+" ОР";
  const all=library(),existing=existingData(actor,part),proposal=propose({library:all,part,material:profile.material,type,tier:result.tier,intent,existing,rules:rules()});
  if(proposal.unchanged)return "Ранение не ухудшилось";
  // Preserve intended category if possible; allow explicit GM fallback to another compatible injury.
  const allMatches=eligible({library:all,part,material:profile.material,type,tier:proposal.tier,intent:"any"});
  const candidates=proposal.candidates.length?proposal.candidates:allMatches;
  if(!candidates.length){ui.notifications.warn("Нет подходящего ранения в библиотеке. Мастер может добавить своё.");return null;}
  const chosen=proposal.chosen??weighted(candidates);
  const summaryHead=context.damage?'<div class="ddm-damage-summary"><b>'+E(context.targetName??actor.name)+'</b> · '+E(part.name)+'<br>Бросок урона: '+E(context.damage.raw)+' · '+(context.damage.method==="system"?'после сопротивлений: ':'предварительно: ')+E(context.damage.damage)+' · '+E(DAMAGE_TYPES[type]??type)+'<p class="ddm-small">'+(context.damage.method==="system"?'Штатный расчёт D&D 5e с обычным множителем.':'Нет штатного расчёта: взят бросок урона. Проверьте сопротивления вручную.')+' Урон к ОЗ повторно не применяется.</p></div>':'';
  const panel=node(summaryHead+'<div class="ddm-result"><span>Точность <b>'+result.precision+'</b></span><span>Урон <b>'+result.power+'</b></span><span>ОР <b>'+result.points+'</b></span></div><div class="ddm-wound-tier tier-'+proposal.tier+'">'+E(formatTier(proposal.tier))+' ранение · '+E(part.name)+'</div>'+(proposal.candidates.length?"":'<p class="ddm-small">Нет ранения выбранной категории. Подтвердите альтернативный эффект или отмените.</p>')+'<label>Результат библиотеки<select data-wound>'+candidates.map(w=>'<option value="'+E(w.id)+'" '+(w.id===chosen?.id?"selected":"")+'>'+E(w.name)+'</option>').join("")+'</select></label><div data-summary></div><button type="button" data-reroll><i class="fa-solid fa-dice"></i> Перебросить вариант</button>');
  const mayLose=proposal.tier===3&&["arm","hand","paw","leg","foot","wing","tail","appendage","eyes","head","jaw","core"].includes(part.group);
  if(mayLose)panel.append(node('<label class="ddm-check"><input type="checkbox" data-loss> Зона утрачена (удалить с карты до восстановления)</label>'));
  const select=panel.querySelector("[data-wound]"), summary=panel.querySelector("[data-summary]");
  function refresh(){
    const w=candidates.find(x=>x.id===select.value);if(!w)return;
    const spec=w.automationMode==="category"?preset(part.group,w.intent,w.tier):null;
    const labels={prone:"падение ничком",stunned:"ошеломление",blinded:"ослепление и связанные помехи к атакам и Восприятию"};
    const skipped=skippedWoundConditions(actor,spec).map(id=>labels[id]??id);
    const immunity=skipped.length?'<p class="ddm-small"><strong>Не применяется (иммунитет):</strong> '+E(skipped.join(", "))+'.</p>':"";
    summary.innerHTML='<p><strong>Сразу:</strong> '+E(w.immediate)+'</p><p><strong>До лечения:</strong> '+E(w.persistent)+'</p><p class="ddm-small">Лечение: '+rules().days[w.tier-1]+' дн. · Сл Медицины '+rules().medicine[w.tier-1]+'.</p>'+immunity;
  }
  select.onchange=refresh;panel.querySelector("[data-reroll]").onclick=()=>{select.value=weighted(candidates)?.id??select.value;refresh();};refresh();
  const w=await dialog("CombatModuleDDM · подтвердить",panel,[{action:"apply",label:"Применить ранение",default:true,callback:()=>candidates.find(x=>x.id===select.value)},{action:"cancel",label:"Отмена",callback:()=>null}]);
  if(!w||typeof w!=="object")return null;
  const applied=await applyWound(actor,part,w,sourceId);
  if(!applied)return "Ранение не изменилось";
  if(panel.querySelector("[data-loss]")?.checked){const current=profileFor(actor);setZoneState(current,part.id,"missing");await saveAnatomy(actor,current);}
  return "Ранение применено";
}
async function openDashboard(){
  const actor=selectedActor(), target=currentTarget();
  const panel=node('<div class="ddm-dashboard-hero"><i class="fa-solid fa-crosshairs"></i><div><h2>CombatModuleDDM</h2><p>Тактические атаки и ранения</p></div></div><div class="ddm-dashboard-info"><span>Выбранный персонаж</span><strong>'+E(actor?.name??"Нет")+'</strong><span>Цель на сцене</span><strong>'+E(target?.name??"Нет")+'</strong></div><div class="ddm-actions"><button type="button" data-open="wounds"><i class="fa-solid fa-heart-pulse"></i><span>Ранения персонажа</span></button>'+(game.user.isGM?'<button type="button" data-open="anatomy"><i class="fa-solid fa-person"></i><span>Редактор анатомии</span></button><button type="button" data-open="bindings"><i class="fa-solid fa-link"></i><span>Привязки действий</span></button><button type="button" data-open="area"><i class="fa-solid fa-burst"></i><span>Массовое ранение</span></button><button type="button" data-open="library"><i class="fa-solid fa-book"></i><span>Каталог эффектов</span></button><button type="button" data-open="rules"><i class="fa-solid fa-gear"></i><span>Правила и баланс</span></button><button type="button" data-open="test"><i class="fa-solid fa-crosshairs"></i><span>Просмотр макетов</span></button>':'')+'</div><p class="ddm-small">Для прицельной атаки назначьте одну цель (T) и нажмите штатную кнопку атаки. Быстрые броски обходят меню.</p>');
  const actions={wounds:()=>openWounds(actor??target?.actor),anatomy:()=>editAnatomy(target?.actor??actor),bindings:()=>editBindings(target?.actor??actor),area:areaDialog,library:editLibrary,rules:editRules,test:previewProfiles};
  for(const b of panel.querySelectorAll("[data-open]"))b.onclick=safe(()=>actions[b.dataset.open]());
  await dialog("CombatModuleDDM",panel,[{action:"close",label:"Закрыть",default:true}],{width:480});
}
async function editBindings(actor){
  if(!checkedGM())return;
  if(!actor){ui.notifications.warn("Выберите существо.");return;}
  const profile=profileFor(actor), draft=JSON.parse(JSON.stringify(bindingsFor(actor))), entries=[];
  for(const item of [...(actor.items??[])]){
    const acts=Array.from(item.system?.activities?.values?.()??item.system?.activities??[]);
    if(!acts.length&&!["weapon","equipment"].includes(item.type))continue;
    entries.push({key:item.id+":*",name:item.name+" · весь предмет",item,activity:null});
    for(const activity of acts)entries.push({key:item.id+":"+activity.id,name:item.name+" · "+(activity.name??"Действие"),item,activity});
  }
  if(!entries.length){ui.notifications.info("У существа нет предметов и действий.");return;}
  const panel=node('<div class="ddm-editor-head"><img src="'+E(actor.img??"")+'"><div><b>'+E(actor.name)+'</b><span>Анатомия действий</span></div></div><label>Предмет или действие<select data-entry>'+entries.map(e=>'<option value="'+E(e.key)+'">'+E(e.name)+'</option>').join("")+'</select></label><label class="ddm-check"><input type="checkbox" data-auto> Автоматически / наследовать предмет</label><label>Используемые части тела<select multiple size="8" data-parts></select></label><p class="ddm-small" data-hint></p><p class="ddm-small">Отметьте все части тела, необходимые для действия (Ctrl + клик). Привязка всего предмета действует на его способности, если у конкретного действия нет своей. Пустой явный список означает: действие не зависит от конкретной зоны.</p>');
  const entry=panel.querySelector("[data-entry]"),auto=panel.querySelector("[data-auto]"),zones=panel.querySelector("[data-parts]"),hint=panel.querySelector("[data-hint]");
  let selected=entries[0].key;
  function persist(){
    draft[selected]=auto.checked?null:[...zones.selectedOptions].map(o=>o.value);
  }
  function render(){
    const e=entries.find(x=>x.key===selected),explicit=Array.isArray(draft[selected]);
    auto.checked=!explicit;
    zones.innerHTML=groupedOptions(profile.parts,"");
    for(const o of zones.options)o.selected=explicit&&draft[selected].includes(o.value);
    zones.disabled=!explicit;
    const detected=classifyActivity(e.activity??{id:"*",item:e.item},actor,profile);
    hint.textContent="Автоопределение: "+([...detected.ids.map(id=>profile.parts.find(p=>p.id===id)?.name??id),...detected.groups.map(g=>GROUPS[g]??g)].join(", ")||"не определено");
  }
  entry.onchange=()=>{persist();selected=entry.value;render();};
  auto.onchange=()=>{zones.disabled=auto.checked;};
  render();
  const val=await dialog("CombatModuleDDM · привязки действий",panel,[{action:"save",label:"Сохранить",default:true,callback:()=>{persist();return draft;}},{action:"cancel",label:"Отмена",callback:()=>null}],{width:540});
  if(val&&typeof val==="object"){await actor.setFlag(ID,"actionBindings",val);ui.notifications.info("Привязки сохранены.");}
}
async function previewProfiles(){
  const panel=node('<label>Тип существа<select data-template>'+options(TYPE_NAMES,"dragon")+'</select></label><div data-preview></div>');
  const select=panel.querySelector("[data-template]"), container=panel.querySelector("[data-preview]");
  function render(){container.replaceChildren(attackPanel({profile:PROFILES[select.value],target:{name:TYPE_NAMES[select.value]},aimBonus:rules().aim,state:{partId:"",intent:"any",aim:false},gm:true,library:library(),onChange:()=>{}}));}
  select.onchange=render;render();
  await dialog("CombatModuleDDM · просмотр схем",panel,[{action:"close",label:"Закрыть",default:true}],{width:680});
}
function woundTiers(actor){return Object.fromEntries(wounds(actor).filter(e=>!e.disabled&&!e.isSuppressed).map(e=>{const w=e.getFlag(ID,"wound");return [w.partId,w.tier];}));}
async function syncLoss(actor,profile){
  const effects=[...(actor.effects??[])].filter(e=>e.getFlag(ID,"anatomyLoss"));
  const changes=lossMovementChanges(profile);
  if(!changes.length){for(const effect of effects)await effect.delete();return;}
  const data={name:"CombatModuleDDM · утрата конечностей",img:"icons/svg/blood.svg",description:"",changes,disabled:false,flags:{[ID]:{anatomyLoss:true}}};
  if(effects.length){await effects[0].update(data);for(const effect of effects.slice(1))await effect.delete();}
  else await actor.createEmbeddedDocuments("ActiveEffect",[data]);
}
async function saveAnatomy(actor,profile){
  if(!checkedGM())return false;
  const old=actor.getFlag(ID,"anatomy");
  await actor.setFlag(ID,"anatomy",anatomyFlag(profile));
  try{await syncLoss(actor,profile);}catch(err){
    // Avoid leaving a changed map with outdated movement effects.
    if(old)await actor.setFlag(ID,"anatomy",old);else await actor.unsetFlag(ID,"anatomy");
    throw err;
  }
  return true;
}
async function quickZone(actor,id){
  if(!checkedGM())return false;
  const profile=profileFor(actor),p=profile.parts.find(p=>p.id===id);
  if(!p)return false;
  const state=zoneStatus(profile,id);
  const panel=node('<div class="ddm-quick-zone"><strong>'+E(p.name)+'</strong><small>Штраф −'+E(p.penalty)+' · '+E(ZONE_STATES[state]??state)+'</small>'+[
    ["edit","pencil","Редактировать зону"],["wound","heart-pulse","Назначить ранение"],["blocked","shield","Запретить атаки"],["hidden","eye-slash","Скрыть от игроков"],["missing","scissors","Отсечь / утратить"],["normal","rotate-left","Восстановить / открыть"],["removed","trash","Удалить зону"]
  ].map(([action,icon,label])=>'<button type="button" data-quick="'+action+'"><i class="fa-solid fa-'+icon+'"></i> '+label+'</button>').join("")+'</div>');
  // The choice is made in a native modal, then persisted only by the GM.
  let choice="";
  const actions=[...panel.querySelectorAll("[data-quick]")];
  for(const button of actions)button.onclick=()=>{choice=button.dataset.quick;actions.forEach(b=>b.classList.toggle("is-selected",b===button));};
  const result=await dialog("CombatModuleDDM · зона",panel,[{action:"confirm",label:"Применить",default:true,callback:()=>choice},{action:"cancel",label:"Отмена",callback:()=>null}],{width:360});
  if(!result)return false;
  if(result==="edit")return editAnatomy(actor,id);
  if(result==="wound"){await manualWound(actor,id);return true;}
  const latest=profileFor(actor),part=latest.parts.find(p=>p.id===id);if(!part)return false;
  if(result==="hidden")part.hidden=true;
  else{setZoneState(latest,id,result);if(result==="normal")part.hidden=false;}
  return saveAnatomy(actor,latest);
}
const ZONE_STATES={normal:"Доступна",hidden:"Скрыта",blocked:"Недоступна",missing:"Отсутствует",removed:"Удалена"};
async function editAnatomy(actor,initialPart){
  if(!checkedGM())return;
  if(!actor){ui.notifications.warn("Выберите токен или одну цель.");return;}
  let profile=profileFor(actor), template=profile.id, parts=profile.parts;
  const initialFlag=JSON.stringify(actor.getFlag(ID,"anatomy")??null);
  const templates=structuredClone(setting("anatomyTemplates")?.entries??[]);
  const templateOptions=()=>options({...TYPE_NAMES,...Object.fromEntries(templates.map(t=>[t.key,t.name]))},template);
  const panel=node('<div class="ddm-editor-head"><img src="'+E(actor.img)+'"><div><b>'+E(actor.name)+'</b><span>Индивидуальная анатомия</span></div></div><div class="ddm-fields"><label>Шаблон<select data-template>'+templateOptions()+'</select></label><label>Материал<select data-material>'+options(MATERIALS,profile.material)+'</select></label></div><p class="ddm-small">Смена шаблона заменит список текущего редактора. Выберите зону, затем кликните по свободному месту карты для перемещения. Удалённые и отсутствующие зоны показаны пунктиром только здесь.</p><div class="ddm-edit-grid"><div data-map></div><div><label>Часть тела<select data-part-select></select></label><div data-detail></div><div class="ddm-inline"><button type="button" data-add><i class="fa-solid fa-plus"></i> Добавить</button><button type="button" data-remove><i class="fa-solid fa-trash"></i> Удалить</button></div></div></div><div class="ddm-inline"><button type="button" data-save-template><i class="fa-solid fa-bookmark"></i> Сохранить как шаблон</button><button type="button" data-delete-template><i class="fa-solid fa-trash"></i> Удалить выбранный шаблон</button></div>');
  const sel=panel.querySelector("[data-part-select]"), detail=panel.querySelector("[data-detail]"), map=panel.querySelector("[data-map]"), mat=panel.querySelector("[data-material]");
  let selected=parts.some(p=>p.id===initialPart)?initialPart:parts[0]?.id??"";
  function saveFields(){
    const p=parts.find(x=>x.id===selected);if(!p||!detail.querySelector("[data-name]"))return;
    p.name=detail.querySelector("[data-name]").value.trim()||p.name;
    p.group=detail.querySelector("[data-group]").value;
    p.penalty=clampPenalty(detail.querySelector("[data-penalty]").value,defaultPenalty(p));
    const parent=detail.querySelector("[data-parent]").value;
    if(canSetParent(parts,p.id,parent))p.parentId=parent;
    p.state=detail.querySelector("[data-state]").value;
    p.intents=[...detail.querySelectorAll("[data-effect-intent]")].filter(el=>el.checked).map(el=>el.value);
    const size=Number(detail.querySelector("[data-size]").value);
    if(p.shape)p.scale=Math.max(.3,Math.min(2,size/100));else p.radius=Math.max(5,Math.min(50,size));
    p.weight=Math.max(0,Number(detail.querySelector("[data-weight]").value)||0);
    p.hidden=detail.querySelector("[data-hidden]").checked;
    p.immune=detail.querySelector("[data-immune]").checked;
    p.inherit=detail.querySelector("[data-inherit]").checked;
    p.wounds=[...detail.querySelector("[data-wounds]").querySelectorAll("option")].filter(o=>o.selected).map(o=>o.value);
  }
  function redrawMap(){
    map.innerHTML=anatomySvg({...profile,parts},true,{editor:true,tiers:woundTiers(actor)});
    const svg=map.querySelector("svg");
    svg.querySelectorAll("[data-part]").forEach(g=>{g.classList.toggle("is-selected",g.dataset.part===selected);g.onclick=e=>{e.stopPropagation();saveFields();selected=g.dataset.part;render();};});
    svg.addEventListener("click",e=>{
      const p=parts.find(x=>x.id===selected);if(!p)return;
      saveFields();const point=svg.createSVGPoint();point.x=e.clientX;point.y=e.clientY;
      const xy=point.matrixTransform(svg.getScreenCTM().inverse());const x=Math.round(Math.max(12,Math.min(308,xy.x))),y=Math.round(Math.max(12,Math.min(288,xy.y)));
      if(p.shape){p.dx=x-p.x;p.dy=y-p.y;}else{p.x=x;p.y=y;}redrawMap();
    });
  }
  function render(){
    sel.innerHTML=groupedOptions(parts.map(p=>({...p,name:p.name+(zoneStatus({...profile,parts},p.id)!=="normal"?" · "+ZONE_STATES[zoneStatus({...profile,parts},p.id)]:"")})),selected);
    const p=parts.find(x=>x.id===selected);
    if(!p){mat.onchange=null;detail.innerHTML="<p>Добавьте часть тела.</p>";redrawMap();return;}
    const custom=customWounds();
    const all=library();
    const defsFor=(group,material,assigned)=>all.filter(w=>assigned.includes(w.id)||(
      zoneIntents({group}).includes(w.intent)&&(custom.some(c=>c.id===w.id)||(
        (w.groups.includes(group)||w.groups.includes("any"))&&(w.materials.includes(material)||w.materials.includes("any"))
      ))
    ));
    const assigned=assignmentIds(all,p);
    const defs=defsFor(p.group,mat.value,assigned);
    detail.innerHTML='<label>Название<input data-name value="'+E(p.name)+'"></label><label>Категория<select data-group>'+options(GROUPS,p.group)+'</select></label><div class="ddm-small" data-zone-goals></div><div data-effect-intents></div><label>Родительская зона<select data-parent>'+options({"":"Без привязки",...Object.fromEntries(parts.filter(q=>q.id!==p.id&&canSetParent(parts,p.id,q.id)).map(q=>[q.id,q.name]))},p.parentId??"")+'</select></label><label>Состояние<select data-state>'+options({normal:"Доступна",blocked:"Недоступна",missing:"Отсутствует",removed:"Удалена"},p.state??"normal")+'</select></label><label>Размер зоны'+(p.shape?" (%)":" (радиус)")+'<input data-size type="number" min="'+(p.shape?30:5)+'" max="'+(p.shape?200:50)+'" value="'+E(p.shape?Math.round((p.scale??1)*100):p.radius??13)+'"></label><div class="ddm-fields"><label>Штраф<input data-penalty type="number" min="5" max="7" step="1" value="'+E(p.penalty)+'"></label><label>Вес выпадения<input data-weight type="number" min="0" value="'+E(p.weight)+'"></label></div><label class="ddm-check"><input type="checkbox" data-hidden '+(p.hidden?"checked":"")+'> Скрыть от игроков</label><label class="ddm-check"><input type="checkbox" data-immune '+(p.immune?"checked":"")+'> Нельзя ранить</label><label class="ddm-check"><input type="checkbox" data-inherit '+(p.inherit!==false?"checked":"")+'> Наследовать стандартные ранения</label><label>Особые ранения (Ctrl + клик для нескольких)<select data-wounds multiple size="4">'+defs.map(w=>'<option value="'+E(w.id)+'" '+(assigned.includes(w.id)?"selected":"")+'>'+E(w.name)+" · "+formatTier(w.tier)+'</option>').join("")+'</select></label>';
    const group=detail.querySelector("[data-group]"), goals=detail.querySelector("[data-zone-goals]");
    function showGoals(){
      goals.textContent="Допустимые эффекты";
      const keys=zoneIntents({group:group.value}),enabled=group.value===p.group?zoneIntents(p):keys;
      detail.querySelector("[data-effect-intents]").innerHTML=keys.map(k=>'<label class="ddm-check"><input type="checkbox" data-effect-intent value="'+E(k)+'" '+(enabled.includes(k)?"checked":"")+'> '+E(INTENTS[k])+'</label>').join("");
    }
    function refreshAssignments(){
      const select=detail.querySelector("[data-wounds]");
      const assigned=[...select.querySelectorAll("option")].filter(o=>o.selected).map(o=>o.value);
      select.innerHTML=defsFor(group.value,mat.value,assigned).map(w=>'<option value="'+E(w.id)+'" '+(assigned.includes(w.id)?"selected":"")+'>'+E(w.name)+" · "+formatTier(w.tier)+'</option>').join("");
      showGoals();
    }
    group.onchange=()=>{refreshAssignments();};
    for(const key of ["state","hidden","immune","parent","size"])detail.querySelector("[data-"+key+"]").onchange=()=>{saveFields();render();};
    mat.onchange=()=>{const saved=[...detail.querySelectorAll("[data-effect-intent]")].filter(el=>el.checked).map(el=>el.value);refreshAssignments();detail.querySelectorAll("[data-effect-intent]").forEach(el=>el.checked=saved.includes(el.value));};showGoals();
    redrawMap();
  }
  sel.onchange=()=>{saveFields();selected=sel.value;render();};
  const templateSelect=panel.querySelector("[data-template]");
  templateSelect.onchange=e=>{
    const id=e.target.value,custom=templates.find(t=>t.key===id);
    template=custom?.base??id;
    profile=JSON.parse(JSON.stringify(PROFILES[template]??PROFILES.humanoid));
    if(custom){profile.parts=normalizeParts(custom.parts);profile.material=custom.material;}
    parts=profile.parts;selected=parts[0]?.id??"";mat.value=profile.material;render();
  };
  panel.querySelector("[data-save-template]").onclick=safe(async()=>{
    saveFields();
    const form=node('<label>Название шаблона<input data-name maxlength="80"></label>');
    const name=await dialog("Сохранить шаблон анатомии",form,[{action:"save",label:"Сохранить",default:true,callback:()=>form.querySelector("[data-name]").value.trim()},{action:"cancel",label:"Отмена",callback:()=>null}],{width:380});
    if(!name)return;
    const key="custom-"+foundry.utils.randomID();
    const available=parts.filter(p=>zoneStatus({...profile,parts},p.id)!=="removed").map(p=>({...p,state:p.state==="missing"?"normal":p.state}));
    const stored={key,name,base:template,material:mat.value,parts:normalizeParts(available)};
    const latest=setting("anatomyTemplates")?.entries??[];
    await game.settings.set(ID,"anatomyTemplates",{entries:[...latest,stored]});
    templates.splice(0,templates.length,...latest,stored);templateSelect.innerHTML=templateOptions();templateSelect.value=key;
    ui.notifications.info("Шаблон сохранён: "+name);
  });
  panel.querySelector("[data-delete-template]").onclick=safe(async()=>{
    const key=templateSelect.value,custom=templates.find(t=>t.key===key);if(!custom){ui.notifications.warn("Стандартные шаблоны нельзя удалить.");return;}
    const confirm=await dialog("Удалить шаблон",node('<p>Удалить «'+E(custom.name)+'»? Уже сохранённая анатомия существ останется прежней.</p>'),[{action:"yes",label:"Удалить",callback:()=>true},{action:"cancel",label:"Отмена",default:true,callback:()=>false}],{width:380});
    if(!confirm)return;
    const latest=(setting("anatomyTemplates")?.entries??[]).filter(t=>t.key!==key);
    await game.settings.set(ID,"anatomyTemplates",{entries:latest});templates.splice(0,templates.length,...latest);templateSelect.innerHTML=templateOptions();
  });
  panel.querySelector("[data-add]").onclick=()=>{saveFields();selected=foundry.utils.randomID();parts.push({id:selected,name:"Новая зона",group:"core",penalty:7,weight:5,x:160,y:150,shape:"",parentId:"",state:"normal",hidden:false,inherit:true,wounds:[]});render();};
  panel.querySelector("[data-remove]").onclick=()=>{saveFields();const p=parts.find(p=>p.id===selected);if(p)p.state="removed";render();};
  render();
  const result=await dialog("CombatModuleDDM · редактор анатомии",panel,[{action:"save",label:"Сохранить",default:true,callback:()=>{saveFields();return {schema:2,template,material:mat.value,parts};}},{action:"reset",label:"Сброс",callback:()=>({reset:true})},{action:"cancel",label:"Отмена",callback:()=>null}],{width:800});
  if(!result||typeof result!=="object")return;
  if(JSON.stringify(actor.getFlag(ID,"anatomy")??null)!==initialFlag){ui.notifications.warn("Анатомия уже изменилась. Откройте редактор повторно.");return false;}
  if(result.reset){
    await saveAnatomy(actor,structuredClone(PROFILES[creatureType(actor)]));await actor.unsetFlag(ID,"anatomy");ui.notifications.info("Восстановлена стандартная анатомия.");return true;
  }
  await saveAnatomy(actor,{id:result.template,material:result.material,parts:normalizeParts(result.parts)});
  ui.notifications.info("Анатомия сохранена: "+actor.name);return true;
}
async function areaDialog(){
  if(!checkedGM()||!rules().areaEnabled)return;
  const list=targets().length?targets():canvas.tokens.controlled.filter(t=>t.actor);
  if(!list.length){ui.notifications.warn("Назначьте целям заклинания метки цели.");return;}
  const panel=node('<p>Один проваленный спасбросок — не более одного случайного ранения цели. Укажите фактический урон после сопротивлений и спасбросков.</p><div class="ddm-fields"><label>Сложность спасброска<input type="number" data-dc value="15"></label><label>Тип урона<select data-type>'+options(DAMAGE_TYPES,"fire")+'</select></label></div><div class="ddm-area-list">'+list.map((t,i)=>'<div class="ddm-area-row" data-index="'+i+'"><strong>'+E(t.name)+'</strong><label>Итог спасброска<input data-save type="number" value="10"></label><label>Полученный урон<input data-damage type="number" min="0" value="0"></label><label class="ddm-check"><input data-ignore type="checkbox"> Исключить</label></div>').join("")+'</div>');
  const result=await dialog("CombatModuleDDM · заклинание по площади",panel,[{action:"calculate",label:"Рассчитать",default:true,callback:()=>({dc:Number(panel.querySelector("[data-dc]").value),type:panel.querySelector("[data-type]").value,entries:[...panel.querySelectorAll("[data-index]")].map(row=>({i:Number(row.dataset.index),save:Number(row.querySelector("[data-save]").value),damage:Number(row.querySelector("[data-damage]").value),ignore:row.querySelector("[data-ignore]").checked}))})},{action:"cancel",label:"Отмена",callback:()=>null}],{width:690});
  if(!result||typeof result!=="object")return;
  let count=0;
  for(const row of result.entries){
    if(row.ignore||row.save>=result.dc||row.damage<=0)continue;
    const actor=list[row.i]?.actor;if(!actor)continue;
    const s=score({damage:row.damage,maxHP:hpOf(actor),margin:result.dc-row.save,hit:true,area:true},rules());
    if(!s.tier)continue;
    const profile=profileFor(actor),all=library();
    const part=weighted(presentParts(profile).filter(p=>!p.immune&&eligible({library:all,part:p,material:profile.material,type:result.type,tier:s.tier}).length));
    if(!part)continue;
    const review=await chooseWound(actor,profile,part,result.type,"any",s);
    if(review)count++;
  }
  ui.notifications.info("Обработано целей с ранением: "+count);
}
function bindGoalSelect(panel,getPart,profile,initial="any"){
  const type=panel.querySelector("[data-type]"), select=panel.querySelector("[data-intent]");
  function refresh(preferred=select.value){
    const goals=goalsFor({library:library(),part:getPart(),material:profile.material,types:[type.value]});
    select.innerHTML=options({any:INTENTS.any,...goals},preferred in goals?preferred:"any");
  }
  type.addEventListener("change",()=>refresh());
  panel.querySelector("[data-part]")?.addEventListener("change",()=>refresh("any"));
  refresh(initial);
}
async function manualWound(actor,initialPart){
  if(!checkedGM())return;
  const profile=profileFor(actor),parts=presentParts(profile).filter(p=>!p.immune);
  if(!parts.length)return;
  const panel=node('<label>Часть тела<select data-part>'+groupedOptions(parts,initialPart??parts[0].id)+'</select></label><label>Степень<select data-tier>'+options({1:"Лёгкое",2:"Среднее",3:"Тяжёлое"},1)+'</select></label><label>Тип урона<select data-type>'+options(DAMAGE_TYPES,"bludgeoning")+'</select></label><label>Намерение<select data-intent>'+options({any:INTENTS.any},"any")+'</select></label>');
  bindGoalSelect(panel,()=>parts.find(p=>p.id===panel.querySelector("[data-part]").value),profile);
  const val=await dialog("CombatModuleDDM · ручное ранение",panel,[{action:"apply",label:"Выбрать ранение",default:true,callback:()=>({part:panel.querySelector("[data-part]").value,tier:Number(panel.querySelector("[data-tier]").value),type:panel.querySelector("[data-type]").value,intent:panel.querySelector("[data-intent]").value})},{action:"cancel",label:"Отмена",callback:()=>null}],{width:420});
  if(!val||typeof val!=="object")return;
  const part=parts.find(p=>p.id===val.part);
  if(part)await chooseWound(actor,profile,part,val.type,val.intent,{tier:val.tier,points:rules().severity[val.tier-1],precision:0,power:0});
}
async function openWounds(actor){
  if(!actor){ui.notifications.warn("Выберите своего персонажа или токен.");return;}
  if(!game.user.isGM&&!actor.isOwner){ui.notifications.warn("Недостаточно прав.");return;}
  const panel=node('<div class="ddm-editor-head"><img src="'+E(actor.img)+'"><div><b>'+E(actor.name)+'</b><span>Активные ранения</span></div></div><div data-list></div>');
  const list=panel.querySelector("[data-list]");
  if(game.user.isGM){
    const add=node('<button type="button"><i class="fa-solid fa-plus"></i> Назначить ранение вручную</button>');
    add.querySelector("button").onclick=safe(async()=>{await manualWound(actor);render();});panel.append(add);
  }
  function render(){
    const records=wounds(actor);
    list.innerHTML=records.length?records.map(effect=>{const w=effect.getFlag(ID,"wound");return '<article class="ddm-wound"><header><b>'+E(w.partName)+' — '+E(w.name)+'</b><span class="ddm-wound-tier tier-'+w.tier+'">'+E(formatTier(w.tier))+'</span></header><small>'+(w.stabilized?"Стабилизировано · ":"")+'Лечение '+w.progress+'/'+w.days+' дн. · Медицина Сл '+w.medicine+'</small><div class="ddm-progress"><span style="width:'+Math.min(100,w.progress/Math.max(1,w.days)*100)+'%"></span></div>'+(game.user.isGM?'<div class="ddm-inline"><button type="button" data-action="stabilize" data-id="'+E(effect.id)+'" '+(w.stabilized?"disabled":"")+'>Стабилизировать</button><button type="button" data-action="day" data-id="'+E(effect.id)+'">День лечения</button>'+(w.tier===1?'<button type="button" data-action="heal" data-id="'+E(effect.id)+'">Магия</button>':'')+'<button type="button" data-action="remove" data-id="'+E(effect.id)+'" title="Ручное снятие"><i class="fa-solid fa-trash"></i></button></div>':'')+'</article>';}).join(""):"<p>Активных ранений нет.</p>";
    for(const b of list.querySelectorAll("[data-action]"))b.onclick=safe(async()=>{if(!checkedGM())return; const effect=actor.effects.get(b.dataset.id),w=effect?.getFlag(ID,"wound");if(!w)return;
      if(b.dataset.action==="remove"||b.dataset.action==="heal"){await effect.delete();}
      else if(b.dataset.action==="stabilize"){await effect.setFlag(ID,"wound",{...w,stabilized:true});}
      else if(b.dataset.action==="day"){
        const p=node('<p>Подтвердите день медицинского ухода'+(w.tier===3?" у квалифицированного медика или целителя":"")+'.</p><label>Итог проверки Медицины<input type="number" data-roll value="'+w.medicine+'"></label>');
        const val=await dialog("День лечения",p,[{action:"yes",label:"Подтвердить",default:true,callback:()=>Number(p.querySelector("[data-roll]").value)},{action:"cancel",label:"Отмена",callback:()=>null}],{width:390});
        if(typeof val!=="number")return;
        if(val<w.medicine){ui.notifications.warn("Проверка неуспешна: прогресс не изменился.");return;}
        if(w.progress+1>=w.days)await effect.delete();else await effect.setFlag(ID,"wound",{...w,progress:w.progress+1,stabilized:true});
      }render();
    });
  }
  render();await dialog("CombatModuleDDM · ранения",panel,[{action:"close",label:"Закрыть",default:true}],{width:680});
}
async function editLibrary(){
  if(!checkedGM())return;
  const custom=JSON.parse(JSON.stringify(customWounds()));
  const panel=node('<div class="ddm-fields"><label>Поиск<input type="search" data-search placeholder="Название или ID"></label><label>Степень<select data-tier>'+options({all:"Все",1:"Лёгкое",2:"Среднее",3:"Тяжёлое"},"all")+'</select></label></div><div class="ddm-fields"><label>Зона<select data-catalog-group>'+options({all:"Все",...GROUPS},"all")+'</select></label><label>Тип урона<select data-catalog-type>'+options({all:"Все",...DAMAGE_TYPES},"all")+'</select></label><label>Материал<select data-catalog-material>'+options({all:"Все",...MATERIALS},"all")+'</select></label><label>Эффект<select data-catalog-intent>'+options({all:"Все",...INTENTS},"all")+'</select></label></div><label class="ddm-check"><input type="checkbox" data-only> Только пользовательские записи</label><div data-list class="ddm-library-list"></div><div class="ddm-inline"><button type="button" data-prev>Назад</button><span data-page class="ddm-small"></span><button type="button" data-next-page>Вперёд</button></div><button type="button" data-new><i class="fa-solid fa-plus"></i> Новое ранение</button><p class="ddm-small">Изменения встроенных ранений сохраняются как переопределения в мире. Пользовательские ранения доступны в редакторе частей тела.</p>');
  const list=panel.querySelector("[data-list]");
  let page=0;const pageSize=40;
  function render(){
    const q=panel.querySelector("[data-search]").value.toLowerCase(),tier=panel.querySelector("[data-tier]").value,only=panel.querySelector("[data-only]").checked;
    const read=k=>panel.querySelector("[data-catalog-"+k+"]").value;
    const group=read("group"),type=read("type"),material=read("material"),intent=read("intent");
    const entries=libraryWith(custom).filter(w=>(!only||custom.some(c=>c.id===w.id))&&(tier==="all"||Number(tier)===w.tier)&&(!q||(w.name+" "+w.id+" "+w.immediate+" "+w.persistent).toLowerCase().includes(q))&&(group==="all"||w.groups.includes(group)||w.groups.includes("any"))&&(type==="all"||w.types.includes(type)||w.types.includes("any"))&&(material==="all"||w.materials.includes(material)||w.materials.includes("any"))&&(intent==="all"||intent==="any"||w.intent===intent));
    const pages=Math.max(1,Math.ceil(entries.length/pageSize));page=Math.min(page,pages-1);
    panel.querySelector("[data-page]").textContent=(page+1)+" / "+pages;
    panel.querySelector("[data-prev]").disabled=page===0;
    panel.querySelector("[data-next-page]").disabled=page>=pages-1;
    list.innerHTML='<div class="ddm-small">Найдено '+entries.length+'</div>'+entries.slice(page*pageSize,(page+1)*pageSize).map(w=>'<div class="ddm-library-row"><div><b>'+E(w.name)+'</b><small>'+E(formatTier(w.tier))+' · '+E(w.groups.map(g=>GROUPS[g]??g).join(", "))+' · '+E(INTENTS[w.intent]??w.intent)+'</small><div class="ddm-catalog-effect">'+E(w.immediate)+'<br>'+E(w.persistent)+'</div></div><button type="button" data-edit="'+E(w.id)+'" title="Редактировать"><i class="fa-solid fa-pen"></i></button>'+(custom.some(c=>c.id===w.id)?'<button type="button" data-delete="'+E(w.id)+'" title="Сбросить / удалить"><i class="fa-solid fa-trash"></i></button>':'')+'</div>').join("");
    for(const b of list.querySelectorAll("[data-edit]"))b.onclick=safe(()=>editOne(entries.find(x=>x.id===b.dataset.edit)));
    for(const b of list.querySelectorAll("[data-delete]"))b.onclick=()=>{const i=custom.findIndex(w=>w.id===b.dataset.delete);if(i>=0)custom.splice(i,1);render();};
  }
  async function editOne(w){
    const d=w??{id:foundry.utils.randomID(),name:"Новое ранение",tier:1,groups:["core"],types:["any"],materials:["any"],intent:"suppress",weight:50,immediate:"",persistent:"",changes:[],next:""};
    const multi=(items,selected)=>Object.entries(items).map(([k,v])=>'<option value="'+E(k)+'" '+(selected.includes(k)?"selected":"")+'>'+E(v)+'</option>').join("");
    const p=node('<label>ID<input value="'+E(d.id)+'" readonly></label><label>Название<input data-name value="'+E(d.name)+'"></label><div class="ddm-fields"><label>Степень<select data-tier>'+options({1:"Лёгкое",2:"Среднее",3:"Тяжёлое"},d.tier)+'</select></label><label>Вес<input data-weight type="number" min="0" value="'+E(d.weight)+'"></label><label>Категория<select data-intent>'+options(Object.fromEntries(Object.entries(INTENTS).filter(([k])=>k!=="any")),d.intent)+'</select></label><label>Следующее ранение (ID)<input data-next value="'+E(d.next)+'"></label><label>Части тела<select data-groups multiple size="5">'+multi({any:"Любая",...GROUPS},d.groups)+'</select></label><label>Типы урона<select data-types multiple size="5">'+multi({any:"Любой",...DAMAGE_TYPES},d.types)+'</select></label><label>Анатомия<select data-materials multiple size="5">'+multi({any:"Любая",...MATERIALS},d.materials)+'</select></label></div><label>Немедленный эффект<textarea data-immediate rows="2">'+E(d.immediate)+'</textarea></label><label>Эффект до лечения<textarea data-persistent rows="3">'+E(d.persistent)+'</textarea></label><label>Автоматизация штрафов<select data-automation>'+options({category:"По категории и тяжести",none:"Только изменения Active Effect"},d.automationMode??"none")+'</select></label><label>Автоматические изменения скорости<select data-movement>'+options({preserve:"Как в записи",none:"Нет",walk5:"Ходьба −5",walk10:"Ходьба −10",walk15:"Ходьба −15",fly5:"Полёт −5",fly15:"Полёт −15",fly0:"Полёт 0"},"preserve")+'</select></label>');
    const val=await dialog("CombatModuleDDM · ранение",p,[{action:"save",label:"Сохранить запись",default:true,callback:()=>{
      const value=k=>p.querySelector("[data-"+k+"]").value, arr=k=>[...p.querySelector("[data-"+k+"]").selectedOptions].map(o=>o.value);
      let changes=d.changes??[],m=value("movement");
      if(m==="none")changes=[];else if(m!=="preserve"){const [,key,amount]=m.match(/^(walk|fly)(\d+)$/);changes=[{key:"system.attributes.movement."+key,mode:m==="fly0"?5:2,value:String(-Number(amount)),priority:20}];}
      return {...d,name:value("name").trim(),tier:Number(value("tier")),weight:Math.max(0,Number(value("weight"))||0),intent:value("intent"),next:value("next").trim(),groups:arr("groups"),types:arr("types"),materials:arr("materials"),immediate:value("immediate"),persistent:value("persistent"),automationMode:value("automation"),changes};
    }},{action:"cancel",label:"Отмена",callback:()=>null}],{width:620});
    if(!val||typeof val!=="object")return;
    if(!val.name||!val.groups.length||!val.types.length||!val.materials.length){ui.notifications.warn("Нужны название, части тела, типы урона и анатомия.");return;}
    if(!val.groups.includes("any")&&val.groups.some(group=>!zoneIntents({group}).includes(val.intent))){ui.notifications.warn("Эффект не подходит одной из выбранных анатомических зон. Выберите совместимую категорию.");return;}
    const i=custom.findIndex(x=>x.id===val.id);if(i>=0)custom[i]=val;else custom.push(val);render();
  }
  const resetPage=()=>{page=0;render();};
  panel.querySelector("[data-prev]").onclick=()=>{page=Math.max(0,page-1);render();list.scrollTop=0;};
  panel.querySelector("[data-next-page]").onclick=()=>{page++;render();list.scrollTop=0;};
  panel.querySelector("[data-search]").oninput=resetPage;
  panel.querySelector("[data-tier]").onchange=resetPage;
  panel.querySelector("[data-only]").onchange=resetPage;
  for(const field of panel.querySelectorAll("[data-catalog-group],[data-catalog-type],[data-catalog-material],[data-catalog-intent]"))field.onchange=resetPage;
  panel.querySelector("[data-new]").onclick=safe(()=>editOne(null));
  render();
  const result=await dialog("CombatModuleDDM · каталог эффектов",panel,[{action:"save",label:"Сохранить изменения",default:true,callback:()=>true},{action:"cancel",label:"Отмена",callback:()=>false}],{width:650});
  if(result===true){await game.settings.set(ID,"customWounds",{entries:custom});ui.notifications.info("Библиотека сохранена.");}
}
async function editRules(){
  if(!checkedGM())return;
  const r=rules();
  const number=(k,label)=>'<label>'+label+'<input data-'+k+' type="number" min="0" value="'+E(r[k])+'"></label>';
  const array=(k,label)=>'<label>'+label+'<input data-'+k+' value="'+E(r[k].join(", "))+'"></label>';
  const check=(k,label)=>'<label class="ddm-check"><input type="checkbox" data-'+k+' '+(r[k]?"checked":"")+'> '+label+'</label>';
  const panel=node('<div class="ddm-fields">'+number("aim","Бонус прицеливания")+number("critical","ОР за крит")+number("areaReduction","Снижение степени по площади")+array("precision","Пороги точности (3 значения)")+array("damage","Пороги % урона (4 значения)")+array("severity","Пороги степени ОР (3 значения)")+array("days","Дни лечения (3 значения)")+array("medicine","Сл Медицины (3 значения)")+'</div>'+check("enabled","Включить прицельные атаки")+check("areaEnabled","Включить ранения по площади")+check("accumulate","Ухудшать ранения одинаковой степени")+'<p class="ddm-small">Списки чисел разделяются запятой. Пороги идут по возрастанию.</p>');
  const val=await dialog("CombatModuleDDM · правила",panel,[{action:"save",label:"Сохранить",default:true,callback:()=>{
    const el=k=>panel.querySelector("[data-"+k+"]"),out={...r};
    for(const k of ["aim","critical","areaReduction"])out[k]=Number(el(k).value);
    for(const k of ["precision","damage","severity","days","medicine"])out[k]=el(k).value.split(",").map(s=>Number(s.trim()));
    for(const k of ["enabled","areaEnabled","accumulate"])out[k]=el(k).checked;
    return out;
  }},{action:"reset",label:"По умолчанию",callback:()=>DEFAULTS},{action:"cancel",label:"Отмена",callback:()=>null}],{width:610});
  if(!val||typeof val!=="object")return;
  const valid=(k,len,asc=false)=>val[k].length===len&&val[k].every((n,i)=>Number.isFinite(n)&&n>0&&(!asc||i===0||n>val[k][i-1]));
  if(!valid("precision",3,true)||!valid("damage",4,true)||!valid("severity",3,true)||!valid("days",3)||!valid("medicine",3)||["aim","critical","areaReduction"].some(k=>!Number.isInteger(val[k])||val[k]<0)){ui.notifications.warn("Некорректные пороги или значения.");return;}
  await game.settings.set(ID,"rules",val);ui.notifications.info("Настройки сохранены.");
}
