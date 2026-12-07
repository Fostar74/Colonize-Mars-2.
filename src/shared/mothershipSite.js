const shipSize = 2;
const legacyShipSite = Object.freeze({x:50,y:50});
const shipTiles = ({x,y}) => [
  {x,y},{x:x+1,y},{x,y:y+1},{x:x+1,y:y+1},
];
const containsShipTile = (site,x,y) =>
  x>=site.x && x<site.x+shipSize && y>=site.y && y<site.y+shipSize;
const shipCenter = site => ({x:site.x+.5,y:site.y+.5});

module.exports={shipSize,legacyShipSite,shipTiles,containsShipTile,shipCenter};
