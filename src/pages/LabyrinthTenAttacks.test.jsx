import React from "react";
import {act,fireEvent,render,screen,within} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {LanguageProvider} from "../language";
import {EventsPanel} from "./Game";

const originalFetch=global.fetch;
const monster={room:51,name:"Spore Mutant",hp:51000,damage:2325};
const knight={maxHp:30000};
const status={unlocked:true,room:51,stage:6,chamber:1,missionsToday:1,missionsPerDay:10,knight,monster};
const battle={room:51,battleId:"battle-1",startedAt:1234,round:4,knightHp:30000,monsterHp:51000,monsterMaxHp:51000,combatVersion:3,knight,monster,log:[]};
const response=(data,ok=true)=>({ok,json:async()=>data});

async function openBattle(language,sendStrike,total=10){
  localStorage.setItem("colonize-mars-language",language);
  sessionStorage.setItem("userId","1");
  const actions=[];
  global.fetch=jest.fn(async(url,options)=>{
    if(String(url).endsWith("/events/1"))return response({saturdayInvasion:{alliances:[],players:[]},labyrinth:status});
    if(!String(url).endsWith("/events/labyrinth/battle"))return response({reports:[]});
    const body=JSON.parse(options.body);
    if(body.action==="status")return response({status,battle});
    actions.push(body);
    return sendStrike(actions.length,body);
  });
  render(<LanguageProvider><MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}><EventsPanel/></MemoryRouter></LanguageProvider>);
  fireEvent.click(await screen.findByRole("button",{name:language==="bg"?/Продължи битката/:/Continue battle/}));
  const dialog=within(screen.getByRole("dialog"));
  const button=dialog.getByRole("button",{name:total+(language==="bg"?" атаки":" attacks")});
  return {dialog,button,actions};
}
const roundResult=count=>({status,battle:{...battle,round:battle.round+count,knightHp:battle.knightHp-count,monsterHp:battle.monsterHp-count*1000}});

afterEach(()=>{
  global.fetch=originalFetch;
  localStorage.clear();
  sessionStorage.clear();
});

test.each(["en","bg"])("awaits and chains exactly 10 strikes in %s; blocks duplicate clicks",async language=>{
  let release;
  const first=new Promise(resolve=>{release=resolve;});
  const {dialog,button,actions}=await openBattle(language,count=>count===1?first:response(roundResult(count)));
  act(()=>{button.click();button.click();});
  expect(actions).toHaveLength(1);
  expect(button.disabled).toBe(true);
  expect(dialog.getByRole("button",{name:language==="bg"?/АТАКУВАЙ/:/ATTACK/}).disabled).toBe(true);
  expect(dialog.getByRole("button",{name:language==="bg"?/Критичен удар/:/Critical Hit/}).disabled).toBe(true);
  expect(dialog.getByRole("button",{name:language==="bg"?/Регенерация/:/Regeneration/}).disabled).toBe(true);
  expect(dialog.getByRole("button",{name:language==="bg"?/Автоматична битка/:/Auto battle/}).disabled).toBe(true);
  expect(dialog.getByRole("status").textContent).toMatch(/0\/10/);
  await act(async()=>release(response(roundResult(1))));
  expect(actions).toHaveLength(10);
  expect(actions).toEqual(Array.from({length:10},(_,i)=>({
    userId:1,action:"strike",expectedBattle:{battleId:"battle-1",startedAt:1234,room:51,round:4+i}
  })));
  expect(dialog.getByRole("status").textContent).toMatch(/10\/10/);
  expect(dialog.getByRole("button",{name:/15/}).disabled).toBe(false);
});

