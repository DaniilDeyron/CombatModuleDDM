import {weighted} from "./anatomy.mjs";
export const DEFAULTS={precision:[5,10,15],damage:[5,10,20,35],severity:[2,4,6],aim:2,critical:1,areaReduction:1,accumulate:true,days:[1,3,10],medicine:[10,15,20],enabled:true,areaEnabled:true};
export const TIERS=["Без ранения","Лёгкое","Среднее","Тяжёлое"];
export const DAMAGE_TYPES={slashing:"Рубящий",piercing:"Колющий",bludgeoning:"Дробящий",fire:"Огонь",cold:"Холод",lightning:"Электричество",acid:"Кислота",poison:"Яд",necrotic:"Некротический",radiant:"Излучение",force:"Силовое поле",thunder:"Звук",psychic:"Психический",other:"Другой"};
export const INTENTS={any:"Любое ранение",weaken:"Ослабление",disarm:"Обезоруживание",mobility:"Мобильность",disorient:"Дезориентация",concentration:"Концентрация",suppress:"Подавление",bleed:"Кровотечение"};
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
const effects={
  head:[
    ["Сбитый ритм","disorient","До начала следующего хода цель теряет реакции.","Затруднено сосредоточение."],
    ["Дезориентация","disorient","Помеха на следующую атаку.","Помеха на проверки Восприятия."],
    ["Тяжёлая дезориентация","disorient","Цель ошеломлена до конца своего следующего хода.","Помеха на проверки Восприятия и инициативу."]
  ],
  eyes:[
    ["Размытое зрение","disorient","Помеха на следующую проверку Восприятия.","Зрение затруднено."],
    ["Нарушенное зрение","disorient","Помеха на следующую дистанционную атаку.","Помеха на проверки Восприятия, зависящие от зрения."],
    ["Потеря чёткости зрения","disorient","Ослепление до конца следующего хода.","Ограничение зрения по решению мастера."]
  ],
  body:[
    ["Сбитое дыхание","concentration","Помеха на следующую проверку концентрации.","До лечения дыхание затруднено."],
    ["Нарушение дыхания","concentration","Помеха на проверку концентрации.","Нельзя совершать Рывок."],
    ["Тяжёлое повреждение корпуса","concentration","Проверка концентрации с помехой.","Помеха на проверки Телосложения при нагрузке."]
  ],
  arm:[
    ["Ослабленная конечность","weaken","−2 к следующей атаке этой конечностью.","Сложнее выполнять точные действия."],
    ["Повреждение конечности","weaken","Цель выпускает предмет по решению мастера.","−2 к атакам этой конечностью."],
    ["Недееспособная конечность","weaken","Цель роняет удерживаемое этой конечностью.","Конечность не может выполнять обычные действия."]
  ],
  hand:[
    ["Ослабший хват","disarm","Помеха на следующую проверку удержания.","Затруднён хват."],
    ["Нарушение хвата","disarm","Роняет один удерживаемый предмет.","Действия этой кистью с помехой."],
    ["Утрата хвата","disarm","Роняет предмет из повреждённой кисти.","Кисть не может удерживать предметы."]
  ],
  leg:[
    ["Сбитый шаг","mobility","Нельзя совершить Рывок до начала следующего хода.","Скорость ходьбы −5 футов."],
    ["Нарушенная опора","mobility","Цель падает ничком, если подвержена этому состоянию.","Скорость ходьбы −10 футов."],
    ["Тяжёлая травма опоры","mobility","Цель падает ничком, если подвержена этому состоянию.","Скорость ходьбы −15 футов."]
  ],
  knee:[
    ["Скованность сустава","mobility","До следующего хода нельзя совершить Рывок.","Скорость ходьбы −5 футов."],
    ["Нестабильное колено","mobility","Цель падает ничком, если применимо.","Скорость ходьбы −10 футов."],
    ["Утрата опоры сустава","mobility","Цель падает ничком, если применимо; не может совершить Рывок.","Скорость ходьбы −15 футов."]
  ],
  foot:[
    ["Болезненная опора","mobility","Следующая проверка Акробатики с помехой.","Скорость ходьбы −5 футов."],
    ["Нарушение шага","mobility","Нельзя совершить Рывок до конца следующего хода.","Скорость ходьбы −10 футов."],
    ["Утрата устойчивости","mobility","Цель падает ничком, если применимо.","Скорость ходьбы −15 футов."]
  ],
  paw:[
    ["Ослабленная лапа","mobility","Следующая атака лапой с −2.","Скорость ходьбы −5 футов."],
    ["Повреждённая лапа","weaken","Помеха на следующую атаку этой лапой.","Скорость ходьбы −10 футов."],
    ["Недееспособная лапа","suppress","Одна атака этой лапой недоступна.","Скорость ходьбы −15 футов."]
  ],
  wing:[
    ["Сбитый полёт","mobility","Цель теряет 10 футов высоты по решению мастера.","Скорость полёта −5 футов."],
    ["Повреждённое крыло","mobility","Цель вынуждена снизиться.","Скорость полёта −15 футов."],
    ["Недееспособное крыло","mobility","Цель не может продолжать обычный полёт.","Скорость полёта 0."]
  ],
  tail:[
    ["Нарушение равновесия","mobility","Следующая проверка Акробатики с помехой.","Маневрирование затруднено."],
    ["Ослабление хвоста","suppress","Цель не может совершать реакцию хвостом до начала хода.","−2 к атакам хвостом."],
    ["Недееспособный хвост","suppress","Теряет связанные с хвостом реакции.","Атаки хвостом недоступны."]
  ],
  core:[
    ["Нестабильность ядра","suppress","Одна связанная реакция недоступна до следующего хода.","Работа ядра нарушена."],
    ["Сбой ядра","suppress","Связанная способность не перезаряжается на следующем ходу.","Связанная способность ослаблена по решению мастера."],
    ["Разрушение функции ядра","suppress","Связанная способность отключается.","Связанная способность недоступна до лечения."]
  ],
  jaw:[
    ["Ослабленная пасть","suppress","−2 к следующей атаке укусом.","Укус затруднён."],
    ["Повреждение пасти","suppress","Не может совершать укус до следующего хода.","Атаки укусом с помехой."],
    ["Недееспособная пасть","suppress","Теряет связанные с пастью реакции.","Укусы недоступны."]
  ],
  appendage:[
    ["Ослабленный отросток","weaken","−2 к следующей атаке отростком.","Точные действия затруднены."],
    ["Сбой отростка","suppress","Теряет одну связанную реакцию.","−2 к атакам отростком."],
    ["Недееспособный отросток","suppress","Прерывает связанное действие.","Связанные атаки недоступны."]
  ]
};
const materialNames={
  organic:{slashing:["Порез","Глубокая рана","Тяжёлое рассечение"],piercing:["Прокол","Проникающая рана","Тяжёлое повреждение"],bludgeoning:["Ушиб","Тяжёлый ушиб","Перелом / травма"],fire:["Ожог","Глубокий ожог","Тяжёлый ожог"],cold:["Онемение","Обморожение","Тяжёлое обморожение"],lightning:["Спазм","Сильный спазм","Нарушение функции"],acid:["Раздражение","Кислотный ожог","Тяжёлый кислотный ожог"],necrotic:["Ослабление","Некротическая рана","Тяжёлая некротическая травма"],radiant:["Лучевой ожог","Лучевая травма","Тяжёлая лучевая травма"],force:["Удар энергии","Сильный удар энергии","Тяжёлая энергетическая травма"],thunder:["Потрясение","Контузия","Тяжёлая контузия"]},
  solid:{any:["Скол","Трещина","Разлом"]},undead:{any:["Повреждение","Нарушение целостности","Разрушение"]},
  amorphous:{any:["Рябь формы","Деформация","Распад формы"]},plant:{any:["Повреждение волокон","Надлом","Разрушение волокон"]},energy:{any:["Возмущение","Рассеивание","Потеря связности"]}
};
function movementChange(group,tier){
  if(["leg","knee","foot","paw"].includes(group))return [{key:"system.attributes.movement.walk",mode:2,value:String(-5*tier),priority:20}];
  if(group==="wing")return [{key:"system.attributes.movement.fly",mode:tier===3?5:2,value:String(tier===3?0:tier===2?-15:-5),priority:20}];
  return [];
}
export const LIBRARY=[];
for(const [material,damageMap] of Object.entries(materialNames)){
  for(const [type,names] of Object.entries(damageMap)){
    for(const [group,rows] of Object.entries(effects)){
      rows.forEach(([label,intent,immediate,persistent],i)=>{
        const id=material+"-"+type+"-"+group+"-"+(i+1);
        LIBRARY.push({id,name:names[i]+" — "+label.toLowerCase(),groups:[group],types:[type],materials:[material],tier:i+1,intent,weight:60,immediate,persistent,changes:movementChange(group,i+1),next:i<2?material+"-"+type+"-"+group+"-"+(i+2):""});
      });
    }
  }
}
for(const type of ["slashing","piercing"]){
  for(const group of ["arm","hand","leg","knee","foot","paw","body","tail","wing"]){
    for(let tier=1;tier<=3;tier++){
      const id="bleed-"+type+"-"+group+"-"+tier;
      LIBRARY.push({id,name:["Поверхностное кровотечение","Кровоточащая рана","Тяжёлое кровотечение"][tier-1],groups:[group],types:[type],materials:["organic"],tier,intent:"bleed",weight:40,immediate:"До стабилизации: "+["1d4","1d6","2d4"][tier-1]+" урона в начале хода (мастер применяет вручную).",persistent:"Травма требует лечения; кровотечение можно стабилизировать отдельно.",changes:[],next:tier<3?"bleed-"+type+"-"+group+"-"+(tier+1):""});
    }
  }
}
// Alternate tactical outcomes for the same severity and damage type.
for (const type of ["slashing","piercing","bludgeoning","fire","cold","lightning","acid","force","thunder"]){
  for (const group of ["arm","hand"]){
    for(let tier=1;tier<=3;tier++){
      const id="grip-"+type+"-"+group+"-"+tier;
      LIBRARY.push({id,name:["Ненадёжный хват","Сорванный хват","Утрата функции хвата"][tier-1],groups:[group],types:[type],materials:["organic"],tier,intent:"disarm",weight:40,immediate:["Следующее удержание с помехой.","Роняет один удерживаемый предмет.","Роняет удерживаемый предмет."][tier-1],persistent:["Хват ослаблен.","Помеха на действия хватом.","Не может удерживать предмет этой конечностью."][tier-1],changes:[],next:tier<3?"grip-"+type+"-"+group+"-"+(tier+1):""});
    }
  }
}
// Same-intent alternatives in common zones.
for (const type of ["slashing","piercing","bludgeoning","fire","cold","lightning"]){
  for(let tier=1;tier<=3;tier++){
    const id="balance-"+type+"-"+tier;
    LIBRARY.push({id,name:["Неуверенная опора","Потеря равновесия","Нарушение подвижности"][tier-1],groups:["leg"],types:[type],materials:["organic"],tier,intent:"mobility",weight:35,immediate:["Нельзя совершать Рывок до следующего хода.","Нельзя совершать Рывок до конца следующего хода.","Цель падает ничком."][tier-1],persistent:["−5 футов к скорости ходьбы.","−10 футов к скорости ходьбы.","−15 футов к скорости ходьбы."][tier-1],changes:movementChange("leg",tier),next:tier<3?"balance-"+type+"-"+(tier+1):""});
  }
}
export function libraryWith(custom=[]){const map=new Map(LIBRARY.map(w=>[w.id,w])); for(const w of custom)if(w?.id)map.set(w.id,w); return [...map.values()];}
export function eligible({library,part,material,type,tier,intent="any"}){
  if(!part||!tier||part.immune)return [];
  // Explicit assignment can override zone and material, but not severity or damage compatibility.
  const assigned=new Set(part.wounds??[]);
  const typeOk=w=>w.types.includes(type)||(w.types.includes("any")&&(!["psychic","poison"].includes(type)||assigned.has(w.id)));
  return library.filter(w=>w.tier===tier&&typeOk(w)&&Number(w.weight)>0&&(intent==="any"||w.intent===intent)
    &&(assigned.has(w.id)||(part.inherit!==false&&(w.groups.includes(part.group)||w.groups.includes("any"))&&(w.materials.includes(material)||w.materials.includes("any")))));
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
