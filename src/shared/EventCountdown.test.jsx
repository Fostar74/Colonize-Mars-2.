import React from "react";
import {render,screen,within} from "@testing-library/react";
import {LanguageProvider} from "../language";
import EventCountdown from "./EventCountdown";

test.each([
  ["en","Event starts in","Event ends in","Event available","Next start"],
  ["bg","Събитието започва след","Събитието приключва след","Събитието е достъпно","Следващо начало"],
])("countdown updates four boxes and the exact UTC date in %s",(language,starts,ends,available,next)=>{
  localStorage.setItem("colonize-mars-language",language);
  try{
    const startsAt=Date.UTC(2026,11,5),endsAt=Date.UTC(2026,11,6),nextStartsAt=Date.UTC(2026,11,12);
    const schedule={startsAt,endsAt,nextStartsAt};
    const view=clock=><LanguageProvider><EventCountdown title="Invasion" clock={clock} schedule={schedule} remainingAttempts={1}/></LanguageProvider>;
    const {rerender,container}=render(view(startsAt-10000));
    const timer=screen.getByRole("timer");
    expect(within(timer).getByText("10")).toBeTruthy();
    expect(timer.children).toHaveLength(4);
    expect(screen.getByText(starts)).toBeTruthy();
    expect(container.querySelector("time").dateTime).toBe("2026-12-05T00:00:00.000Z");
    rerender(view(startsAt-9000));
    expect(within(timer).getByText("09")).toBeTruthy();
    rerender(view(startsAt));
    expect(screen.getByText(ends)).toBeTruthy();
    expect(screen.getByText(available)).toBeTruthy();
    expect(screen.getByText(next,{exact:false})).toBeTruthy();
    expect(container.querySelector("time").dateTime).toBe("2026-12-12T00:00:00.000Z");
  }finally{
    localStorage.removeItem("colonize-mars-language");
  }
});