test("100 attacks sends ten guarded batches and locks the other attack controls",async()=>{
  let release;
  const first=new Promise(resolve=>{release=resolve;});
  const {dialog,button,actions}=await openBattle("bg",count=>count===1?first:response({
    ...roundResult(count),battle:{...roundResult(count).battle,round:4+count*10}
  }),100);
  const ten=dialog.getByRole("button",{name:"10 атаки"});
  act(()=>{button.click();button.click();ten.click();});
  expect(actions).toHaveLength(1);
  expect(ten.disabled).toBe(true);
  expect(dialog.getByRole("status").textContent).toMatch(/0\/100/);
  await act(async()=>release(response({...roundResult(1),battle:{...roundResult(1).battle,round:14}})));
  expect(actions).toEqual(Array.from({length:10},(_,i)=>({
    userId:1,action:"strike",strikes:10,expectedBattle:{battleId:"battle-1",startedAt:1234,room:51,round:4+i*10}
  })));
  expect(dialog.getByRole("status").textContent).toMatch(/100\/100/);
});

test.each([["victory","VICTORY!"],["defeat","DEFEAT"],["missing","3/10 attacks completed."]])(
  "stops after the authoritative %s without starting another battle",async(outcome,notice)=>{
    const {dialog,button,actions}=await openBattle("en",count=>count<3?response(roundResult(count)):
      response({status,battle:null,gainedHp:30,...(outcome==="missing"?{}:{[outcome]:true})}));
    fireEvent.click(button);
    expect((await dialog.findByText(text=>text.startsWith(notice))).textContent).toContain(notice);
    expect(actions).toHaveLength(3);
    expect(actions.every(action=>action.action==="strike")).toBe(true);
    expect(dialog.queryByRole("button",{name:"10 attacks"})).toBeNull();
  }
);

test("stops on a stale-state error and displays the returned round",async()=>{
  const {dialog,button,actions}=await openBattle("en",count=>count===1?response(roundResult(1)):
    response({...roundResult(3),message:"The battle changed. Review its current state."},false));
  fireEvent.click(button);
  expect((await dialog.findByText("The battle changed. Review its current state.")).textContent).toMatch(/changed/);
  expect(actions).toHaveLength(2);
  expect(dialog.getByRole("button",{name:/Round 8/}).disabled).toBe(false);
});

test("final chamber renders three ordered doors and submits the selected door",async()=>{
  localStorage.setItem("colonize-mars-language","en");
  sessionStorage.setItem("userId","1");
  const finalStatus={...status,room:300,stage:30,chamber:10,missionsToday:10,bonusBattles:6,finalDoors:[
    {id:"left",name:"Void Sentinel"},{id:"center",name:"Helen of Troy"},{id:"right",name:"Alien Overlord"}]};
  const actions=[];
  global.fetch=jest.fn(async(url,options)=>{
    if(String(url).endsWith("/events/1"))return response({saturdayInvasion:{alliances:[],players:[]},labyrinth:finalStatus});
    if(!String(url).endsWith("/events/labyrinth/battle"))return response({reports:[]});
    const body=JSON.parse(options.body);
    if(body.action==="status")return response({status:finalStatus,battle:null});
    actions.push(body);
    return response({status:finalStatus,battle:{...battle,room:300,monster:{...monster,name:"Helen of Troy",door:"center"},combatVersion:6}});
  });
  render(<LanguageProvider><MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}><EventsPanel/></MemoryRouter></LanguageProvider>);
  fireEvent.click(await screen.findByRole("button",{name:/ENTER THE LABYRINTH/}));
  const dialog=within(screen.getByRole("dialog"));
  fireEvent.click(dialog.getByRole("button",{name:/OPEN GATE AND ENTER/}));
  expect(dialog.getByText("⚔️ Available battles: 6")).toBeTruthy();
  expect(dialog.getByText(/Daily battles used: 10 \/ 10 · Extra battles: 6/)).toBeTruthy();
  const choices=dialog.getAllByRole("button").filter(b=>["Void Sentinel","Helen of Troy","Alien Overlord"].includes(b.textContent));
  expect(choices.map(b=>b.textContent)).toEqual(["Void Sentinel","Helen of Troy","Alien Overlord"]);
  fireEvent.click(choices[1]);
  expect(actions).toEqual([{userId:1,action:"start",room:300,door:"center"}]);
  expect(await dialog.findByRole("button",{name:/ATTACK/})).toBeTruthy();
});
