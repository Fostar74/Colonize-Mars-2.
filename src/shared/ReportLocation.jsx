import React from "react";
import {useLanguage} from "../language";

export function reportCoordinates(x,y) {
  if(x==null||y==null||x===""||y==="")return null;
  x=Number(x);
  y=Number(y);
  return [x,y].every(value=>Number.isInteger(value)&&value>=1&&value<=100)?{x,y}:null;
}

export default function ReportLocation({coordinates,ship=false,onNavigate}) {
  const {t}=useLanguage();
  const point=reportCoordinates(coordinates?.x,coordinates?.y);
  if(!point)return null;
  const href="#/map?reportX="+point.x+"&reportY="+point.y+(ship?"&reportShip=1":"");
  return <a className="report-location" href={href} onClick={onNavigate}
    title={t("Show on map","Покажи на картата")}>{point.x}:{point.y}</a>;
}
