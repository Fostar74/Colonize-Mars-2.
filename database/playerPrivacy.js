const {emailUsername,legacyAlias}=require("../src/shared/playerUsername");

function hideLegacyNames(loadNames) {
  let aliases,pattern;
  function sanitize(value) {
    if(typeof value==="string"){
      if(!value.includes("@"))return value;
      if(!aliases){
        aliases=new Map(loadNames().filter(row=>emailUsername(row.username))
          .map(row=>[row.username.toLowerCase(),legacyAlias(row.id)]));
        if(aliases.size){
          const names=[...aliases.keys()].sort((a,b)=>b.length-a.length)
            .map(name=>name.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));
          pattern=new RegExp(names.join("|"),"gi");
        }
      }
      return pattern?value.replace(pattern,name=>aliases.get(name.toLowerCase())??name):value;
    }
    if(Array.isArray(value))return value.map(sanitize);
    if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value).map(([key,entry])=>[key,sanitize(entry)]));
    return value;
  }
  return sanitize;
}

module.exports={hideLegacyNames};
