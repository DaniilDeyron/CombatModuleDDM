/** Original schematic vector anatomy. Coordinates describe game UI only. */
export const TYPE_NAMES = {
  aberration:"Аберрация", beast:"Зверь", celestial:"Небожитель", construct:"Конструкт",
  dragon:"Дракон", elemental:"Элементаль", fey:"Фея", fiend:"Исчадие", giant:"Великан",
  humanoid:"Гуманоид", monstrosity:"Монстр", ooze:"Слизь", plant:"Растение", undead:"Нежить"
};
export const GROUPS = {head:"Голова", eyes:"Глаза", body:"Корпус", arm:"Рука / передняя конечность", hand:"Кисть / хват", leg:"Нога / задняя конечность", wing:"Крыло", tail:"Хвост", core:"Ядро / особая зона", jaw:"Пасть", appendage:"Отросток"};
const part = (id,name,group,penalty,weight,shape,x,y)=>({id,name,group,penalty,weight,shape,x,y,hidden:false,inherit:true,wounds:[]});
const P = part;
const humanoid = [
  P("head","Голова","head",5,8,"M135 23 Q160 7 185 23 L190 53 Q187 75 160 84 Q133 75 130 53Z",160,46),
  P("body","Корпус","body",2,35,"M119 88 Q160 75 201 88 L190 162 Q160 175 130 162Z",160,119),
  P("right-arm","Правая рука","arm",3,15,"M113 89 L94 93 69 153 87 163 117 118Z",99,126),
  P("left-arm","Левая рука","arm",3,15,"M207 89 L226 93 251 153 233 163 203 118Z",221,126),
  P("right-hand","Правая кисть","hand",4,5,"M69 155 L87 164 81 185 64 190 57 178Z",73,173),
  P("left-hand","Левая кисть","hand",4,5,"M251 155 L233 164 239 185 256 190 263 178Z",247,173),
  P("right-leg","Правая нога","leg",3,12,"M130 170 L157 174 151 233 135 286 107 286 121 231Z",133,222),
  P("left-leg","Левая нога","leg",3,12,"M190 170 L163 174 169 233 185 286 213 286 199 231Z",187,222),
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
  P("left-front","Передняя левая лапа","arm",3,12,"M106 145 L130 149 117 207 94 244 74 244 92 203Z",104,191),
  P("right-front","Передняя правая лапа","arm",3,12,"M83 145 L102 151 83 207 60 233 43 233 65 199Z",72,187),
  P("left-hind","Задняя левая лапа","leg",3,12,"M210 150 L238 144 246 189 225 244 202 244 219 191Z",225,193),
  P("right-hind","Задняя правая лапа","leg",3,12,"M187 152 L208 154 207 188 185 230 165 230 184 188Z",188,186),
  P("tail","Хвост","tail",3,8,"M239 111 Q272 117 285 87 L300 64 Q307 112 276 137 L243 143Z",274,112),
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
  P("left-front","Левая передняя лапа","arm",3,9,"M112 144 L91 165 77 196 96 203 121 180 135 150Z",106,172),
  P("right-front","Правая передняя лапа","arm",3,9,"M208 144 L229 165 243 196 224 203 199 180 185 150Z",214,172),
  P("left-hind","Левая задняя лапа","leg",3,9,"M126 207 L96 225 83 260 110 266 145 238Z",113,242),
  P("right-hind","Правая задняя лапа","leg",3,9,"M194 207 L224 225 237 260 210 266 175 238Z",207,242),
  P("eyes","Глаза","eyes",7,1,"M138 68 L153 71 147 77Z M182 68 L167 71 173 77Z",160,73)
];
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
const make = (id,material,parts,accent) => ({id,name:TYPE_NAMES[id]??id,material,parts:clone(parts),accent});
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
  monstrosity:make("monstrosity","organic",beast.map(p=>p.id==="head"?{...p,shape:"M23 117 L39 66 52 88 73 59 94 106 85 138 42 141Z"}:p),"#b3a2cb"),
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
  return {...clone(base),material:MATERIALS[custom.material]?custom.material:base.material,parts:Array.isArray(custom.parts)?clone(custom.parts):clone(base.parts)};
}
export function visibleParts(profile, gm=false) {
  return profile.parts.filter(p=>gm||!p.hidden);
}
export function weighted(items, rng=Math.random) {
  const list=items.filter(i=>Number(i.weight)>0), sum=list.reduce((a,i)=>a+Number(i.weight),0);
  if (!sum) return null;
  let r=rng()*sum;
  return list.find(i=>(r-=Number(i.weight))<0)??list.at(-1);
}
