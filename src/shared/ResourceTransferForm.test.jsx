import React from "react";
import {fireEvent,render,screen} from "@testing-library/react";
import {LanguageProvider} from "../language";
import ResourceTransferForm from "./ResourceTransferForm";

const originalFetch=global.fetch;
const recipient={id:2,username:"Explorer",alliance:"Other alliance"};

beforeEach(()=>{
  sessionStorage.setItem("userId","1");
  sessionStorage.setItem("authToken","test-token");
});

afterEach(()=>{
  localStorage.clear();
  sessionStorage.clear();
  global.fetch=originalFetch;
});

test.each([
  ["en","Gold","Confirm transfer","Resources sent! Daily remaining: 29,990"],
  ["bg","Злато","Потвърди изпращането",/Ресурсите са изпратени! Оставащ дневен лимит: 29\s990/]
])("sends resources to a selected player in %s",async(language,gold,submit,success)=>{
  localStorage.setItem("colonize-mars-language",language);
  global.fetch=jest.fn().mockResolvedValue({ok:true,json:async()=>({dailyRemaining:29990})});
  const progress=jest.fn();
  window.addEventListener("game-progress-updated",progress,{once:true});
  render(<LanguageProvider><ResourceTransferForm recipient={recipient} cargoDepotLevel={3} api="/api"/></LanguageProvider>);

  fireEvent.change(screen.getByRole("spinbutton",{name:gold}),{target:{value:"10"}});
  fireEvent.click(screen.getByRole("button",{name:submit}));

  expect((await screen.findByRole("status")).textContent).toMatch(success);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  const [url,request]=global.fetch.mock.calls[0];
  expect(url).toBe("/api/players/send-resources");
  expect(request.method).toBe("POST");
  expect(JSON.parse(request.body)).toEqual({userId:1,recipientId:2,resources:{Gold:10,Iron:0,Water:0,Solar:0}});
  expect(progress).toHaveBeenCalledTimes(1);
});

test.each([{id:1,username:"Self"},{id:2,npc:true,username:"Commander"},{id:"orange-empire-1",username:"Commander"}])(
  "hides the form for $username ($id)",target=>{
    localStorage.setItem("colonize-mars-language","en");
    render(<LanguageProvider><ResourceTransferForm recipient={target} cargoDepotLevel={3} api="/api"/></LanguageProvider>);
    expect(screen.queryByRole("button",{name:"Confirm transfer"})).toBeNull();
  }
);
