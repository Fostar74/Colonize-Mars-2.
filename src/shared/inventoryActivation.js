const products=require("./allianceMarket");

const isBulkConsumable=item=>["landing","landing_pack","attack","health","protection"].includes(item)||
  ["alien","labyrinth","healing","fortress"].includes(products[item]?.effect);

module.exports={isBulkConsumable};
