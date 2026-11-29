import React from "react";
import {fireEvent,render,screen} from "@testing-library/react";
import {LanguageProvider} from "../language";
import Quests from "./Quests";

test.each([["en","Show me","Level"],["bg","Покажи ми","Ниво"]])("mining displays the required level and visits the unfinished building in %s",async(language,show,level)=>{
  const originalFetch=global.fetch;
  localStorage.setItem("colonize-mars-language",language);
  sessionStorage.setItem("userId","1");
  global.fetch=jest.fn(async url=>({ok:true,json:async()=>url.includes("/tutorial/")?{missions:[{
    id:1,number:1,kind:"mines",title:"Марсиански добив",titleEn:"Martian Mining",
    description:"До ниво 3",descriptionEn:"To level 3",unlocked:true,available:true,
    progress:3,target:4,reward:3000,objectives:["Gold Synthesizer","Iron Driller","Water Extractor","Solar Array"]
      .map((name,index)=>({name,progress:index===1?2:3,target:3})),
  }]}:{gameProgress:{structures:{}}}}));
  try{
    const showBase=jest.fn();
    render(<LanguageProvider><Quests onShowBase={showBase}/></LanguageProvider>);
    const button=await screen.findByRole("button",{name:show});
    expect(screen.getByText("3 / 4")).toBeTruthy();
    expect(screen.getByText(new RegExp(level+" 2 / 3"))).toBeTruthy();
    fireEvent.click(button);
    expect(showBase).toHaveBeenCalledWith({section:"Resources",building:"Iron Driller"});
  }finally{
    global.fetch=originalFetch;
    localStorage.clear();
    sessionStorage.clear();
  }
});
