import {useEffect,useRef,useState} from "react";
import {visibleEarthLandmarks} from "./earthLandmarks";
import {visibleTerrainChunks} from "./planetMap";

// Each decoded terrain tile is about 18 MiB. Retain a small number beyond the viewport.
const retainedChunks=6;
const terrainVersion="?v=earth-267";
const padNames=["plain","rock","shore","plateau","island"];
export const earthMapArt=(process.env.PUBLIC_URL||"")+"/earth-map/";

export default function useEarthTerrain(viewport,scale,offset) {
  const images=useRef(new Map());
  const [,redraw]=useState(0);
  const visible=visibleTerrainChunks(viewport,scale,offset);
  const landmarks=visibleEarthLandmarks(viewport,scale,offset);
  const keys=visible.map(({key})=>key).concat(landmarks.map(({key})=>"landmark-"+key)).join(",");
  useEffect(()=>{
    const cache=images.current;
    const visibleKeys=keys.split(",").filter(Boolean);
    const fixedKeys=padNames.map(name=>"pad-"+name);
    const needed=new Set([...fixedKeys,...visibleKeys]);
    const limit=fixedKeys.length+Math.max(visibleKeys.length,retainedChunks);
    let active=true;
    let loadedFromCache=false;
    for(const key of needed){
      let image=cache.get(key);
      if(image)cache.delete(key);
      else image=new Image();
      cache.set(key,image);
      image.onload=()=>{if(active)redraw(value=>value+1);};
      if(!image.hasAttribute("src")){
        image.decoding="async";
        image.src=earthMapArt+key+".webp"+terrainVersion;
        loadedFromCache ||= image.complete&&image.naturalWidth>0;
      }
    }
    for(const [key,image] of cache){
      if(cache.size<=limit)break;
      if(needed.has(key))continue;
      image.onload=null;
      cache.delete(key);
    }
    if(loadedFromCache)redraw(value=>value+1);
    return()=>{active=false;};
  },[keys]);
  const ready=key=>{
    const image=images.current.get(key);
    return image?.complete&&image.naturalWidth?image:null;
  };
  return {landmarks:landmarks.flatMap(landmark=>{
    const image=ready("landmark-"+landmark.key);
    return image?[{...landmark,image}]:[];
  }),pads:Object.fromEntries(padNames.map(name=>[name,ready("pad-"+name)])),chunks:visible.flatMap(tile=>{
    const image=ready(tile.key);
    return image?[{...tile,image}]:[];
  })};
}
