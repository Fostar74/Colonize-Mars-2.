import React from "react";
import "./EarthLandmarkEffects.css";

export default function EarthLandmarkEffects({landmarks, offset, scale, markers, enabled}) {
  if (!enabled) return null;
  return landmarks.map(({key, x, y, width, height, pixels: [w, h]}) => {
    const left=offset.x+x*scale;
    const top=offset.y+y*scale;
    const blocked=markers.filter(marker=>marker.x+marker.width>left && marker.x-marker.width<left+width*scale &&
      marker.y+24>top && marker.y-marker.width*2<top+height*scale);
    const maskId="earth-landmark-"+key;
    return <svg key={key} className="earth-landmark-motion" data-earth-landmark={key} aria-hidden="true"
      viewBox={`0 0 ${w} ${h}`} style={{left,top,width:width*scale,height:height*scale}}>
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={w} height={h}>
          <rect width={w} height={h} fill="white"/>
          {blocked.map((marker,index)=><rect key={index} fill="black"
            x={(marker.x-left-marker.width*.65)*w/(width*scale)} y={(marker.y-top-marker.width*1.8)*h/(height*scale)}
            width={marker.width*1.3*w/(width*scale)} height={(marker.width*1.8+24)*h/(height*scale)}/>)}
        </mask>
      </defs>
      <g mask={`url(#${maskId})`} fill="none" strokeLinecap="round">
        {key==="coast" ? <>
          <path className="earth-landmark-flow" d="M489 159 Q486 258 469 378" stroke="#e6ffff" strokeWidth="8"/>
          <path className="earth-landmark-wave" d="M373 425 Q456 468 531 422 M48 447 Q87 450 123 425 M599 451 Q677 438 713 401"
            stroke="#bae6e7" strokeWidth="4"/>
          <path className="earth-landmark-reflection" d="M351 466q40 9 77 6m-8 17q30 2 57-5m150 14q34-6 54-14" stroke="#a4d8df" strokeWidth="3"/>
        </> : <>
          <path className="earth-landmark-lava" d="M410 278 Q435 299 459 311 L506 350 535 382 565 390 588 411 618 416 638 458"
            stroke="#ffb457" strokeWidth="5"/>
          <path className="earth-landmark-steam" d="M526 254 Q535 210 561 170 L586 129"
            stroke="#e6e7df" strokeWidth="12"/>
        </>}
      </g>
    </svg>;
  });
}
