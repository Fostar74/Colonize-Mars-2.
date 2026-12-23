// Read-only, narrowly scoped production diagnostic for the reported test battle and six attempts.
const SQLite=require("better-sqlite3");
const {armyPopulation,legacyCombatProfileVersion}=require("../src/shared/unitProfiles");
const {medicPopulationSummary}=require("../src/shared/alienBattleItems");
const sum=army=>Object.values(army||{}).reduce((n,value)=>n+value,0);

function audit(db){
  const labyrinth=db.prepare(`SELECT l.mission_day AS day,l.missions_today AS used,l.bonus_battles AS extra,l.combat_room AS room,
    c.amount AS granted, c.granted_at AS grantedAt
    FROM labyrinth_players l JOIN users u ON u.id=l.user_id
    LEFT JOIN labyrinth_attempt_compensation c ON c.user_id=l.user_id AND c.grant_id='maze-runner-floor-30-5-compensation-2026-12-23'
    WHERE u.id=1 AND u.username='MazeRunner' COLLATE NOCASE`).get();
  const rows=db.prepare(`SELECT m.id,m.level,m.army,m.result,m.returned_at
    FROM alien_missions m JOIN users u ON u.id=m.user_id
    WHERE u.username='KakaMarianka' COLLATE NOCASE AND m.resolved_at IS NOT NULL
    AND m.resolved_at>=? AND m.resolved_at<?
    AND CASE WHEN json_valid(m.result) THEN json_type(m.result,'$.medicHealed')='object' ELSE 0 END
    ORDER BY m.id DESC LIMIT 20`).all(Date.UTC(2026,11,23),Date.UTC(2026,11,24));
  const reports=rows.map(row=>{
    const result=JSON.parse(row.result),launch=JSON.parse(row.army);
    const pop=medicPopulationSummary(result);
    const losses=Object.fromEntries(Object.entries(launch.units||{}).map(([unit,n])=>[unit,Math.max(0,n-(result.survivors?.[unit]||0))]));
    return {id:row.id,level:row.level,lostPopulation:armyPopulation(losses,result.combatProfileVersion??legacyCombatProfileVersion),revivedUnits:sum(result.medicHealed),...pop,returned:row.returned_at!=null};
  });
  const matches=reports.filter(r=>r.lostPopulation===21535&&r.revivedUnits===4230);
  return {labyrinth:labyrinth||null,medic:matches[0]||reports.find(r=>r.revivedUnits===4230)||reports[0]||null,exactMatch:matches.length>0};
}

function run(){
  const db=new SQLite(process.env.DATABASE_PATH||"/var/data/colonize_mars.db",{readonly:true,fileMustExist:true});
  try{console.info("Medic / Labyrinth reported test audit",JSON.stringify(audit(db)));}
  finally{db.close();}
}
module.exports={audit,run};
