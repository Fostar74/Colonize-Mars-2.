import "@testing-library/jest-dom";
import React from "react";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {LanguageProvider} from "../language";
import AlliancePanel from "../pages/AlliancePanel";
import InvasionStartButton from "./InvasionStartButton";

const originalFetch=global.fetch;
afterEach(()=>{
  global.fetch=originalFetch;
  sessionStorage.clear();
  localStorage.clear();
});

test.each(["Leader","Co-Leader","Member"])("Alliance panel uses the existing start endpoint for %s",async role=>{
  localStorage.setItem("colonize-mars-language","bg");
  sessionStorage.setItem("userId","5");
  sessionStorage.setItem("authToken","fixture");
  const alliance={id:3,name:"Fleet",role};
  let run=null;
  global.fetch=jest.fn(async(url,options)=>{
    if(url.endsWith("/alliance/5"))return {ok:true,json:async()=>({alliance})};
    if(url.endsWith("/events/5"))return {ok:true,json:async()=>({saturdayInvasion:{active:true,alliance:{...alliance,canStart:!run,run}}})};
    expect(url).toMatch(/\/events\/saturday-invasion\/start$/);
    expect(JSON.parse(options.body)).toEqual({userId:5});
    run={id:7,status:"active"};
    return {ok:true,json:async()=>({success:true})};
  });
  render(<LanguageProvider><MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}>
    <AlliancePanel tab="members" setTab={()=>{}}/>
  </MemoryRouter></LanguageProvider>);
  await screen.findByText(/Fleet/);
  const button=screen.queryByRole("button",{name:"Стартирай за алианса"});
  if(role==="Member"){
    expect(button).toBeNull();
    return;
  }
  await waitFor(()=>expect(button).toBeEnabled());
  fireEvent.click(button);
  fireEvent.click(screen.getByRole("button",{name:"Стартиране…"}));
  await screen.findByText("Събитието е стартирано за алианса.");
  await waitFor(()=>expect(screen.getByRole("button",{name:"Стартирай за алианса"})).toBeDisabled());
  expect(screen.getByText("Алиансът ти вече започна нашествието за тази събота.")).toBeInTheDocument();
  expect(global.fetch.mock.calls.filter(([,options])=>options?.method==="POST")).toHaveLength(1);
});

test.each([
  [false,null,"The Saturday invasion can only be started on Saturday (UTC)."],
  [true,{status:"active"},"Your alliance has already started this Saturday's invasion."],
  [true,{status:"completed"},"Your alliance has already started this Saturday's invasion."],
])("Events keeps the disabled control visible (active %s, run %j)",(active,run,reason)=>{
  localStorage.setItem("colonize-mars-language","en");
  global.fetch=jest.fn();
  render(<LanguageProvider><InvasionStartButton role="Co-Leader" status={{active,alliance:{canStart:false,run}}}/></LanguageProvider>);
  const button=screen.getByRole("button",{name:"Start for my alliance"});
  expect(button).toBeDisabled();
  expect(screen.getByText(reason)).toBeInTheDocument();
  fireEvent.click(button);
  expect(global.fetch).not.toHaveBeenCalled();
});

test("test attempts display all counts and submit the visible attempt to the original endpoint",async()=>{
  localStorage.setItem("colonize-mars-language","en");
  global.fetch=jest.fn(async()=>({ok:true,json:async()=>({success:true})}));
  const onRefresh=jest.fn(async()=>{});
  const component=(remaining,blocked=false)=><LanguageProvider>
    <InvasionStartButton api="" userId="5" role="Leader" headers={{}} onRefresh={onRefresh}
      status={{active:true,alliance:{canStart:remaining>0&&!blocked,testAttempts:{remaining,total:3,blocked}}}}/>
  </LanguageProvider>;
  const {rerender}=render(component(3));
  expect(screen.getByText("3/3")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"Start for my alliance"}));
  await screen.findByText("Event started for your alliance.");
  expect(global.fetch).toHaveBeenCalledWith("/events/saturday-invasion/start",expect.objectContaining({
    method:"POST",body:JSON.stringify({userId:5,testAttempt:3}),
  }));
  rerender(component(2,true));
  expect(screen.getByText("2/3")).toBeInTheDocument();
  expect(screen.getByRole("button",{name:"Start for my alliance"})).toBeDisabled();
  rerender(component(1));
  expect(screen.getByText("1/3")).toBeInTheDocument();
  expect(screen.getByRole("button",{name:"Start for my alliance"})).toBeEnabled();
  rerender(component(0));
  expect(screen.getByText("0/3")).toBeInTheDocument();
  expect(screen.getByRole("button",{name:"Start for my alliance"})).toBeDisabled();
});
