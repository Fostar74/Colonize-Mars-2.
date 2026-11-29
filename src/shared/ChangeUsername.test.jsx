import React from "react";
import {fireEvent,render,screen} from "@testing-library/react";
import {LanguageProvider} from "../language";
import ChangeUsername from "./ChangeUsername";

test("a legacy player reviews the new username before sending the change",async()=>{
  localStorage.setItem("colonize-mars-language","bg");
  sessionStorage.setItem("userId","42");
  sessionStorage.setItem("castle",JSON.stringify({username:"~player-42",x:10,y:20}));
  const previousFetch=global.fetch;
  const fetch=jest.fn(async()=>({ok:true,json:async()=>({username:"NewPilot"})}));
  global.fetch=fetch;
  try {
    const onChanged=jest.fn();
    render(<LanguageProvider><ChangeUsername api="" eligible onChanged={onChanged} /></LanguageProvider>);
    fireEvent.click(screen.getByRole("button",{name:"Промяна на потребителското име"}));
    const input=screen.getByRole("textbox",{name:"Ново игрово име"});
    const review=screen.getByRole("button",{name:"Прегледай промяната"});
    fireEvent.change(input,{target:{value:"player@example.test"}});
    fireEvent.click(review);
    expect(screen.getByRole("alert").textContent).toContain("без @");
    fireEvent.change(input,{target:{value:"NewPilot"}});
    fireEvent.click(review);
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button",{name:"Потвърди промяната"}));
    expect(await screen.findByRole("status")).toBeTruthy();
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({userId:"42",username:"NewPilot",confirmed:true});
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(JSON.parse(sessionStorage.getItem("castle"))).toEqual({username:"NewPilot",x:10,y:20});
  } finally {
    global.fetch=previousFetch;
    sessionStorage.clear();
  }
});
