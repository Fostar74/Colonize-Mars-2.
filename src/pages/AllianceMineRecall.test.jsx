import React from "react";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {LanguageProvider} from "../language";
import AlliancePanel from "./AlliancePanel";

test.each([
  ["en","Recall all armies","Leader",true],
  ["bg","Върни всички армии","Co-Leader",true],
  ["en","Recall all armies","Member",false],
])("mine recall respects role and confirmation in %s for %s",async(language,label,role,allowed)=>{
  const originalFetch=global.fetch,originalConfirm=window.confirm;
  localStorage.setItem("colonize-mars-language",language);
  sessionStorage.setItem("userId","5");
  sessionStorage.setItem("authToken","fixture");
  const state={alliance:{id:3,name:"Fleet",role},allianceMine:{constructionGoal:1000000,mines:[{id:6,status:"construction",resource:"Water",x:45,y:71,constructionPoints:0,arrivedPopulation:0,incomingBuilders:[],measuredAt:Date.now()},
    {id:7,status:"gathering",resource:"Gold",amount:1000,x:50,y:70,canRecallAll:allowed}],contributions:[]}};
  global.fetch=jest.fn(async(_url,options)=>({ok:true,json:async()=>options?.method==="POST"?{recalled:2}:state}));
  window.confirm=jest.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
  try{
    render(<LanguageProvider><MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}>
      <AlliancePanel tab="mine" setTab={()=>{}} />
    </MemoryRouter></LanguageProvider>);
    await screen.findByText(/Fleet/);
    if(!allowed){
      expect(screen.queryByRole("button",{name:label})).toBeNull();
      return;
    }
    const button=screen.getByRole("button",{name:label});
    const posts=()=>global.fetch.mock.calls.filter(([,options])=>options?.method==="POST");
    fireEvent.click(button);
    expect(posts()).toHaveLength(0);
    fireEvent.click(button);
    await waitFor(()=>expect(posts()).toHaveLength(1));
    expect(posts()[0][0]).toContain("/alliance/mine/recall-all");
    expect(JSON.parse(posts()[0][1].body)).toEqual({userId:"5",mineId:7,confirmed:true});
    await screen.findByRole("status");
  }finally{
    global.fetch=originalFetch;
    window.confirm=originalConfirm;
    sessionStorage.clear();
    localStorage.clear();
  }
});
