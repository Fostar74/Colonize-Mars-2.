const SQLite = require("better-sqlite3");
const {
  day,listUntouchedAccounts,digest,approvalRecorded,deleteUntouchedAccounts,
} = require("../database/untouchedAccounts");

function startUntouchedAccountCleanup({databasePath,backup,env=process.env}) {
  const configuredIds=env.UNTOUCHED_CLEANUP_PROTECTED_IDS;
  const protectedIds=(configuredIds||"").split(",").filter(Boolean).map(Number);
  const validIds=configuredIds!==undefined&&(configuredIds===""||/^\d+(,\d+)*$/.test(configuredIds))&&
    protectedIds.every(id=>Number.isSafeInteger(id)&&id>0);
  const approval=env.UNTOUCHED_CLEANUP_FIRST_BATCH;
  const enabled=validIds&&/^[a-f0-9]{64}$/.test(approval||"");
  const preview=()=>{
    const reader=new SQLite(databasePath,{readonly:true,fileMustExist:true,timeout:5000});
    try{
      return reader.transaction(()=>({
        candidates:listUntouchedAccounts(reader,{protectedIds}),
        approved:enabled&&approvalRecorded(reader,approval),
      }))();
    }finally{
      reader.close();
    }
  };

  async function run(allowDeletion) {
    try{
      const {candidates,approved}=preview();
      const batch=digest(candidates);
      if(!allowDeletion||!enabled||(!approved&&batch!==approval)){
        console.info("Untouched account cleanup preview",JSON.stringify({count:candidates.length,batch}));
        for(const candidate of candidates)console.info("Untouched account candidate",JSON.stringify(candidate));
        return;
      }
      if(!candidates.length)return;
      const verified=await backup("predeploy");
      const writer=new SQLite(databasePath,{fileMustExist:true,timeout:5000});
      try{
        writer.pragma("foreign_keys = ON");
        const count=deleteUntouchedAccounts(writer,{
          now:Date.now(),protectedIds,approval,preview:candidates,backup:verified,
        });
        console.info("Untouched account cleanup removed",count);
      }finally{
        writer.close();
      }
    }catch{
      console.error("Untouched account cleanup stopped: eligibility, approval or backup could not be verified");
    }
  }

  function schedule() {
    const now=Date.now();
    const next=(Math.floor(now/day)+1)*day;
    setTimeout(async()=>{
      await run(true);
      schedule();
    },next-now).unref();
  }

  // A deploy or restart prints a read-only preview; deletions can only run at midnight UTC.
  void run(false);
  schedule();
}

module.exports={startUntouchedAccountCleanup};
