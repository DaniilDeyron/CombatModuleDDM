import {GROUPS,visibleParts,groupedParts,attackableParts,zoneStatus} from "./anatomy.mjs";
import {INTENTS,goalsFor,LIBRARY} from "./rules.mjs";
export const escapeHTML=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const E=escapeHTML;
export function node(html,cls="ddm"){
  const el=document.createElement("div");el.className=cls;el.innerHTML=html;return el;
}
export const options=(entries,selected)=>Object.entries(entries).map(([k,v])=>'<option value="'+E(k)+'" '+(String(k)===String(selected)?"selected":"")+'>'+E(v)+'</option>').join("");
export function groupedOptions(parts,selected){
  return groupedParts(parts).map(g=>'<optgroup label="'+E(g.name)+'">'+g.parts.map(p=>'<option value="'+E(p.id)+'" '+(p.id===selected?"selected":"")+'>'+E(p.name)+'</option>').join("")+'</optgroup>').join("");
}
export async function dialog(title,content,buttons,{width=650}={}){
  const Dialog=foundry.applications.api.DialogV2;
  return Dialog.wait({window:{title,icon:"fa-solid fa-crosshairs"},position:{width},content,buttons,rejectClose:false,modal:false});
}
export function anatomySvg(profile,gm=false,{editor=false,tiers={}}={}){
  const rects=visibleParts(profile,gm,{editor}).map(p=>{
    const status=zoneStatus(profile,p.id), disabled=!editor&&(status!=="normal"||p.immune);
    const title=E(p.name+" · −"+p.penalty);
    // shapes are from trusted templates; user-generated regions only use circles.
    const shape=p.shape&&/^[MLQZCHVAmlqzchva0-9.,\s-]+$/.test(p.shape)?'<path d="'+E(p.shape)+'"/>':'<circle cx="'+Number(p.x??160)+'" cy="'+Number(p.y??150)+'" r="'+Math.max(5,Math.min(50,Number(p.radius)||13))+'"/>';
    const detail=p.detail&&/^[MLQZCHVAmlqzchva0-9.,\s-]+$/.test(p.detail)?'<path class="ddm-engrave" d="'+E(p.detail)+'"/>':"";
    const dx=Number(p.dx)||0,dy=Number(p.dy)||0,scale=Number(p.scale)||1,x=Number(p.x)||160,y=Number(p.y)||150;
    const transform=p.shape?' transform="translate('+dx+' '+dy+') translate('+x+' '+y+') scale('+scale+') translate('+(-x)+' '+(-y)+')"':"";
    return '<g class="ddm-zone status-'+status+(disabled?' is-disabled':'')+([1,2,3].includes(Number(tiers[p.id]))?' wound-tier-'+Number(tiers[p.id]):'')+'" role="button" tabindex="'+(disabled?-1:0)+'" aria-disabled="'+disabled+'" aria-label="'+title+'" data-part="'+E(p.id)+'"'+transform+'><title>'+title+'</title>'+shape+detail+'</g>';
  }).join("");
  return '<svg class="ddm-map" viewBox="0 0 320 300" xmlns="http://www.w3.org/2000/svg" aria-label="Схема анатомии"><g class="ddm-grid"><path d="M10 150 H310 M160 12 V288" fill="none"/><circle cx="160" cy="150" r="119" fill="none"/><circle cx="160" cy="150" r="90" fill="none"/></g><g style="--anatomy-accent:'+E(/^#[0-9a-f]{6}$/i.test(profile.accent)?profile.accent:"#a7b9c8")+'">'+rects+'</g></svg>';
}
export function attackPanel({profile,target,aimBonus,state,onChange,gm=false,aimSpent=false,library=LIBRARY,damageTypes=[],onEdit,onZone,tiers={}}){
  const parts=attackableParts(profile);
  const getGoals=p=>goalsFor({library,part:p,material:profile.material,types:damageTypes});
  const byPart=new Map(parts.map(p=>[p.id,getGoals(p)]));
  const panel=node('<div class="ddm-target"><img alt="" src="'+E(target.img??"")+'"><div><strong>'+E(target.name)+'</strong><span>'+E(profile.name)+' · карта попадания</span></div><button type="button" data-normal class="ddm-normal">Обычная атака</button>'+(gm&&onEdit?'<button type="button" data-edit class="ddm-edit-anatomy" title="Редактор анатомии"><i class="fa-solid fa-gear"></i></button>':"")+'</div><div class="ddm-attack-grid"><div class="ddm-map-wrap">'+anatomySvg(profile,gm,{tiers})+'<div class="ddm-map-tip">Наведите на зону, затем нажмите</div></div><div class="ddm-selection"><div class="ddm-partlist">'+groupedParts(parts).map(g=>'<section class="ddm-partgroup"><h4>'+E(g.name)+'</h4>'+g.parts.map(p=>'<button type="button" data-part="'+E(p.id)+'"><span>'+E(p.name)+'</span><b>−'+E(p.penalty)+'</b></button>').join("")+'</section>').join("")+'</div><div class="ddm-picked"><strong data-label></strong><span data-mod></span></div><div class="ddm-tactic" data-tactic hidden><label data-intent-label>Тактическая цель<select data-intent></select></label><div data-fixed class="ddm-fixed-intent"></div></div><label class="ddm-check"><input type="checkbox" data-aim> Прицелиться (+ '+aimBonus+') за бонусное действие'+(aimSpent?' — уже использовано в этом ходу':'')+'</label></div></div>','ddm ddm-attack');
  const label=panel.querySelector("[data-label]"), mod=panel.querySelector("[data-mod]"), intent=panel.querySelector("[data-intent]"), aim=panel.querySelector("[data-aim]");
  function refresh(){
    const p=parts.find(x=>x.id===state.partId);
    label.textContent=p?.name??"Обычная атака";
    const value=p?-p.penalty+(state.aim?aimBonus:0):0;
    mod.textContent=(value>0?"+":"")+value+" к броску";
    const goals=byPart.get(p?.id)??{}, keys=Object.keys(goals);
    const tactic=panel.querySelector("[data-tactic]"), choice=panel.querySelector("[data-intent-label]"), fixed=panel.querySelector("[data-fixed]");
    tactic.hidden=!p;choice.hidden=keys.length<2;fixed.hidden=keys.length>=2;
    state.intent=keys.length===1?keys[0]:keys.includes(state.intent)?state.intent:"any";
    intent.innerHTML=options({any:INTENTS.any,...goals},state.intent);
    intent.disabled=!p||keys.length<2;
    fixed.textContent=keys.length?Object.values(goals)[0]:"Нет совместимых ранений";
    aim.disabled=!p||aimSpent; aim.checked=!!state.aim&&!!p&&!aimSpent;
    const tip=panel.querySelector(".ddm-map-tip");
    tip.textContent=p?p.name+" · "+(Object.values(goals).join(" / ")||"Нет совместимых ранений"):"Наведите на зону, затем нажмите";
    panel.querySelectorAll("[data-part]").forEach(el=>{const selected=!!p&&el.dataset.part===p.id;el.classList.toggle("is-selected",selected);el.setAttribute("aria-pressed",String(selected));});
    panel.querySelector("[data-normal]").classList.toggle("is-selected",!p);
  }
  const choose=id=>{if(id&&!parts.some(p=>p.id===id))return;if(state.partId!==id)state.intent="any";state.partId=id; if(!id){state.aim=false;state.intent="any";} refresh();panel.querySelector('.ddm-partlist button.is-selected')?.scrollIntoView?.({block:"nearest"});onChange();};
  for(const el of panel.querySelectorAll("[data-part]")){
    el.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();choose(el.dataset.part);});
    if(gm&&onZone)el.addEventListener("contextmenu",e=>{e.preventDefault();e.stopPropagation();onZone(el.dataset.part);});
    el.addEventListener("pointerenter",()=>{
      panel.querySelectorAll("[data-part]").forEach(x=>x.classList.toggle("is-hover",x.dataset.part===el.dataset.part));
      const p=parts.find(x=>x.id===el.dataset.part);
      if(!p){panel.querySelector(".ddm-map-tip").textContent="Зона недоступна";return;}
      const goals=Object.values(byPart.get(p.id)??{});
      panel.querySelector(".ddm-map-tip").textContent=p.name+" · −"+p.penalty+" · "+(goals.join(" / ")||"Нет совместимых ранений");
    });
    el.addEventListener("pointerleave",()=>{panel.querySelectorAll(".is-hover").forEach(x=>x.classList.remove("is-hover"));refresh();});
    if(el.tagName.toLowerCase()==="g")el.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();choose(el.dataset.part);}});
  }
  panel.querySelector("[data-normal]").onclick=()=>choose("");
  const edit=panel.querySelector("[data-edit]");if(edit)edit.onclick=e=>{e.stopPropagation();onEdit();};
  intent.onchange=e=>{e.stopPropagation();state.intent=intent.value;onChange();};
  aim.onchange=e=>{e.stopPropagation();state.aim=aim.checked;refresh();onChange();};
  refresh();
  return panel;
}
