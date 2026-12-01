import React from "react";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {LanguageProvider} from "../language";
import ReportShare from "./ReportShare";

test("copy uses the reviewed snapshot and alliance delivery requires confirmation",async()=>{
  const originalFetch=global.fetch,originalConfirm=window.confirm;
  const clipboard=jest.fn(async()=>{});
  Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:clipboard}});
  localStorage.setItem("colonize-mars-language","en");
  global.fetch=jest.fn(async()=>({ok:true,json:async()=>({text:"Round 1\nResources: Gold × 250",alliance:{name:"NOVA",id:7}})}));
  window.confirm=jest.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
  try{
    render(<LanguageProvider><ReportShare api="" userId="5" type="orange" id={9}/></LanguageProvider>);
    fireEvent.click(screen.getByRole("button",{name:"Share report"}));
    const preview=await screen.findByRole("textbox",{name:"Report preview"});
    fireEvent.click(screen.getByRole("button",{name:"Copy report"}));
    await waitFor(()=>expect(clipboard).toHaveBeenCalledWith(preview.value));
    const send=screen.getByRole("button",{name:"Send report"});
    fireEvent.click(send);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    fireEvent.click(send);
    await screen.findByText("Report shared successfully.");
    expect(window.confirm).toHaveBeenCalledWith("Send this report to NOVA?");
    expect(JSON.parse(global.fetch.mock.calls[1][1].body)).toMatchObject({reportType:"orange",reportId:9,scope:"alliance",destinationId:7});
  }finally{
    global.fetch=originalFetch;
    window.confirm=originalConfirm;
    localStorage.removeItem("colonize-mars-language");
    delete navigator.clipboard;
  }
});
