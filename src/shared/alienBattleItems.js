const keys=["alien_medic","alien_stimulator"];

function valid(selection){
  return selection&&typeof selection==="object"&&!Array.isArray(selection)&&
    Object.entries(selection).every(([key,on])=>keys.includes(key)&&typeof on==="boolean");
}

module.exports={keys,valid};
