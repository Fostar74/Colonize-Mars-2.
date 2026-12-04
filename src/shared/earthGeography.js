const terrain = require("./earthTerrain.json");
const size = 100;
const centralReserved = (x,y) => (x-50)**2+(y-50)**2<=225;
const terrainAt = (x,y) => terrain[y-1]?.[x-1] ?? "w";
const suitableBase = (x,y) => !centralReserved(x,y) && ["p","f","s"].includes(terrainAt(x,y));
const resourceTerrain = {gold:"r",iron:"r",water:"s",solar:"h"};

module.exports = {size,centralReserved,terrainAt,suitableBase,resourceTerrain};
