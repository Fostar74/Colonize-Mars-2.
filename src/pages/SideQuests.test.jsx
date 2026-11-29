import React from "react";
import {fireEvent,render,screen} from "@testing-library/react";
import {LanguageProvider} from "../language";
import SideQuests from "./SideQuests";

test.each([
  ["en","Steel Precision","Locked","Claim reward"],
  ["bg","Стоманена прецизност","Заключена","Вземи наградата"],
])("displays active and locked quests in %s",async(language,title,locked,claim)=>{
  const oldFetch=global.fetch;
  localStorage.setItem("colonize-mars-language",language);
  sessionStorage.setItem("userId","7");
  global.fetch=jest.fn().mockResolvedValue({ok:true,json:async()=>({missions:[
    {id:1,title:{en:"Steel Precision",bg:"Стоманена прецизност"},kind:"train",target:50,detail:"Railgunner",
      progress:50,status:"complete",rewards:[["army","Railgunner",50]]},
    {id:2,status:"locked"}
  ]})});
  try{
    render(<LanguageProvider><SideQuests/></LanguageProvider>);
    expect(await screen.findByText(title)).toBeTruthy();
    expect(screen.getByText(locked)).toBeTruthy();
    expect(screen.getByRole("button",{name:claim})).toBeTruthy();
  }finally{
    global.fetch=oldFetch;
    localStorage.clear();
    sessionStorage.clear();
  }
});

const catalog=require("../../database/sideQuestCatalog");
const destinations=[
  {tab:"units",unit:"Railgunner"},{tab:"units",unit:"Exo-Soldier"},{tab:"units",unit:"Pulse Sniper"},
  {tab:"units",unit:"Plasma Bladesman"},{tab:"units",unit:"Rover Scout"},{tab:"units",unit:"Demolition Bot"},
  {map:"/map?questMine=1"},{map:"/map?questAlien=3"},{map:"/map?questPlayers=1"},{panel:"alliance",tab:"market"},
  {panel:"avatar"},{tab:"units",unit:"Hoverbike Rider"},{tab:"units",unit:"Missile Carrier"},
  {tab:"units",unit:"Nano Shieldman"},{tab:"units",unit:"Drone Operator"},{tab:"units",unit:"Mech Walker"},
  {map:"/map?questAlien=9"},{map:"/map?questShip=1"},{panel:"labyrinth"},{panel:"equipment"},
  {tab:"units",unit:"Particle Blaster"},{tab:"units",unit:"Hover Drone Rider"},{map:"/map?questAlien=12"},
  {tab:"units",unit:"Orbital Strike Beacon"},{panel:"alliance",tab:"reinforcements"},{map:"/map?campaign=1"},
  {panel:"labyrinth"},{map:"/map?questAlien=16"},{tab:"units",unit:"AI General"},{tab:"units",unit:"Gene Warrior"},
  {map:"/map?questAlien=18"},{map:"/map?questAlien=19"},{tab:"units",reserve:false},{panel:"hospital"},
];

test.each([["en","Show me"],["bg","Покажи ми"]])("all 34 side missions navigate through their buttons in %s",async(language,show)=>{
  const oldFetch=global.fetch;
  localStorage.setItem("colonize-mars-language",language);
  global.fetch=jest.fn().mockResolvedValue({ok:true,json:async()=>({missions:catalog.map(quest=>({...quest,status:"active",progress:0}))})});
  try{
    const navigate=jest.fn();
    const structures=Object.fromEntries(["Training Center","Drone Factory","Vehicle Bay","Order","Combat Simulator"].map(building=>[building,30]));
    render(<LanguageProvider><SideQuests onShowMission={navigate} player={{structures,army:{"Rover Scout":1}}}/></LanguageProvider>);
    const buttons=await screen.findAllByRole("button",{name:show,exact:true});
    expect(buttons).toHaveLength(catalog.length);
    for(const button of buttons)fireEvent.click(button);
    expect(navigate.mock.calls.map(([destination])=>destination)).toEqual(destinations);
  }finally{
    global.fetch=oldFetch;
    localStorage.clear();
  }
});

test("training missions guide the player through the building, training and reserve steps",()=>{
  const {sideQuestDestination}=require("../shared/questDestination");
  const quest=catalog[0];
  expect(sideQuestDestination(quest,{})).toEqual({building:"Drone Factory"});
  expect(sideQuestDestination(quest,{structures:{"Drone Factory":30}})).toEqual({tab:"units",unit:"Railgunner"});
  expect(sideQuestDestination(quest,{barracksReserve:{Railgunner:1}})).toEqual({tab:"units",reserve:true});
});
