/** Original schematic vector anatomy. Coordinates describe game UI only. */
export const TYPE_NAMES = {
  aberration:"Аберрация", beast:"Зверь", celestial:"Небожитель", construct:"Конструкт",
  dragon:"Дракон", elemental:"Элементаль", fey:"Фея", fiend:"Исчадие", giant:"Великан",
  humanoid:"Гуманоид", monstrosity:"Монстр", ooze:"Слизь", plant:"Растение", undead:"Нежить"
};
export const GROUPS = {head:"Голова", eyes:"Глаза", body:"Корпус", arm:"Рука / передняя конечность", hand:"Кисть / хват", paw:"Передняя лапа", leg:"Нога / задняя конечность", knee:"Колено / сустав", foot:"Стопа / задняя лапа", wing:"Крыло", tail:"Хвост", core:"Ядро / особая зона", jaw:"Челюсть / пасть", spine:"Позвоночник", appendage:"Отросток"};
const part = (id,name,group,penalty,weight,shape,x,y)=>({id,name,group,penalty,weight,shape,x,y,hidden:false,inherit:true,wounds:[]});
const P = part;
const humanoid = [
  P("head","Голова","head",5,8,"M135 23 Q160 7 185 23 L190 53 Q187 75 160 84 Q133 75 130 53Z",160,46),
  P("body","Корпус","body",2,35,"M119 88 Q160 75 201 88 L190 162 Q160 175 130 162Z",160,119),
  P("right-arm","Правая рука","arm",3,15,"M113 89 L94 93 69 153 87 163 117 118Z",99,126),
  P("left-arm","Левая рука","arm",3,15,"M207 89 L226 93 251 153 233 163 203 118Z",221,126),
  P("right-hand","Правая кисть","hand",4,5,"M69 155 L87 164 81 185 64 190 57 178Z",73,173),
  P("left-hand","Левая кисть","hand",4,5,"M251 155 L233 164 239 185 256 190 263 178Z",247,173),
  P("right-leg","Правая нога","leg",3,10,"M130 170 L157 174 151 217 126 217Z M125 233 L150 233 135 269 116 269Z",139,200),
  P("left-leg","Левая нога","leg",3,10,"M190 170 L163 174 169 217 194 217Z M195 233 L170 233 185 269 204 269Z",181,200),
  P("right-knee","Правое колено","knee",4,3,"M126 217 L151 217 150 233 125 233Z",138,225),
  P("left-knee","Левое колено","knee",4,3,"M169 217 L194 217 195 233 170 233Z",182,225),
  P("right-foot","Правая стопа","foot",4,3,"M116 269 L135 269 135 285 105 285 106 278Z",121,278),
  P("left-foot","Левая стопа","foot",4,3,"M185 269 L204 269 214 278 215 285 185 285Z",199,278),
  P("spine","Позвоночник","spine",6,2,"M155 90 L165 90 165 162 155 162Z",160,126),
  P("jaw","Челюсть","jaw",5,3,"M142 65 Q160 74 178 65 L171 78 160 82 149 78Z",160,74),
  P("eyes","Глаза","eyes",7,1,"M141 43 Q149 39 155 44 L151 49 141 48Z M165 44 Q171 39 179 43 L179 48 169 49Z",160,45)
];
const wings = [
  P("right-wing","Правое крыло","wing",3,10,"M113 104 Q75 39 13 58 Q49 89 22 165 L81 131 101 167Z",58,100),
  P("left-wing","Левое крыло","wing",3,10,"M207 104 Q245 39 307 58 Q271 89 298 165 L239 131 219 167Z",262,100)
];
const tail = P("tail","Хвост","tail",3,8,"M188 172 Q268 184 267 232 Q260 258 230 253 Q257 231 220 214 L183 196Z",243,220);
const beast = [
  P("head","Голова","head",5,10,"M28 100 L38 72 51 90 75 83 93 107 76 132 44 136 22 119Z",54,107),
  P("jaw","Пасть","jaw",5,4,"M24 121 L48 121 68 130 51 145 27 137Z",42,133),
  P("body","Корпус","body",2,40,"M84 100 Q149 76 229 108 L242 147 Q188 171 91 150Z",162,127),
  P("right-front","Правая передняя конечность","arm",3,9,"M83 145 L102 151 83 207 66 223 50 223 65 199Z",72,187),
  P("right-front-paw","Правая передняя лапа","paw",4,3,"M50 223 L66 223 60 233 43 233Z",55,228),
  P("left-front","Левая передняя конечность","arm",3,9,"M106 145 L130 149 117 207 103 234 85 234 92 203Z",104,191),
  P("left-front-paw","Левая передняя лапа","paw",4,3,"M85 234 L103 234 94 244 74 244Z",88,239),
  P("right-hind","Правая задняя конечность","leg",3,9,"M187 152 L208 154 207 181 185 181Z M183 194 L204 194 185 219 170 219Z",190,165),
  P("right-knee","Правое колено","knee",4,3,"M185 181 L207 181 204 194 183 194Z",195,187),
  P("right-hind-paw","Правая задняя лапа","foot",4,3,"M170 219 L185 219 185 230 165 230Z",175,225),
  P("left-hind","Левая задняя конечность","leg",3,9,"M210 150 L238 144 246 181 220 181Z M221 195 L244 195 225 234 207 234Z",225,170),
  P("left-knee","Левое колено","knee",4,3,"M220 181 L246 181 244 195 221 195Z",233,188),
  P("left-hind-paw","Левая задняя лапа","foot",4,3,"M207 234 L225 234 225 244 202 244Z",213,239),
  P("tail","Хвост","tail",3,8,"M239 111 Q272 117 285 87 L300 64 Q307 112 276 137 L243 143Z",274,112),
  P("spine","Позвоночник","spine",6,2,"M102 104 Q160 88 215 108 L214 117 Q160 98 103 113Z",160,106),
  P("eyes","Глаза","eyes",7,1,"M44 105 Q52 99 60 105 L54 110 45 110Z",52,105)
];
const dragon = [
  P("right-wing","Правое крыло","wing",3,12,"M156 141 Q111 50 34 22 Q68 75 48 106 L90 104 106 136 133 126Z",88,78),
  P("left-wing","Левое крыло","wing",3,12,"M164 141 Q209 50 286 22 Q252 75 272 106 L230 104 214 136 187 126Z",232,78),
  P("tail","Хвост","tail",3,10,"M174 211 Q234 247 289 221 Q273 279 222 270 L154 241Z",234,249),
  P("body","Корпус","body",2,35,"M128 132 Q160 115 192 132 L209 193 Q191 233 160 239 Q129 233 111 193Z",160,185),
  P("head","Голова","head",5,8,"M135 55 L119 28 147 45 160 38 173 45 201 28 185 55 190 83 172 101 148 101 130 83Z",160,68),
  P("jaw","Пасть","jaw",5,4,"M145 88 L175 88 180 106 160 117 140 106Z",160,101),
  P("neck","Шея","body",6,4,"M146 116 L174 116 185 140 135 140Z",160,127),
  P("left-front","Левая передняя конечность","arm",3,8,"M112 144 L91 165 82 183 103 188 121 180 135 150Z",106,172),
  P("right-front","Правая передняя конечность","arm",3,8,"M208 144 L229 165 238 183 217 188 199 180 185 150Z",214,172),
  P("left-front-paw","Левая передняя лапа","paw",4,3,"M82 183 L103 188 96 203 77 196Z",90,193),
  P("right-front-paw","Правая передняя лапа","paw",4,3,"M238 183 L217 188 224 203 243 196Z",230,193),
  P("left-hind","Левая задняя конечность","leg",3,8,"M126 207 L103 219 121 234 145 238Z",126,224),
  P("right-hind","Правая задняя конечность","leg",3,8,"M194 207 L217 219 199 234 175 238Z",194,224),
  P("left-knee","Левое колено","knee",4,3,"M103 219 L121 234 114 247 91 239Z",106,233),
  P("right-knee","Правое колено","knee",4,3,"M217 219 L199 234 206 247 229 239Z",214,233),
  P("left-hind-paw","Левая задняя лапа","foot",4,3,"M91 239 L114 247 110 266 83 260Z",99,254),
  P("right-hind-paw","Правая задняя лапа","foot",4,3,"M229 239 L206 247 210 266 237 260Z",221,254),
  P("spine","Позвоночник","spine",6,2,"M155 145 L165 145 165 229 155 229Z",160,183),
  P("eyes","Глаза","eyes",7,1,"M138 68 L153 71 147 77Z M182 68 L167 71 173 77Z",160,73)
];
// Original manticore silhouette: feline face and mane, bat wings, four segmented legs, scorpion-like tail.
const manticore = [
  P("right-wing","Правое крыло","wing",3,10,"M132 125 Q93 49 22 20 Q45 56 40 96 Q65 81 85 118 L105 109 132 140Z",75,74),
  P("left-wing","Левое крыло","wing",3,10,"M153 128 Q162 36 258 19 Q227 58 249 94 Q216 80 203 121 Q183 103 165 143Z",196,71),
  P("tail","Хвост","tail",3,8,"M234 155 Q293 167 290 118 Q285 77 282 51 L300 51 Q315 96 308 132 Q301 189 234 179Z",288,124),
  P("stinger","Жало хвоста","tail",5,3,"M282 51 L276 33 284 21 301 25 314 43 302 39 300 51Z",295,37),
  P("right-front","Правая передняя конечность","arm",3,8,"M100 167 L122 174 112 213 91 249 71 249 92 211Z",97,212),
  P("right-front-paw","Правая передняя лапа","paw",4,3,"M71 249 L91 249 94 260 63 260 64 254Z",79,255),
  P("right-hind","Правая задняя конечность","leg",3,8,"M195 170 L215 180 207 209 185 209Z M185 222 L205 222 192 250 175 250Z",200,192),
  P("right-knee","Правое колено","knee",4,3,"M185 209 L207 209 205 222 185 222Z",196,216),
  P("right-hind-paw","Правая задняя лапа","foot",4,3,"M175 250 L192 250 195 260 165 260 165 255Z",180,255),
  P("body","Корпус","body",2,31,"M92 131 Q151 103 224 125 Q246 135 249 158 Q243 176 222 186 Q162 191 109 175Z",174,150),
  P("left-front","Левая передняя конечность","arm",3,8,"M123 171 L145 177 138 220 122 268 103 268 112 217Z",125,220),
  P("left-front-paw","Левая передняя лапа","paw",4,3,"M103 268 L122 268 126 280 95 280 96 274Z",111,274),
  P("left-hind","Левая задняя конечность","leg",3,8,"M221 176 L243 168 251 210 229 210Z M229 224 L250 224 239 268 216 268Z",237,190),
  P("left-knee","Левое колено","knee",4,3,"M229 210 L251 210 250 224 229 224Z",239,217),
  P("left-hind-paw","Левая задняя лапа","foot",4,3,"M216 268 L239 268 243 280 209 280 210 274Z",225,274),
  P("neck","Шея и грива","body",5,5,"M84 105 L105 95 116 111 127 114 120 133 134 149 122 166 118 184 97 171 75 180 77 158 61 146Z",99,141),
  P("head","Голова","head",5,8,"M30 112 L27 91 44 100 57 89 73 98 87 91 86 117 Q99 140 74 154 L47 151 Q20 146 20 130Z",57,124),
  P("jaw","Пасть","jaw",5,4,"M25 134 Q48 145 74 134 L80 144 Q70 160 49 161 L28 150Z",50,149),
  P("spine","Позвоночник","spine",6,2,"M132 136 Q175 118 223 137 L221 145 Q175 129 133 145Z",176,137),
  P("eyes","Глаза","eyes",7,1,"M33 120 Q43 113 48 120 L42 125Z M61 120 Q69 113 77 120 L68 125Z",56,120)
];
// Thin engraved details are drawn inside their own selectable region.
const mantleDetails={
  "right-wing":"M132 125 Q79 70 40 96 M105 109 Q80 65 22 20",
  "left-wing":"M153 128 Q195 62 249 94 M183 103 Q219 56 258 19",
  "body":"M127 144 Q165 120 218 141 M130 166 Q177 179 221 161",
  "neck":"M85 108 L93 134 82 150 M107 114 L112 142 100 167",
  "head":"M47 101 L46 110 M68 99 L70 109 M48 127 Q56 133 62 127",
  "jaw":"M31 143 Q50 150 73 142 M41 145 L43 150 M63 145 L61 150",
  "tail":"M278 156 L291 172 M292 134 L306 139 M290 111 L307 112 M285 83 L303 80 M284 60 L300 59",
  "stinger":"M284 32 Q295 30 304 38",
  "left-front-paw":"M105 272 L105 279 M113 272 L113 279",
  "right-front-paw":"M72 253 L72 259 M80 253 L80 259",
  "left-hind-paw":"M219 272 L219 279 M229 272 L229 279",
  "right-hind-paw":"M174 253 L174 259 M183 253 L183 259"
};
for(const p of manticore)if(mantleDetails[p.id])p.detail=mantleDetails[p.id];
const ooze = [
  P("body","Масса","body",1,60,"M28 216 Q10 177 45 155 Q45 79 119 99 Q151 22 203 113 Q276 97 268 159 Q316 198 281 235 Q151 278 28 216Z",155,182),
  P("left-lobe","Левый отросток","appendage",3,15,"M44 157 Q-3 126 20 99 Q32 85 62 134Z",32,135),
  P("right-lobe","Правый отросток","appendage",3,15,"M261 156 Q319 110 307 91 Q280 72 250 130Z",284,122),
  P("core","Ядро","core",6,10,"M160 129 L185 153 160 181 135 153Z",160,154)
];
const aberration = [
  P("body","Тело","body",2,40,"M90 113 Q160 40 230 113 Q257 172 216 208 Q160 244 104 208 Q63 168 90 113Z",160,175),
  P("eyes","Центральный глаз","eyes",5,10,"M117 138 Q160 103 203 138 Q160 173 117 138Z",160,139),
  P("upper-left","Верхний левый отросток","appendage",4,10,"M112 113 Q51 94 63 37 L80 25 Q70 82 130 95Z",81,70),
  P("upper-right","Верхний правый отросток","appendage",4,10,"M208 113 Q269 94 257 37 L240 25 Q250 82 190 95Z",239,70),
  P("left-lower","Левое щупальце","appendage",3,15,"M104 185 Q25 181 36 245 L52 269 Q42 218 121 213Z",66,219),
  P("right-lower","Правое щупальце","appendage",3,15,"M216 185 Q295 181 284 245 L268 269 Q278 218 199 213Z",254,219)
];
const plant = [
  P("crown","Крона","head",5,10,"M160 12 L184 45 221 35 217 67 254 77 211 109 160 90 109 109 66 77 103 67 99 35 136 45Z",160,57),
  P("body","Ствол","body",2,40,"M137 86 L183 86 199 226 121 226Z",160,158),
  P("left-branch","Левая ветвь","arm",3,15,"M132 128 L86 96 49 104 18 85 27 119 85 125 127 159Z",76,117),
  P("right-branch","Правая ветвь","arm",3,15,"M188 128 L234 96 271 104 302 85 293 119 235 125 193 159Z",244,117),
  P("roots","Корни","leg",3,20,"M138 212 L182 212 209 252 270 282 212 278 174 250 160 286 146 250 108 278 50 282 111 252Z",160,253)
];
const elemental = [
  P("head","Верхний вихрь","head",5,10,"M136 30 Q147 49 159 17 Q178 52 190 36 Q211 64 186 87 L134 87 Q109 64 136 30Z",160,59),
  P("body","Стихийная форма","body",2,35,"M129 88 Q160 76 191 88 L212 154 Q184 194 160 185 Q136 194 108 154Z",160,132),
  P("left-arm","Левый поток","arm",3,15,"M112 97 Q64 66 26 115 Q73 101 63 164 L112 144Z",72,121),
  P("right-arm","Правый поток","arm",3,15,"M208 97 Q256 66 294 115 Q247 101 257 164 L208 144Z",248,121),
  P("base","Нижний вихрь","leg",3,15,"M121 178 Q207 180 188 217 Q157 235 177 276 Q112 249 137 217Z",157,218),
  P("core","Стихийное ядро","core",6,10,"M160 110 L177 134 160 157 143 134Z",160,134)
];
const core = P("core","Ядро","core",6,5,"M160 105 L177 123 160 141 143 123Z",160,123);
const clone = v => JSON.parse(JSON.stringify(v));
export const DEFAULT_PENALTIES={head:6,eyes:7,body:5,arm:5,hand:7,paw:7,leg:5,knee:6,foot:7,wing:5,tail:5,core:7,jaw:7,spine:7,appendage:5};
export function defaultPenalty(p){
  if(p.id==="neck"||p.id==="stinger")return 7;
  if(/(?:shoulder|elbow)/.test(p.id))return 6;
  return DEFAULT_PENALTIES[p.group]??5;
}
export const clampPenalty=(value,fallback=5)=>Number.isFinite(Number(value))&&value!==null&&value!==""?Math.max(5,Math.min(7,Math.round(Number(value)))):fallback;
function inferredParent(p,parts){
  const id=p.id,side=id.match(/^(left|right)-/)?.[1];
  const choices=id==="eyes"||id==="jaw"?["head"]:id==="stinger"?["tail"]:side&&p.group==="hand"?[side+"-arm"]:side&&p.group==="paw"?[side+"-front"]:side&&p.group==="knee"?[side+"-leg",side+"-hind"]:side&&p.group==="foot"?[side+"-knee",side+"-leg",side+"-hind"]:[];
  return choices.find(id=>parts.some(p=>p.id===id))??"";
}
export function normalizeParts(parts,{legacy=false,base=[]}={}){
  return clone(parts).map(p=>{
    const previous=base.find(x=>x.id===p.id);
    // Existing custom values in the new range are retained unless they were an old template default.
    const penalty=legacy&&previous&&p.penalty===previous.legacyPenalty?defaultPenalty(p):clampPenalty(p.penalty,defaultPenalty(p));
    const parentId=Object.hasOwn(p,"parentId")?p.parentId:inferredParent(p,parts);
    return {...p,penalty,parentId:parts.some(q=>q.id===parentId&&q.id!==p.id)?parentId:"",state:["missing","blocked","removed"].includes(p.state)?p.state:"normal"};
  });
}
const make = (id,material,parts,accent) => ({id,name:TYPE_NAMES[id]??id,material,parts:normalizeParts(parts.map(p=>({...p,legacyPenalty:p.penalty,penalty:defaultPenalty(p)}))),accent});
export const PROFILES = {
  humanoid:make("humanoid","organic",humanoid,"#a7b9c8"),
  giant:make("giant","organic",humanoid.map(p=>({...p,shape:p.id==="body"?"M105 85 Q160 70 215 85 L192 165 Q160 180 128 165Z":p.shape})),"#b49d83"),
  beast:make("beast","organic",beast,"#b9a17d"),
  dragon:make("dragon","organic",dragon,"#9bad83"),
  celestial:make("celestial","organic",[...wings,...humanoid],"#d5c18b"),
  fey:make("fey","organic",[...wings.map(p=>({...p,shape:p.shape.replace("165","194")})),...humanoid],"#96cabc"),
  fiend:make("fiend","organic",[...wings,tail,...humanoid],"#bc8983"),
  construct:make("construct","solid",[...humanoid,core],"#b4b9c7"),
  undead:make("undead","undead",humanoid,"#a8b3ac"),
  monstrosity:make("monstrosity","organic",manticore,"#c5a77d"),
  aberration:make("aberration","organic",aberration,"#b5a0c7"),
  ooze:make("ooze","amorphous",ooze,"#a2cda2"),
  plant:make("plant","plant",plant,"#97b38a"),
  elemental:make("elemental","energy",elemental,"#9ac8e0")
};
export const MATERIALS = {organic:"Органика",solid:"Конструкт",undead:"Нежить",amorphous:"Аморфное",plant:"Растение",energy:"Энергия"};
export function creatureType(actor) {
  if (!actor) return "humanoid";
  const raw = actor.system?.details?.type;
  const value = (typeof raw === "string" ? raw : raw?.value)?.toLowerCase?.();
  return PROFILES[value] ? value : "humanoid";
}
export function profileFor(actor) {
  const custom = actor?.getFlag?.("combatmoduleddm","anatomy");
  const base = PROFILES[custom?.template]??PROFILES[creatureType(actor)];
  if (!custom) return clone(base);
  return {...clone(base),material:MATERIALS[custom.material]?custom.material:base.material,parts:Array.isArray(custom.parts)?normalizeParts(custom.parts,{legacy:custom.schema!==2,base:base.parts}):clone(base.parts)};
}
export const SECTION_NAMES={head:"Голова и органы чувств",body:"Корпус",upper:"Верхние / передние конечности",lower:"Нижние / задние конечности",wing:"Крылья",tail:"Хвост",special:"Особые зоны"};
export function sectionFor(part){
  if(["head","eyes","jaw"].includes(part.group))return "head";
  if(["body","spine"].includes(part.group))return "body";
  if(["arm","hand","paw"].includes(part.group))return "upper";
  if(["leg","knee","foot"].includes(part.group))return "lower";
  if(part.group==="wing")return "wing";
  if(part.group==="tail")return "tail";
  return "special";
}
export function groupedParts(parts){
  return Object.entries(SECTION_NAMES).map(([id,name])=>({id,name,parts:parts.filter(p=>sectionFor(p)===id)})).filter(g=>g.parts.length);
}
/** Resolved state follows the parent chain; restoring a parent does not heal
 * a child that was independently lost. Defensive cycle handling fails closed. */
