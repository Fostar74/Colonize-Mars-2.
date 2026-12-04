import {useEffect,useRef,useState} from "react";
import {visibleTerrainChunks} from "./planetMap";

const padNames=["plain","rock","shore","plateau"];
export const earthMapArt=(process.env.PUBLIC_URL||"")+"/earth-map/";

export default function useEarthTerrain(viewport,scale,offset) {
  const images=useRef(new Map());
  const [,redraw]=useState(0);
  const visible=visibleTerrainChunks(viewport,scale,offset);
  const keys=visible.map(({key})=>key).join(",");
  useEffect(()=>{
    const cache=images.current;
    const needed=["overview",...padNames.map(name=>"pad-"+name),...keys.split(",").filter(Boolean)];
    let active=true;
    for(const key of [...cache.keys()]){
      if(!needed.includes(key)&&cache.size>24){
        cache.get(key).onload=null;
        cache.delete(key);
      }
    }
    for(const key of needed){
      let image=cache.get(key);
      if(!image){
        image=new Image();
        image.decoding="async";
        cache.set(key,image);
        image.src=earthMapArt+key+".webp";
      }
      if(!image.complete)image.onload=()=>{if(active)redraw(value=>value+1);};
    }
    return()=>{active=false;};
  },[keys]);
  const ready=key=>{
    const image=images.current.get(key);
    return image?.complete&&image.naturalWidth?image:null;
  };
  return {overview:ready("overview"),pads:Object.fromEntries(padNames.map(name=>[name,ready("pad-"+name)])),chunks:visible.flatMap(tile=>{
    const image=ready(tile.key);
    return image?[{...tile,image}]:[];
  })};
}
