import React from "react";
import {categories} from "./unitEconomy";

const filenames=Object.fromEntries(Object.values(categories).flat().map(unit=>[unit,unit.toLowerCase().replace(/[^a-z0-9]+/g,"-")+".webp"]));

export default function UnitArtwork({unit,size=64,inline=false,className}) {
  if(!Object.hasOwn(filenames,unit))return null;
  return <img className={className} alt="" src={(process.env.PUBLIC_URL||"")+"/unit-art/"+filenames[unit]} width={size} height={size}
    loading="lazy" decoding="async"
    style={className?undefined:{display:inline?"inline-block":"block",verticalAlign:inline?"middle":undefined,
      margin:inline?"0 .25rem 0 0":"0 auto .25rem",maxWidth:"100%",height:"auto",aspectRatio:"1",borderRadius:5}}/>;
}
