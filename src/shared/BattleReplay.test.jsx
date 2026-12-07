import AlienDefenseDetails from "./AlienDefenseDetails";
import React from "react";
import {fireEvent,render,screen} from "@testing-library/react";
import {LanguageProvider} from "../language";
import BattleReplay from "./BattleReplay";
import {DefenseNetwork} from "./CombatReportArtwork";
import BattleKnights from "./BattleKnights";

test.each([
  ["en","Show round analysis","Round replay was not recorded for this battle.","Empty"],
  ["bg","Покажи анализа на рунда","За тази битка няма запис по рундове.","Празен слот"],
])("shows exactly two four-by-seven formations and honest missing data in %s", (language, analysis, missing, empty) => {
  localStorage.setItem("colonize-mars-language",language);
  const group={id:0,unit:"Explorer Trooper",row:1,column:2,count:100,contingentId:null};
  const round={round:1,start:[[group],[group]],losses:[{0:3},{}],protocols:[[],[]],events:[]};
  const {container}=render(<LanguageProvider>
    <BattleReplay result={{traceVersion:1,report:[round]}} />
    <BattleReplay result={{report:[]}} />
    <BattleKnights knights={{attacker:{kind:"cyber",level:1,equipped:{}}}} />
  </LanguageProvider>);
  expect(Array.from(container.querySelectorAll(".battle-replay-grid")).map(grid=>grid.children.length)).toEqual([28,28]);
  const tile=container.querySelector(".battle-replay-grid").children[23].querySelector(".report-troop-tile");
  expect(tile.querySelector(".report-troop-art img")).toBeTruthy();
  expect(Array.from(tile.querySelectorAll(".troop-tile-counts strong"),node=>node.textContent)).toEqual(["100","3"]);
  expect(container.querySelector(".combat-defense-network")).toBeNull();
  expect(screen.getByText(missing)).toBeTruthy();
  expect(screen.getAllByText(empty)).toHaveLength(6);
  fireEvent.click(screen.getByRole("button",{name:analysis}));
  expect(screen.getByRole("list")).toBeTruthy();
});

test.each([
  ["en","Xeno Trooper","Explorer Trooper","Inferno Knight","Military upgrades","Neural Command"],
  ["bg","Ксеновойник","Войник изследовател","Inferno Knight","Военни подобрения","Невронно командване"],
])("localizes the recorded Alien Base defense independently from the attacking unit in %s",
  (language,alien,human,knight,upgrades,protocol) => {
    localStorage.setItem("colonize-mars-language",language);
    const unit="Explorer Trooper";
    const group={id:0,unit,row:1,column:0,count:100};
    const defense={
      unitNames:{[unit]:["Xeno Trooper","Ксеновойник"]},
      military:{Ground:{attack:11,defense:11}},
      protocolTiers:{"Battle Command":3},
      effectiveProtocols:{desertion:6},
    };
    const equipment={WEAPON:{slot:"WEAPON",rarity:"Epic",level:20,stars:4,effects:[{kind:"enemyUnitAttack",target:unit,value:10}]}};
    const round={
      round:1,start:[[group],[group]],losses:[{},{}],protocols:[[],[]],
      events:[{sourceGroup:0,targetGroup:0,sourceSide:1,targetSide:0,unit,target:unit,units:100,appliedDamage:300,targetLoss:0}],
    };
    const {container}=render(<LanguageProvider>
      <AlienDefenseDetails defense={defense} />
      <BattleReplay result={{traceVersion:1,report:[round],alienDefense:defense}} />
      <BattleKnights knights={{defender:{kind:"alien-inferno",level:20,equipped:equipment}}} alienUnitNames={defense.unitNames} />
    </LanguageProvider>);
    const boards=container.querySelectorAll(".battle-replay-grid");
    expect(boards[0].querySelector("[title]").getAttribute("title")).toMatch(new RegExp("^"+human+" ·"));
    expect(boards[1].querySelector("[title]").getAttribute("title")).toMatch(new RegExp("^"+alien+" ·"));
    expect(screen.getByText(upgrades)).toBeTruthy();
    expect(screen.getByText(new RegExp(protocol))).toBeTruthy();
    expect(screen.getByText(new RegExp(knight))).toBeTruthy();
    expect(container.querySelector(".battle-knight-slot.rarity-epic").textContent).toContain("★★★★");
    fireEvent.click(screen.getByRole("button",{name:/Show round analysis|Покажи анализа на рунда/}));
    expect(container.querySelector(".battle-replay ol").textContent).toContain(alien);
  }
);

test("shows a participating Defense Network through its destruction and hides it in later rounds",()=>{
  const {container,rerender}=render(<LanguageProvider><DefenseNetwork grid={{level:1,startHealth:100,endHealth:0}}/></LanguageProvider>);
  expect(container.querySelector(".combat-defense-network").textContent).toContain("100 → 0");
  rerender(<LanguageProvider><DefenseNetwork grid={{level:1,startHealth:0,endHealth:0}}/></LanguageProvider>);
  expect(container.querySelector(".combat-defense-network")).toBeNull();
});
