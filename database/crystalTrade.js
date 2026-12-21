const {crystalColors}=require("../src/shared/mineSynthesis");

function valid(trade){
  return trade&&typeof trade==="object"&&!Array.isArray(trade)&&
    Object.keys(trade).length===3&&crystalColors.includes(trade.offeredColor)&&
    crystalColors.includes(trade.requestedColor)&&trade.offeredColor!==trade.requestedColor&&
    Number.isSafeInteger(trade.quantity)&&trade.quantity>0;
}

function wallet(db,userId){
  const row=db.prepare("SELECT crystals FROM labyrinth_players WHERE user_id=?").get(userId);
  return row?JSON.parse(row.crystals):null;
}

function save(db,userId,crystals){
  if(db.prepare("UPDATE labyrinth_players SET crystals=? WHERE user_id=?").run(JSON.stringify(crystals),userId).changes!==1)
    throw new Error("Crystal wallet unavailable.");
}

function canPay(crystals,color,quantity){
  return Number.isSafeInteger(crystals?.[color])&&crystals[color]>=quantity;
}

function post(db,game,userId,trade){
  if(!valid(trade))return {error:"Choose two different crystal colors and a positive whole quantity."};
  return db.transaction(()=>{
    const seller=game.syncGame(userId);
    if(!seller)return {error:"Player base not found."};
    if(Number(seller.structures["Cargo Depot"]||0)<3)return {error:"Upgrade the Cargo Depot to level 3 to use the marketplace."};
    const crystals=wallet(db,userId),{offeredColor,quantity}=trade;
    if(!canPay(crystals,offeredColor,quantity))return {error:"Not enough available crystals."};
    crystals[offeredColor]-=quantity;
    save(db,userId,crystals);
    const row=db.prepare(`INSERT INTO market_offers(seller_id,offered_resources,requested_resources,created_at,crystal_trade)
      VALUES (?,'{}','{}',?,?)`).run(userId,Date.now(),JSON.stringify(trade));
    return {offerId:Number(row.lastInsertRowid),crystals:game.getPersonalLabyrinthCrystals(userId)};
  }).immediate();
}

function accept(db,offer,buyerId,now){
  const trade=JSON.parse(offer.crystal_trade);
  if(!valid(trade))return {error:"This offer is no longer available."};
  const {offeredColor,requestedColor,quantity}=trade,sellerId=offer.seller_id;
  const buyer=wallet(db,buyerId),seller=wallet(db,sellerId);
  if(!seller||!canPay(buyer,requestedColor,quantity))return {error:"Not enough available crystals."};
  const buyerTotal=(buyer[offeredColor]??0)+quantity,sellerTotal=(seller[requestedColor]??0)+quantity;
  if(!Number.isSafeInteger(buyerTotal)||!Number.isSafeInteger(sellerTotal))return {error:"Crystal balance limit exceeded."};
  const changed=db.prepare("UPDATE market_offers SET status='accepted',accepted_by=?,resolved_at=? WHERE id=? AND status='open'")
    .run(buyerId,now,offer.id);
  if(!changed.changes)return {error:"This offer is no longer available."};
  buyer[requestedColor]-=quantity;
  buyer[offeredColor]=buyerTotal;
  seller[requestedColor]=sellerTotal;
  save(db,buyerId,buyer);
  save(db,sellerId,seller);
  const message=db.prepare("INSERT INTO player_messages(sender_id,recipient_id,body,sent_at,message_type) VALUES (?,?,?,?,'trade')");
  const notice=db.prepare("INSERT INTO player_notifications(recipient_id,kind,alliance_name,created_at) VALUES (?,'trade_message','',?)");
  for(const [from,to,given,received] of [[sellerId,buyerId,requestedColor,offeredColor],[buyerId,sellerId,offeredColor,requestedColor]]){
    message.run(from,to,`Crystal exchange #${offer.id}: ${quantity} ${given} → ${quantity} ${received}`,now);
    notice.run(to,now);
  }
  return {offerId:offer.id};
}

function cancel(db,offer,userId,now){
  const trade=JSON.parse(offer.crystal_trade);
  if(!valid(trade))return {error:"Open offer not found."};
  const crystals=wallet(db,userId),{offeredColor,quantity}=trade;
  const restored=(crystals?.[offeredColor]??0)+quantity;
  if(!crystals||!Number.isSafeInteger(restored))return {error:"Crystal balance limit exceeded."};
  const changed=db.prepare("UPDATE market_offers SET status='cancelled',resolved_at=? WHERE id=? AND status='open'").run(now,offer.id);
  if(!changed.changes)return {error:"Open offer not found."};
  crystals[offeredColor]=restored;
  save(db,userId,crystals);
  return {offerId:offer.id};
}

module.exports={post,accept,cancel};
