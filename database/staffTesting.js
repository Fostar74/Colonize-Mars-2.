// Verified on the production Colonize Mars 2 database. Identity follows the immutable ID.
const staffIds=new Map([[22,"male"],[24,"female"]]);
const officialAllianceId=4;
const staffCombatMessage="Staff test accounts cannot attack or spy on players or be targeted by them.";

const staffTestIdentity=userId=>process.env.RENDER==="true"?(staffIds.get(Number(userId))||null):null;
const staffFields=userId=>{
  const staffTest=staffTestIdentity(userId);
  return staffTest?{staffTest}:{};
};
const staffCombatBlocked=(from,to)=>Boolean(staffTestIdentity(from)||staffTestIdentity(to));
function officialAllianceProfile(alliance) {
  if(process.env.RENDER!=="true"||alliance.id!==officialAllianceId||alliance.name!=="Colonize Mars 2")return alliance;
  return {...alliance,officialAdministration:true,
    description:"Official Colonize Mars 2 game administration. These staff accounts are used for testing and development and do not wage war against players. Contact an administrator with questions, suggestions or bug reports.",
    descriptionBg:"Официалната администрация на Colonize Mars 2. Тези акаунти служат за тестове и разработка и не воюват срещу играчи. Свържете се с администратор при въпроси, предложения или проблеми в играта.",
  };
}

module.exports={staffTestIdentity,staffFields,staffCombatBlocked,staffCombatMessage,officialAllianceProfile};