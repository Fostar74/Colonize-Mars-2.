const imports=new Map();

export async function saveReportReads(api,userId,selection) {
  const response=await fetch(api+"/reports/read",{
    method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+sessionStorage.getItem("authToken")},
    body:JSON.stringify({userId,...selection}),
  });
  if(!response.ok)throw Error("Could not mark reports as read.");
  return response.json();
}

export function importLocalReportReads(api,userId) {
  const key="colonize-mars-read-battle-reports:"+userId;
  if(imports.has(key))return imports.get(key);
  let keys;
  try{keys=JSON.parse(localStorage.getItem(key)||"[]");}catch{return Promise.resolve();}
  if(!Array.isArray(keys)||!keys.length)return Promise.resolve();
  const task=(async()=>{
    for(let i=0;i<keys.length;i+=2000)await saveReportReads(api,userId,{keys:keys.slice(i,i+2000)});
    localStorage.removeItem(key);
  })().finally(()=>imports.delete(key));
  imports.set(key,task);
  return task;
}