export function zoneStatus(profile,id){
  const byId=new Map(profile.parts.map(p=>[p.id,p]));
  const seen=new Set();let hidden=false,blocked=false;
  for(let p=byId.get(id);p;p=byId.get(p.parentId)){
    if(seen.has(p.id))return "blocked";
    seen.add(p.id);
    if(p.state==="removed"||p.state==="missing")return p.state;
    hidden ||= !!p.hidden;
    blocked ||= p.state==="blocked";
  }
  return hidden?"hidden":blocked?"blocked":"normal";
}
export function canSetParent(parts,id,parentId){
  if(!parentId)return true;
  const byId=new Map(parts.map(p=>[p.id,p]));
  const seen=new Set([id]);
  for(let key=parentId;key;key=byId.get(key)?.parentId){
    if(seen.has(key)||!byId.has(key))return false;
    seen.add(key);
  }
  return true;
}
export function visibleParts(profile,gm=false,{editor=false}={}){
  return profile.parts.filter(p=>{
    const status=zoneStatus(profile,p.id);
    return editor||status!=="removed"&&status!=="missing"&&(gm||status!=="hidden");
  });
}
export function attackableParts(profile){
  return profile.parts.filter(p=>zoneStatus(profile,p.id)==="normal"&&!p.immune);
}
export function presentParts(profile){
  return profile.parts.filter(p=>!["missing","removed"].includes(zoneStatus(profile,p.id)));
}
export function isPresent(profile,id){return presentParts(profile).some(p=>p.id===id);}
export function setZoneState(profile,id,state){
  if(!["normal","missing","blocked","removed"].includes(state))throw new Error("Недопустимое состояние зоны.");
  const part=profile.parts.find(p=>p.id===id);
  if(!part)throw new Error("Зона не найдена.");
  part.state=state;
  return profile;
}
export function anatomyFlag(profile){return {schema:2,template:profile.id,material:profile.material,parts:clone(profile.parts)};}

export function weighted(items, rng=Math.random) {
  const list=items.filter(i=>Number(i.weight)>0), sum=list.reduce((a,i)=>a+Number(i.weight),0);
  if (!sum) return null;
  let r=rng()*sum;
  return list.find(i=>(r-=Number(i.weight))<0)??list.at(-1);
}
