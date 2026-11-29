const usernameMessage="Use a gaming username with 3–24 characters and no @ sign.";
const emailUsername=value=>typeof value==="string"&&/^[^\s@]+@[^\s@]+$/.test(value);
const legacyAlias=id=>"~player-"+id;
const legacyAliasId=value=>{
  const match=/^~player-([1-9]\d*)$/i.exec(value);
  return match ? Number(match[1]) : null;
};

function gamingUsername(value) {
  if(typeof value!=="string")return null;
  const name=value.trim();
  const length=[...name].length;
  return length>=3&&length<=24&&!/[@\p{Cc}\p{Cf}]/u.test(name)&&legacyAliasId(name)===null?name:null;
}

module.exports={gamingUsername,usernameMessage,emailUsername,legacyAlias,legacyAliasId};
