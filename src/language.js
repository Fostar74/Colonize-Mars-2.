import labelsBg from "./labelsBg";
import {russianLabel} from "./shared/russianLocalization";
import {protocolLabels} from "./shared/cyberKnightEquipment";
import React, {createContext, useCallback, useContext, useEffect, useState} from "react";
const protocolAliases={...protocolLabels,"Rapid Deployment":["Hyperdrive Navigation","Хипердвигателна навигация"],"Resource Management":["Quantum Logistics","Квантова логистика"],"Mining Operations":["Deep Core Extraction","Дълбочинен добив"],"Advanced Recon":["Quantum Intelligence","Квантово разузнаване"],"Accelerated Training":["Accelerated Training","Ускорено обучение"]};
const dynamicLabels = [
  [/^Day (\d+) reward collected!$/, day=>`Наградата за ден ${day} е получена!`],
  [/^Helped (\d+) alliance job\(s\)(?:; (\d+) failed)?\.$/, (helped,failed)=>
    `Помогна за ${helped} задачи на алианса${failed?` · ${failed} неуспешни`:""}.`],
  [/^Requires (.+) level (\d+)\.$/, (name,level)=>`Изисква ${localizedLabel(name,"bg")} на ниво ${level}.`],
  [/^Not enough (Gold|Iron|Water|Solar)\.$/, resource=>`Недостатъчен ресурс: ${localizedLabel(resource,"bg")}.`],
  [/^Alliance message sent to (\d+) members\.$/, count=>`Съобщението на алианса е изпратено до ${count} членове.`],
  [/^The alliance needs (\d+) donated (green|red) crystals\.$/, (count,color)=>`На алианса са нужни ${count} дарени ${color==="green"?"зелени":"червени"} кристала.`],
  [/^Upgrade requires Cyber Knight level (\d+)\.$/, level=>`Подобрението изисква ниво ${level} на Cyber Knight.`],
  [/^Equipment level (\d+) requires Cyber Knight level (\d+)\.$/, (equipment,knight)=>`Екипировката на ниво ${equipment} изисква ниво ${knight} на Cyber Knight.`],
  [/^All your mine gathering slots are occupied \((\d+)\)\.$/, count=>`Всички места за добив са заети (${count}).`],
  [/^PvP attacks require a level difference of less than 6 \(your level: (\d+), target: (\d+)\)\.$/, (own,target)=>`За атака срещу играч разликата трябва да е под 6 нива (твоето ниво: ${own}, цел: ${target}).`],
  [/^Each side of an offer is limited to ([\d,.\s]+) resources\.$/, amount=>`Всяка страна на офертата е ограничена до ${amount.replace(/[,\s]/g," ")} ресурса.`],
  [/^Daily transfer limit: 50,000 total resources \(UTC\)\. Remaining: (\d+)\.$/, amount=>`Дневен лимит за изпращане на ресурси: 50 000 (UTC). Остават: ${Number(amount).toLocaleString("bg-BG")}.`],
];
const spaceBaseMessages = {
  "Choose the plasma wall or spaceport.": "Choose the Plasma Wall or the Space Base.",
  "Reach Plasma Wall level 20 to unlock the Spaceport.": "Reach Plasma Wall level 20 to unlock the Space Base.",
  "The Spaceport has already been completed.": "The Space Base has already been completed.",
};
export function localizedLabel(value,language,russian) {
  if (typeof value!=="string") return value;
  if(language==="ru"){
    const alias=protocolAliases[value]?.[0];
    const translated=russianLabel(alias||value,russian);
    if(translated!==(alias||value))return translated;
    const reward=value.match(/^(.+) × ([\d,]+)$/);
    return reward?russianLabel(reward[1],russian)+" × "+Number(reward[2].replace(/,/g,"")).toLocaleString("ru-RU"):value;
  }
  if (Object.hasOwn(protocolAliases,value)) return protocolAliases[value][language==="bg"?1:0];
  if (language!=="bg") return Object.hasOwn(spaceBaseMessages,value) ? spaceBaseMessages[value] : value;
  if (Object.hasOwn(labelsBg,value)) return labelsBg[value];
  const reward = value.match(/^(.+) × ([\d,]+)$/);
  if (reward && Object.hasOwn(labelsBg,reward[1])) return labelsBg[reward[1]]+" × "+Number(reward[2].replace(/,/g,"")).toLocaleString("bg-BG");
  for (const [pattern,translate] of dynamicLabels) {
    const match = value.match(pattern);
    if (match) return translate(...match.slice(1));
  }
  return value;
}

const LanguageContext = createContext(null);
const storageKey = "colonize-mars-language";

const languages = {"bg":"Български","en":"English","ru":"Русский"};
const locales = {"bg":"bg-BG","en":"en-US","ru":"ru-RU"};
const validLanguage = value => Object.hasOwn(languages,value);
const playerKey = userId => storageKey+":"+userId;

export function LanguageOptions() {
  return Object.entries(languages).map(([code,name])=><option key={code} value={code} lang={code}>{name}</option>);
}

export function LanguageProvider({children}) {
  const [language,setLanguage] = useState(()=>{
    const userId=sessionStorage.getItem("userId");
    const saved=userId&&localStorage.getItem(playerKey(userId));
    const device=localStorage.getItem(storageKey);
    return validLanguage(saved)?saved:validLanguage(device)?device:null;
  });
  const [russian,setRussian]=useState(null);
  const [loadError,setLoadError]=useState(false);

  useEffect(()=>{
    if(language)document.documentElement.lang=language;
  },[language]);

  useEffect(()=>{
    if(language!=="ru"||russian||loadError)return;
    let active=true;
    import("./labelsRu.json").then(module=>{if(active)setRussian(module.default);})
      .catch(()=>{if(active)setLoadError(true);});
    return ()=>{active=false;};
  },[language,russian,loadError]);

  const choose=value=>{
    if(!validLanguage(value))return;
    const userId=sessionStorage.getItem("userId");
    if(userId)localStorage.setItem(playerKey(userId),value);
    localStorage.setItem(storageKey,value);
    setLoadError(false);
    setLanguage(value);
  };
  const applyPlayerLanguage=userId=>{
    const saved=localStorage.getItem(playerKey(userId));
    if(validLanguage(saved))setLanguage(saved);
    else if(language)localStorage.setItem(playerKey(userId),language);
  };

  if(!language||(loadError&&language==="ru"))return <main style={{textAlign:"center",padding:32}}>
    <h1>Colonize Mars</h1>
    {loadError&&<p lang="ru" role="alert">Не удалось загрузить русский язык. Попробуйте ещё раз.</p>}
    <p><span lang="bg">Избери език</span> / <span lang="en">Choose a language</span> / <span lang="ru">Выберите язык</span></p>
    {Object.entries(languages).map(([code,name])=><React.Fragment key={code}>
      <button lang={code} onClick={()=>choose(code)}>{name}</button>{" "}
    </React.Fragment>)}
  </main>;
  if(language==="ru"&&!russian)return <main lang="ru" role="status" style={{textAlign:"center",padding:32}}>Загрузка русского языка…</main>;

  return <LanguageContext.Provider value={{language,choose,applyPlayerLanguage,russian}}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const {language,choose,applyPlayerLanguage,russian}=useContext(LanguageContext);
  const label=useCallback(value=>localizedLabel(value,language,russian),[language,russian]);
  return {language,choose,applyPlayerLanguage,label,locale:locales[language],
    t:(english,bulgarian,russian)=>language==="bg"?bulgarian:language==="ru"?(russian??(Array.isArray(english)?english.map(label):label(english))):english};
}
