import React from "react";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {LanguageProvider} from "../language";
import AlliancePanel,{AllianceNavigation} from "./AlliancePanel";
import usePlayerNotifications from "../utils/usePlayerNotifications";

test.each([
  ["en","Alliance","Pending membership applications"],
  ["bg","Алианс","Чакащи кандидатури за членство"],
])("application badge opens Applications and keeps normal navigation (%s)",(language,alliance,label)=>{
  localStorage.setItem("colonize-mars-language",language);
  const openAlliance=jest.fn();
  const view=count=><LanguageProvider><AllianceNavigation messageCount={0} applicationCount={count} openAlliance={openAlliance}/></LanguageProvider>;
  const {rerender}=render(view(0));
  expect(screen.queryByRole("button",{name:new RegExp(label)})).toBeNull();
  rerender(view(3));
  fireEvent.click(screen.getByRole("button",{name:alliance}));
  expect(openAlliance).toHaveBeenLastCalledWith();
  fireEvent.click(screen.getByRole("button",{name:label+" (3)"}));
  expect(openAlliance).toHaveBeenLastCalledWith("applications");
  rerender(view(0));
  expect(screen.queryByRole("button",{name:new RegExp(label)})).toBeNull();
});

test("existing notification refresh and application decisions update the navigation count",async()=>{
  localStorage.setItem("colonize-mars-language","en");
  sessionStorage.setItem("userId","205");sessionStorage.setItem("authToken","fixture");
  const original=global.fetch;
  let count=0;
  const state=()=>({alliance:{id:1,name:"Fleet",role:"Leader"},
    applications:count?[{id:2,username:"Applicant"}]:[],pendingAllianceApplications:count});
  global.fetch=jest.fn(async(url,options)=>{
    if(options?.method==="POST")count=0;
    const response=url.includes("/notifications/")?{notifications:[],pendingAllianceApplications:count}:state();
    return {ok:true,json:async()=>response};
  });
  function Example(){
    const [tab,setTab]=React.useState(null);
    const {pendingAllianceApplications,applyPendingAllianceApplications}=usePlayerNotifications("", "205");
    return <><AllianceNavigation messageCount={0} applicationCount={pendingAllianceApplications} openAlliance={setTab}/>
      {tab&&<AlliancePanel tab={tab} setTab={setTab} onApplicationsResolved={applyPendingAllianceApplications}/>}</>;
  }
  try{
    render(<LanguageProvider><MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}><Example/></MemoryRouter></LanguageProvider>);
    await waitFor(()=>expect(global.fetch).toHaveBeenCalledWith("/notifications/205",expect.anything()));
    count=1;
    fireEvent(window,new Event("online"));
    fireEvent.click(await screen.findByRole("button",{name:"Pending membership applications (1)"}));
    fireEvent.click(await screen.findByRole("button",{name:"Accept"}));
    await waitFor(()=>expect(screen.queryByRole("button",{name:/Pending membership applications/})).toBeNull());
    expect(screen.getByText("There are no pending applications.")).toBeTruthy();
  }finally{global.fetch=original;sessionStorage.clear();}
});
