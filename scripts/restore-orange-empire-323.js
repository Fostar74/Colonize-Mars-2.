const {realpathSync}=require("node:fs");
const Database=require("better-sqlite3");
const {categories}=require("../src/shared/unitEconomy");
const {armyPopulation,profileFor}=require("../src/shared/unitProfiles");
const {createStorage}=require("../database/r2BackupStorage");
const {runRollingBackup}=require("../database/rollingBackups");

const version=323;
const infantry="Explorer Trooper";
const roles=[categories.Ground,categories.Ranged,categories.Mobile.slice(1),categories["Heavy Systems"]];

function restoreArmies(db) {
  const rows=db.prepare(`SELECT id,state FROM orange_empire_commanders
    WHERE alliance_id='orange-empire' ORDER BY id`).all();
  if(rows.length!==10||rows.some(({id},index)=>id!==index+1))throw new Error("Expected all ten Orange Empire commanders");

  const applied=db.prepare("INSERT OR IGNORE INTO orange_empire_migrations(version) VALUES (?)").run(version).changes;
  const save=db.prepare("UPDATE orange_empire_commanders SET state=? WHERE id=?");
  const armies=rows.map(({id,state:raw})=>{
    const state=JSON.parse(raw);
    const army=state.army;
    if(!army||Array.isArray(army)||typeof army!=="object"||Object.entries(army).some(([unit,count])=>
      !profileFor(unit)||!Number.isSafeInteger(count)||count<0)){
      throw new Error("Invalid army inventory for commander "+id);
    }
    const target=id===10?1000000:300000;
    const before=armyPopulation(army);
    if(applied&&before<target){
      const deficit=target-before;
      for(const role of roles){
        const share=deficit/roles.length/role.length;
        for(const unit of role){
          const count=Math.floor(share/profileFor(unit).population);
          if(count)army[unit]=(army[unit]||0)+count;
        }
      }
      army[infantry]=(army[infantry]||0)+(target-armyPopulation(army));
      if(armyPopulation(army)!==target)throw new Error("Population mismatch for commander "+id);
      save.run(JSON.stringify(state),id);
    }
    return {id,before,homePopulation:armyPopulation(army)};
  });
  return {applied:Boolean(applied),armies};
}

async function main() {
  if(process.env.RENDER!=="true"||process.env.ORANGE_EMPIRE_ENABLED!=="true"){
    throw new Error("Run this from the deployed Orange Empire service Shell");
  }
  const source=realpathSync(process.env.DATABASE_PATH||"/var/data/colonize_mars.db");
  if(!source.startsWith("/var/data/"))throw new Error("Expected the mounted production database");
  const db=new Database(source,{fileMustExist:true});
  try{
    if(!db.prepare("SELECT 1 FROM orange_empire_migrations WHERE version=?").get(version)){
      try{
        const backup=await runRollingBackup({
          source,storage:createStorage(),passphrase:process.env.R2_BACKUP_PASSPHRASE,slot:"predeploy"
        });
        console.log("Encrypted R2 backup verified",new Date(backup.createdAt).toISOString());
      }catch{
        throw new Error("Encrypted R2 backup verification failed. Recovery did not run");
      }
    }
    const result=db.transaction(()=>restoreArmies(db)).immediate();
    console.log(result.applied?"Issue #323 recovery applied":"Issue #323 recovery already applied");
    console.table(result.armies);
  }finally{
    db.close();
  }
}

if(require.main===module)main().catch(error=>{
  console.error(error.message);
  process.exitCode=1;
});

module.exports={restoreArmies};
