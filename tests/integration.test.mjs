/** Run with: npm install --no-save linkedom && node --test tests/integration.test.mjs */
import test from "node:test";
import assert from "node:assert/strict";
import {parseHTML} from "linkedom";
const {document,window}=parseHTML("<html><body><form><div id='formula'></div></form></body></html>");
globalThis.document=document;globalThis.window=window;window.innerWidth=1000;window.innerHeight=800;
// linkedom implements select.value as getter-only; browsers expose a setter.
const selectProto=Object.getPrototypeOf(document.createElement("select"));
const descriptor=Object.getOwnPropertyDescriptor(selectProto,"value");
if(descriptor&&!descriptor.set)Object.defineProperty(selectProto,"value",{...descriptor,set(value){for(const o of this.querySelectorAll("option")){if(o.getAttribute("value")===String(value))o.setAttribute("selected","");else o.removeAttribute("selected");}}});
const hooks=new Map(),values={};
globalThis.Hooks={on:(k,cb)=>hooks.set(k,cb),once:(k,cb)=>hooks.set(k,cb)};
const actor={name:"Дракон",img:"",uuid:"Actor.abc",system:{details:{type:{value:"dragon"}},attributes:{ac:{value:16},hp:{max:100}}},getFlag:()=>undefined};
globalThis.game={system:{id:"dnd5e"},settings:{register:(id,k,c)=>values[k]=c.default,get:(id,k)=>values[k]},user:{isGM:true,targets:new Set([{name:actor.name,document:{uuid:"Scene.x.Token.y"},actor}])},combat:null};
await import("../scripts/main.mjs");
hooks.get("init")();

test("native attack config integration: zones, aim, normal, native bonus, metadata",async()=>{
  class Base{
    constructor(){this.form=document.querySelector("form");this.element=this.form;}
    async _onRender(){}
    rebuild(){const roll={parts:[]};dlg.options.buildConfig(cfg,roll,null,0);this.parts=roll.parts;}
  }
  const cfg={subject:{actor:{uuid:"Actor.pc"},item:{name:"Меч"},damage:{parts:[{types:["slashing"]}]}},rolls:[{}],target:16};
  const dlg={applicationClass:Base,options:{buildConfig:(p,r)=>r.parts.push("7")}};
  const msg={data:{flags:{}}};
  hooks.get("dnd5e.preRollAttack")(cfg,dlg,msg);
  const cl=dlg.applicationClass;
  hooks.get("dnd5e.preRollAttackV2")(cfg,dlg,msg);
  assert.equal(dlg.applicationClass,cl);
  const app=new dlg.applicationClass();
  await app._onRender({},{});app.rebuild();
  assert.equal(document.querySelectorAll(".ddm-zone").length,19);
  assert.ok(document.querySelectorAll(".ddm-partgroup").length>=5);
  document.querySelector('button[data-part="eyes"]').click();
  assert.ok(document.querySelector("[data-intent-label]").hidden);
  assert.equal(document.querySelector("[data-fixed]").textContent,"Нарушить зрение");
  document.querySelector('button[data-part="body"]').click();
  assert.equal(document.querySelector("[data-intent-label]").hidden,false);
  assert.deepEqual([...document.querySelectorAll("[data-intent] option")].map(o=>o.value),["any","concentration","weaken","bleed"]);
  document.querySelector("[data-intent]").value="bleed";
  document.querySelector("[data-intent]").dispatchEvent(new window.Event("change",{bubbles:true}));
  document.querySelector('button[data-part="left-knee"]').click();
  assert.equal(document.querySelector("[data-fixed]").textContent,"Ограничить подвижность");
  assert.ok(document.querySelector("[data-intent-label]").hidden);
  document.querySelector('button[data-part="left-wing"]').click();
  assert.deepEqual(app.parts,["7","-5"]);
  const aim=document.querySelector("[data-aim]");aim.checked=true;aim.dispatchEvent(new window.Event("change",{bubbles:true}));
  assert.deepEqual(app.parts,["7","-3"]);
  hooks.get("dnd5e.postAttackRollConfiguration")([{}],cfg,dlg,msg);
  assert.equal(msg.data.flags.combatmoduleddm.attack.partId,"left-wing");
  assert.equal(msg.data.flags.combatmoduleddm.attack.modifier,-3);
  assert.equal(msg.data.flags.combatmoduleddm.attack.intent,"mobility");
  assert.equal(msg.data.flags.combatmoduleddm.attack.ac,16);
  document.querySelector("[data-normal]").click();
  assert.deepEqual(app.parts,["7"]);
  await app._onRender({},{});assert.equal(document.querySelectorAll(".ddm-attack").length,1);
});

