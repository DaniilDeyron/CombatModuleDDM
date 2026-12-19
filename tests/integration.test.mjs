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
  assert.equal(document.querySelectorAll(".ddm-zone").length,12);
  document.querySelector('button[data-part="left-wing"]').click();
  assert.deepEqual(app.parts,["7","-3"]);
  const aim=document.querySelector("[data-aim]");aim.checked=true;aim.dispatchEvent(new window.Event("change",{bubbles:true}));
  assert.deepEqual(app.parts,["7","-1"]);
  hooks.get("dnd5e.postAttackRollConfiguration")([{}],cfg,dlg,msg);
  assert.equal(msg.data.flags.combatmoduleddm.attack.partId,"left-wing");
  assert.equal(msg.data.flags.combatmoduleddm.attack.modifier,-1);
  assert.equal(msg.data.flags.combatmoduleddm.attack.ac,16);
  document.querySelector("[data-normal]").click();
  assert.deepEqual(app.parts,["7"]);
  await app._onRender({},{});assert.equal(document.querySelectorAll(".ddm-attack").length,1);
});
