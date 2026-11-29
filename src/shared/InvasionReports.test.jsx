import React from "react";
import {render,screen,fireEvent} from "@testing-library/react";
import {LanguageProvider,useLanguage} from "../language";
import {InvasionWaveReport} from "./InvasionReports";

const unit="Explorer Trooper";
const wave={
  base:{name:"Fixture",x:23,y:46},victory:true,defeats:1,enemyUnits:50000,
  alienCasualties:50000,alliancePoints:50000,troopsWounded:4,
  owners:[{userId:1,name:"Fixture",effectiveDamage:50000,points:50000,
    knight:{kind:"cyber",level:10,equipped:{}},
    armies:[{contingentId:null,initial:{[unit]:50},wounded:{[unit]:4},regenerated:{},survivors:{[unit]:46}}]}],
  traceVersion:1,
  report:[{round:1,start:[[],[]],losses:[{},{}],protocols:[[],[]],events:[]}],
};

test("the same recorded invasion wave switches languages and formats points locally",()=>{
  localStorage.setItem("colonize-mars-language","en");
  function Switch() {
    const {choose}=useLanguage();
    return <button type="button" onClick={()=>choose("bg")}>Български</button>;
  }
  const {container}=render(<LanguageProvider><Switch /><InvasionWaveReport result={wave} /></LanguageProvider>);
  expect(screen.getByText("Victory · Defeats: 1/2")).toBeTruthy();
  expect(screen.getByText("Alliance points earned · 50,000")).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"Български"}));
  expect(screen.getByText("Победа · Поражения: 1/2")).toBeTruthy();
  expect(container.textContent.replace(/\u00a0/g," ")).toContain("Получени точки за алианса · 50 000");
  expect(screen.getByText("Дезертьорство · 0")).toBeTruthy();
});

test("historical invasion reports retain the recorded values and omit unknown results",()=>{
  localStorage.setItem("colonize-mars-language","en");
  render(<LanguageProvider><InvasionWaveReport result={{alienCasualties:8,troopsWounded:3}} /></LanguageProvider>);
  expect(screen.getByText("8 aliens eliminated")).toBeTruthy();
  expect(screen.queryByText(/Defeats:/)).toBeNull();
  expect(screen.getByText("Round replay was not recorded for this battle.")).toBeTruthy();
});