test("damage auto-calculates and GM confirms exactly one named effect without chat or description",async()=>{
  const flags=(object)=>({getFlag(ns,k){return k.split(".").reduce((a,p)=>a?.[p],object[ns]);},async setFlag(ns,k,v){(object[ns]??={})[k]=v;}});
  const attack={id:"atk",uuid:"ChatMessage.atk",rolls:[{total:26,isCritical:false,isFumble:false}],...flags({dnd5e:{roll:{type:"attack"},activity:{uuid:"Item.sword.Activity.atk"}},combatmoduleddm:{attack:{targetUuid:"Scene.x.Token.y",targetName:"Дракон",partId:"left-wing",intent:"mobility",damageType:"slashing",ac:16}}})};
  const origin={id:"usage",getAssociatedRolls:()=>[attack],...flags({dnd5e:{}})};
  const dcfg={subject:{uuid:"Item.sword.Activity.atk"},event:{target:{closest:()=>({dataset:{messageId:"usage"}})}}};
  const dmsg={data:{flags:{}}};
  game.messages=new Map([["atk",attack],["usage",origin]]);
  hooks.get("dnd5e.postDamageRollConfiguration")([{}],dcfg,{},dmsg);
  assert.deepEqual(dmsg.data.flags.combatmoduleddm.damageLink,{attackId:"atk",checked:true});
  const damage={id:"dmg",uuid:"ChatMessage.dmg",rolls:[{total:30,options:{type:"slashing"}}],whisper:[],...flags({dnd5e:{roll:{type:"damage"},originatingMessage:"usage",activity:{uuid:"Item.sword.Activity.atk"}},combatmoduleddm:dmsg.data.flags.combatmoduleddm})};
  game.messages.set("dmg",damage);
  game.users=[{id:"gm",isGM:true,active:true}];game.user.id="gm";
  actor.system.attributes.movement={fly:50};
  actor.effects=[];
  actor.calculateDamage=(entries)=>Object.assign(entries.map(x=>({...x,value:x.value/2})),{amount:15});
  actor.createEmbeddedDocuments=async(type,items)=>{for(const item of items)actor.effects.push({...item,getFlag:(ns,k)=>item.flags[ns][k]});return actor.effects;};
  globalThis.fromUuid=async()=>({actor,hidden:false});
  const notices=[];
  globalThis.ui={notifications:{warn:()=>{},error:e=>{throw Error(e);},info:()=>{}}};
  globalThis.ChatMessage={getSpeaker:()=>({alias:"test"}),create:async d=>notices.push(d)};
  globalThis.foundry={utils:{getProperty:(a,k)=>k.split(".").reduce((v,p)=>v?.[p],a)},applications:{api:{DialogV2:{wait:async info=>{
    assert.ok(info.content.textContent.includes("после сопротивлений: 15"));
    return info.buttons.find(b=>b.action==="apply").callback();
  }}}}};
  const render=hooks.get("renderChatMessageHTML");
  const chat=()=>{const el=document.createElement("div");el.innerHTML='<div class="message-content">Native roll</div>';return el;};
  game.user.isGM=false;
  for(const message of [attack,damage]){const el=chat();render(message,el);assert.equal(el.textContent,"Native roll");}
  game.user.isGM=true;
  const manual=chat();render(attack,manual);assert.ok(manual.textContent.includes("Ручной расчёт ранения"));
  const pending=chat();render(damage,pending);assert.ok(pending.textContent.includes("Рассмотреть ранение"));
  await hooks.get("createChatMessage")(damage,{},"player");
  assert.equal(actor.effects.length,1);
  assert.equal(actor.effects[0].getFlag("combatmoduleddm","wound").tier,2);
  assert.equal(actor.effects[0].name,"Левое крыло — Порванное крыло");
  assert.equal(actor.effects[0].description,"");
  assert.deepEqual(actor.effects[0].changes,[{key:"system.attributes.movement.fly",mode:2,value:"-15",priority:20}]);
  assert.equal(notices.length,0);
  for(const message of [attack,damage]){const el=chat();render(message,el);assert.equal(el.textContent,"Native roll");}
  assert.ok(attack.getFlag("combatmoduleddm","review"));
  await hooks.get("createChatMessage")(damage,{},"player");
  assert.equal(actor.effects.length,1);
  assert.equal(notices.length,0);
});

test("GM editor persists a lost arm, restores it and prevents player editing",async()=>{
  const {profileFor,zoneStatus}=await import("../scripts/anatomy.mjs");
  const store={};
  const pc={name:"Орк",img:"",system:{details:{type:{value:"humanoid"}}},effects:[],
    getFlag:(ns,k)=>store[k],setFlag:async(ns,k,v)=>{store[k]=structuredClone(v);},unsetFlag:async(ns,k)=>{delete store[k];},
    createEmbeddedDocuments:async()=>{throw Error("arm loss must not modify movement");}};
  const mod={};game.modules={get:()=>mod};
  hooks.get("ready")();
  game.user.isGM=true;
  let opened=0;
  foundry.applications.api.DialogV2.wait=async info=>{
    opened++;
    const panel=info.content;
    assert.equal(panel.querySelector("[data-name]").value,"Правая рука");
    panel.querySelector("[data-state]").value="missing";
    return info.buttons.find(b=>b.action==="save").callback();
  };
  await mod.api.editAnatomy(pc,"right-arm");
  assert.equal(zoneStatus(profileFor(pc),"right-hand"),"missing");
  assert.equal(opened,1);
  foundry.applications.api.DialogV2.wait=async info=>{
    info.content.querySelector('[data-quick="normal"]').click();
    return info.buttons.find(b=>b.action==="confirm").callback();
  };
  await mod.api.quickZone(pc,"right-arm");
  assert.equal(zoneStatus(profileFor(pc),"right-hand"),"normal");
  game.user.isGM=false;
  await mod.api.editAnatomy(pc,"right-arm");
  assert.equal(opened,1);
  game.user.isGM=true;
});
