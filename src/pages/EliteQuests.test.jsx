import React from "react";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {LanguageProvider} from "../language";
import EliteQuests from "./EliteQuests";

afterEach(()=>{localStorage.clear();sessionStorage.clear();jest.restoreAllMocks();});
test("elite missions remain locked until the side quests are claimed",async()=>{
  localStorage.setItem("colonize-mars-language","bg");
  sessionStorage.setItem("userId","7");
  const previous=global.fetch;
  global.fetch=jest.fn().mockResolvedValue({ok:true,json:async()=>({unlocked:false,missions:[]})});
  try{
    render(<LanguageProvider><EliteQuests/></LanguageProvider>);
    expect(await screen.findByText(/Вземи наградите от всички 34/)).toBeTruthy();
    expect(screen.queryByRole("button",{name:"Вземи наградата"})).toBeNull();
  }finally{global.fetch=previous;}
});
test("shows active mission, localized rewards and selected crystal exchange",async()=>{
  localStorage.setItem("colonize-mars-language","bg");
  sessionStorage.setItem("userId","7");
  const previous=global.fetch;
  const data={unlocked:true,universalCrystals:20,missions:[
    {id:10,kind:"labyrinthFloor",target:28,progress:27,status:"active",rewards:[["random",20]]},
    {id:11,status:"locked"}
  ]};
  global.fetch=jest.fn(async(url,options)=>({ok:true,json:async()=>options?.method==="POST"?{...data,universalCrystals:0}:data}));
  try{
    const navigate=jest.fn();
    render(<LanguageProvider><EliteQuests onShowMission={navigate}/></LanguageProvider>);
    expect(await screen.findByText(/Отключи етаж 28/)).toBeTruthy();
    expect(screen.getByText("27 / 28")).toBeTruthy();
    fireEvent.click(screen.getByRole("button",{name:"Покажи ми"}));
    expect(navigate).toHaveBeenCalledWith({panel:"labyrinth"});
    fireEvent.change(screen.getByLabelText("Цвят на кристала"),{target:{value:"red"}});
    fireEvent.click(screen.getByRole("button",{name:"MAX"}));
    fireEvent.click(screen.getByRole("button",{name:"Обмени 20"}));
    await waitFor(()=>expect(global.fetch.mock.calls.some(([url,opt])=>url.endsWith("/convert-crystals")&&JSON.parse(opt.body).color==="red"&&JSON.parse(opt.body).amount===20)).toBe(true));
    expect(await screen.findByText("Кристалите са обменени.")).toBeTruthy();
  }finally{global.fetch=previous;}
});
