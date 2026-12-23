import React from "react";
import {render,screen} from "@testing-library/react";
import {LanguageProvider} from "../language";
import {AlienBattleItemReport} from "./AlienBattleItems";

afterEach(()=>localStorage.clear());

test.each([
  ["en","Population revived by Medic","Population sent to hospital","Permanent population losses"],
  ["bg","Възстановена от Медика популация","Популация в болницата","Окончателно загубена популация"],
  ["ru","Население, восстановленное медиком","Население в госпитале","Безвозвратные потери населения"]
])("reports weighted population recovery, not unit counts (%s)",async(language,revived,hospital,permanent)=>{
  localStorage.setItem("colonize-mars-language",language);
  const result={combatProfileVersion:2,medicHealed:{"Gene Warrior":50,Railgunner:20},
    wounded:{"Gene Warrior":30,Railgunner:12},permanentDeaths:{"Gene Warrior":20,Railgunner:8}};
  render(<LanguageProvider><AlienBattleItemReport result={result}/></LanguageProvider>);
  expect(await screen.findByText(revived+" · 520")).toBeTruthy();
  expect(screen.getByText(hospital+" · 312")).toBeTruthy();
  expect(screen.getByText(permanent+" · 208")).toBeTruthy();
});
