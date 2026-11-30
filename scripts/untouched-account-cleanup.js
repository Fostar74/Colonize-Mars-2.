const SQLite=require("better-sqlite3");
const {
  day,observeExistingAccounts,listUntouchedAccounts,deleteUntouchedAccounts,deleteApprovedAccounts,
}=require("../database/untouchedAccounts");

function startUntouchedAccountCleanup({databasePath,backup,startupBackup,env=process.env}) {
  const configured=env.UNTOUCHED_CLEANUP_PROTECTED_IDS||"";
  const protectedIds=configured?configured.split(",").map(Number):[];
  const validIds=(!configured||/^\d+(,\d+)*$/.test(configured))&&
    protectedIds.every(id=>Number.isSafeInteger(id)&&id>0);
  if(!validIds){
    console.error("Untouched account cleanup disabled: invalid protected ID configuration");
    return;
  }
  const open=options=>new SQLite(databasePath,{fileMustExist:true,timeout:5000,...options});
  const write=action=>{
    const db=open();
    try{
      db.pragma("foreign_keys = ON");
      return action(db);
    }finally{db.close();}
  };
  try{
    const results=write(db=>{
      const now=Date.now();
      const outcomes=deleteApprovedAccounts(db,{now,protectedIds,backup:startupBackup});
      observeExistingAccounts(db,now);
      return outcomes;
    });
    for(const row of results)console.info("Approved cleanup #201",JSON.stringify(row));
    console.info("Untouched account cleanup scheduled at 00:00 UTC");
  }catch(error){
    console.error("Untouched account cleanup startup stopped:",error.code||error.message);
    return;
  }

  async function run() {
    try{
      const reader=open({readonly:true});
      let preview;
      try{preview=reader.transaction(()=>listUntouchedAccounts(reader,{protectedIds}))();}
      finally{reader.close();}
      if(!preview.length)return;
      const verified=await backup("predeploy");
      const deleted=write(db=>deleteUntouchedAccounts(db,{now:Date.now(),protectedIds,preview,backup:verified}));
      console.info("Untouched account cleanup removed",deleted.length);
    }catch(error){
      console.error("Untouched account cleanup stopped:",error.code||error.message);
    }
  }

  function schedule() {
    const now=Date.now();
    const next=(Math.floor(now/day)+1)*day;
    setTimeout(async()=>{
      await run();
      schedule();
    },next-now).unref();
  }
  schedule();
}

module.exports={startUntouchedAccountCleanup};
