/** Curated local injuries and their tactical categories. These are game rules, not medical diagnoses. */
export const ZONE_INTENTS=Object.freeze({
  head:["disorient","concentration"], eyes:["vision"], jaw:["suppress","concentration"],
  body:["concentration","weaken","bleed"], spine:["mobility","weaken"],
  arm:["weaken","bleed"], hand:["disarm","weaken"], paw:["mobility","weaken"],
  leg:["mobility","bleed"], knee:["mobility"], foot:["mobility"],
  wing:["mobility"], tail:["suppress","mobility"], core:["suppress"], appendage:["suppress","weaken"]
});
export const zoneIntents=part=>(ZONE_INTENTS[part?.group]??[]).filter(intent=>!Array.isArray(part?.intents)||part.intents.includes(intent));
export const LIBRARY=[];
const impact=["bludgeoning","force","thunder"];
const cut=["slashing","piercing"];
const physical=[...impact,...cut];
function movement(group,tier,intent){
  if(intent!=="mobility")return [];
  if(["leg","knee","foot","paw","spine"].includes(group))return [{key:"system.attributes.movement.walk",mode:2,value:String(-5*tier),priority:20}];
  if(group==="wing")return [{key:"system.attributes.movement.fly",mode:tier===3?5:2,value:String(tier===3?0:tier===2?-15:-5),priority:20}];
  return [];
}
// Each chain contains 3 independently named wounds with a common tactical consequence.
const mechanics={
  disorient:[
    ["Нет реакций до начала следующего хода.","Помеха на проверки Восприятия."],
    ["Помеха на следующую атаку.","Помеха на проверки Восприятия."],
    ["Ошеломление до конца следующего хода.","Помеха на проверки Восприятия."]
  ],
  vision:[
    ["Помеха на следующую атаку, требующую зрения.","Помеха на проверки Восприятия зрением."],
    ["Помеха на следующую атаку, требующую зрения.","Помеха на атаки и проверки Восприятия, требующие зрения."],
    ["Ослепление до конца следующего хода.","Зрение ограничено; атаки и проверки, требующие зрения, с помехой."]
  ],
  concentration:[
    ["Следующая проверка концентрации с помехой.",""],
    ["Следующая проверка концентрации с помехой.","Помеха на проверки концентрации."],
    ["Концентрация прерывается.","Помеха на проверки концентрации."]
  ],
  weaken:[
    ["−2 к следующей атаке повреждённой зоной.",""],
    ["Помеха на следующую атаку повреждённой зоной.","−2 к атакам повреждённой зоной."],
    ["Помеха на следующую атаку повреждённой зоной.","Атаки повреждённой зоной недоступны."]
  ],
  disarm:[
    ["Помеха на следующую проверку хвата.",""],
    ["Роняет один предмет из повреждённой кисти.","−2 к атакам этой кистью."],
    ["Роняет предмет из повреждённой кисти.","Кистью нельзя удерживать предметы."]
  ],
  suppress:[
    ["Нет реакций, связанных с этой зоной, до начала следующего хода.",""],
    ["Связанная способность недоступна до конца следующего хода.","−2 к атакам этой зоной."],
    ["Связанная способность прерывается, если используется.","Связанная способность недоступна до лечения."]
  ],
  bleed:[
    ["1d4 урона в начале хода до стабилизации.",""],
    ["1d6 урона в начале хода до стабилизации.",""],
    ["2d4 урона в начале хода до стабилизации.",""]
  ]
};
function localEffects(group,intent,tier){
  if(intent==="mobility"){
    if(group==="wing")return [
      ["До начала следующего хода нельзя совершать Рывок полётом.","Скорость полёта −5 фт."],
      ["Цель вынуждена снизиться по решению мастера.","Скорость полёта −15 фт."],
      ["Полёт прекращается; падение по правилам D&D.","Скорость полёта 0."]
    ][tier-1];
    if(group==="tail")return [
      ["Помеха на следующую проверку Акробатики.",""],
      ["До конца следующего хода нельзя совершать Рывок.","Помеха на проверки Акробатики."],
      ["Падает ничком, если применимо.","Помеха на проверки Акробатики; нельзя совершать Рывок."]
    ][tier-1];
    return [
      ["До начала следующего хода нельзя совершать Рывок.","Скорость ходьбы −5 фт."],
      ["Падает ничком, если применимо.","Скорость ходьбы −10 фт."],
      ["Падает ничком, если применимо.","Скорость ходьбы −15 фт.; нельзя совершать Рывок."]
    ][tier-1];
  }
  if(["body","spine"].includes(group)&&intent==="weaken")return [
    ["−2 к следующей физической атаке.",""],
    ["Помеха на следующую физическую атаку.","−2 к физическим атакам."],
    ["Помеха на следующую физическую атаку.","Помеха на физические атаки."]
  ][tier-1];
  if(group==="jaw"&&intent==="suppress")return [
    ["−2 к следующей атаке укусом.",""],
    ["До конца следующего хода нельзя кусать.","Помеха на укусы; речь затруднена."],
    ["Прерывает действие, требующее пасти.","Укусы и связанные с пастью способности недоступны."]
  ][tier-1];
  return mechanics[intent][tier-1];
}
function chain(id,group,intent,types,names,{materials=["organic"],weight=60}={}){
  if(!zoneIntents({group}).includes(intent))throw new Error("Invalid injury category: "+id);
  names.forEach((name,i)=>{
    const tier=i+1, [immediate,persistent]=localEffects(group,intent,tier);
    LIBRARY.push({id:id+"-"+tier,name,groups:[group],types:[...types],materials:[...materials],tier,intent,weight,automationMode:"category",immediate,persistent:persistent||"Нет дополнительного длительного штрафа.",changes:movement(group,tier,intent),next:tier<3?id+"-"+(tier+1):""});
  });
}
// Physical wounds: real names, grouped by anatomy, with alternate chains where appropriate.
chain("head-impact","head","disorient",impact,["Ушиб головы","Сотрясение","Тяжёлая контузия"]);
chain("head-cut","head","disorient",cut,["Рассечение брови","Рана височной области","Тяжёлая травма головы"]);
chain("head-focus","head","concentration",physical,["Головная боль","Нарушение сосредоточения","Травма головы с потерей концентрации"],{weight:35});
chain("eye-impact","eyes","vision",impact,["Ушиб глаза","Кровоподтёк века","Тяжёлая травма глаза"]);
chain("eye-cut","eyes","vision",cut,["Царапина роговицы","Рана века","Повреждение глаза"]);
chain("jaw-impact","jaw","suppress",impact,["Ушиб челюсти","Вывих челюсти","Сломанная челюсть"]);
chain("jaw-cut","jaw","suppress",cut,["Рассечённая губа","Рана челюсти","Разрыв тканей пасти"]);
chain("jaw-focus","jaw","concentration",physical,["Болезненная челюсть","Спазм челюсти","Тяжёлая травма жевательных мышц"],{weight:35});
chain("body-impact","body","concentration",impact,["Ушиб рёбер","Трещина ребра","Перелом рёбер"]);
chain("body-cut","body","concentration",cut,["Рана грудной клетки","Глубокая рана грудной клетки","Травма грудной клетки"]);
chain("body-weaken","body","weaken",physical,["Ушиб корпуса","Повреждение мышц корпуса","Тяжёлая травма корпуса"],{weight:40});
chain("body-bleed","body","bleed",cut,["Кровоточащий порез корпуса","Глубокая кровоточащая рана","Обширная кровоточащая рана корпуса"]);
chain("spine-impact","spine","mobility",impact,["Ушиб спины","Травма позвоночника","Перелом позвоночника"]);
chain("spine-cut","spine","mobility",cut,["Поверхностная рана спины","Рана мышц спины","Тяжёлое повреждение спины"]);
chain("spine-weaken","spine","weaken",physical,["Спазм спины","Надрыв мышц спины","Разрыв мышц спины"],{weight:35});
chain("arm-impact","arm","weaken",impact,["Ушиб руки","Вывих плечевого сустава","Перелом руки"]);
chain("arm-cut","arm","weaken",cut,["Порез руки","Надрыв мышц руки","Разрыв сухожилий руки"]);
chain("arm-bleed","arm","bleed",cut,["Кровоточащий порез руки","Глубокая рана руки","Обширная кровоточащая рана руки"]);
chain("hand-impact","hand","disarm",impact,["Ушиб кисти","Трещина костей кисти","Перелом кисти"]);
chain("hand-cut","hand","disarm",cut,["Порез ладони","Рана сухожилия кисти","Разрыв сухожилий кисти"]);
chain("hand-weaken","hand","weaken",impact,["Ушиб пальцев","Вывих пальцев","Перелом пальцев"],{weight:35});
chain("paw-impact","paw","mobility",impact,["Ушиб лапы","Вывих лапы","Перелом лапы"]);
chain("paw-cut","paw","mobility",cut,["Порез подушечки лапы","Рана опорной поверхности лапы","Разрыв подушечки лапы"]);
chain("paw-claw","paw","weaken",physical,["Повреждённый коготь","Сломанный коготь","Тяжёлая травма когтей"],{weight:40});
chain("leg-impact","leg","mobility",impact,["Ушиб ноги","Трещина кости ноги","Перелом ноги"]);
chain("leg-cut","leg","mobility",cut,["Порез ноги","Надрыв мышц ноги","Разрыв сухожилий ноги"]);
chain("leg-strain","leg","mobility",physical,["Растяжение мышцы ноги","Надрыв мышцы ноги","Тяжёлый разрыв мышцы ноги"],{weight:35});
chain("leg-bleed","leg","bleed",cut,["Кровоточащий порез ноги","Глубокая рана ноги","Обширная кровоточащая рана ноги"]);
chain("knee-impact","knee","mobility",impact,["Ушиб колена","Вывих колена","Перелом коленного сустава"]);
chain("knee-cut","knee","mobility",cut,["Рана колена","Надрыв связок колена","Разрыв связок колена"]);
chain("knee-strain","knee","mobility",impact,["Растяжение связок колена","Повреждение мениска","Разрушение коленного сустава"],{weight:40});
chain("foot-impact","foot","mobility",impact,["Ушиб стопы","Вывих голеностопа","Перелом стопы"]);
chain("foot-cut","foot","mobility",cut,["Порез стопы","Глубокая рана стопы","Разрыв сухожилий стопы"]);
chain("wing-impact","wing","mobility",impact,["Ушиб крыла","Вывих крыла","Перелом крыла"]);
chain("wing-cut","wing","mobility",cut,["Надрыв крыла","Порванное крыло","Разрыв крыла"]);
chain("tail-impact","tail","mobility",impact,["Ушиб хвоста","Вывих хвоста","Перелом хвоста"]);
chain("tail-cut","tail","suppress",cut,["Порез хвоста","Надрыв мышц хвоста","Разрыв сухожилий хвоста"]);
chain("tail-suppress","tail","suppress",impact,["Сбитый замах хвостом","Травма основания хвоста","Разрушение подвижного сочленения хвоста"],{weight:35});
chain("tail-balance","tail","mobility",cut,["Рана хвоста","Нарушение подвижности хвоста","Тяжёлая травма хвоста"],{weight:35});
chain("core-impact","core","suppress",physical,["Повреждение ядра","Нарушение целостности ядра","Разрушение оболочки ядра"]);
chain("appendage-impact","appendage","weaken",impact,["Ушиб отростка","Вывих отростка","Разрыв опорной структуры отростка"]);
chain("appendage-cut","appendage","suppress",cut,["Порез отростка","Надрыв отростка","Разрыв отростка"]);
chain("appendage-suppress","appendage","suppress",impact,["Спазм отростка","Травма отростка","Утрата функции отростка"],{weight:35});
// Elemental damage uses local injury names instead of making fire break bones or cold cause a cut.
const genitive={head:"головы",eyes:"глаза",jaw:"челюсти",body:"корпуса",spine:"спины",arm:"руки",hand:"кисти",paw:"лапы",leg:"ноги",knee:"колена",foot:"стопы",wing:"крыла",tail:"хвоста",core:"ядра",appendage:"отростка"};
const elementalChains=[
  ["burn",["fire","radiant"],["Ожог","Глубокий ожог","Тяжёлый ожог"]],
  ["frost",["cold"],["Онемение","Обморожение","Тяжёлое обморожение"]],
  ["shock",["lightning"],["Спазм","Сильный спазм","Нарушение функции"]],
  ["acid",["acid"],["Раздражение","Кислотный ожог","Тяжёлый кислотный ожог"]],
  ["decay",["necrotic"],["Ослабление тканей","Некротическая рана","Тяжёлая некротическая травма"]]
];
for(const [tag,types,names] of elementalChains)for(const [group,word] of Object.entries(genitive)){
  chain(tag+"-"+group,group,zoneIntents({group})[0],types,names.map(n=>n+" "+word));
}
// Other anatomical materials use their own vocabulary and never inherit organic bleeding.
const materialChains={
  solid:["Скол","Трещина","Разлом"],
  undead:["Нарушение целостности","Повреждение структуры","Разрушение структуры"],
  amorphous:["Рябь","Деформация","Распад формы"],
  plant:["Повреждение волокон","Надлом","Разрыв волокон"],
  energy:["Возмущение","Рассеивание","Нарушение связности"]
};
for(const [material,names] of Object.entries(materialChains))for(const [group,word] of Object.entries(genitive)){
  chain(material+"-"+group,group,zoneIntents({group})[0],["any"],names.map(n=>n+" "+word),{materials:[material]});
}
