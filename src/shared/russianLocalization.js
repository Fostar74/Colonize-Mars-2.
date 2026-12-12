const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const placeholder = "⟦·⟧";
const compiledPatterns = new WeakMap();

function russianLabel(value, dictionary) {
  if (typeof value !== "string" || !dictionary) return value;
  if (Object.hasOwn(dictionary.labels,value)) return dictionary.labels[value];
  let patterns=compiledPatterns.get(dictionary);
  if(!patterns){
    patterns=Object.entries(dictionary.patterns).map(([source,translation])=>({
      regex:new RegExp("^"+source.split(placeholder).map(escapeRegex).join("(.+?)")+"$"),
      translation,
      translateArguments:/^(Requires|Not enough|Mobile unit|Ranged|The statistics of this unit)/.test(source),
    }));
    compiledPatterns.set(dictionary,patterns);
  }
  for(const {regex,translation,translateArguments} of patterns){
    const match=value.match(regex);
    if(match)return translation.replace(/\{(\d+)\}/g,(_,index)=>{
      const argument=match[Number(index)+1];
      return translateArguments&&Object.hasOwn(dictionary.labels,argument)?dictionary.labels[argument]:argument;
    });
  }
  return value;
}

module.exports={russianLabel};

function russianTradeBody(body) {
  const match=body.match(/^Trade received from (.+?): ((?:[\d,]+ (?:Gold|Iron|Water|Solar)(?:, )?)+)\. Resources were added to your base\. \/ Получена търговия от /);
  if(!match)return body;
  const resources={Gold:"золото",Iron:"железо",Water:"вода",Solar:"солнечная энергия"};
  const received=match[2].replace(/([\d,]+) (Gold|Iron|Water|Solar)/g,(_,number,resource)=>
    resources[resource]+" — "+Number(number.replace(/,/g,"")).toLocaleString("ru-RU"));
  return "Получены ресурсы от игрока "+match[1]+": "+received+". Ресурсы доставлены на вашу базу.";
}

module.exports.russianTradeBody=russianTradeBody;
