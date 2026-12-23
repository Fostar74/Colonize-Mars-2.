const {randomInt}=require("node:crypto");

const colors=["green","red"];

function awardCrystals(db,userId,quantity,fixedColor=null){
  if(fixedColor!==null&&!colors.includes(fixedColor))throw new Error("Invalid reward crystal color");
  const rewards={green:0,red:0};
  for(let index=0;index<quantity;index++)rewards[fixedColor??colors[randomInt(colors.length)]]++;
  for(const color of colors){
    const amount=rewards[color];
    if(amount)db.prepare(`INSERT INTO player_${color}_crystals(user_id,balance,total_earned) VALUES (?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET balance=balance+excluded.balance,total_earned=total_earned+excluded.total_earned`)
      .run(userId,amount,amount);
  }
  return rewards;
}

module.exports={awardCrystals};
