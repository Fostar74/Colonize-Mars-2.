import React from "react";
import {act,render,screen} from "@testing-library/react";
import {LanguageProvider} from "../language";
import {IncomingAttackTiming} from "./IncomingAttacks";

test("the server-adjusted timer counts down and keeps the authoritative arrival after zero",()=>{
  jest.useFakeTimers();
  localStorage.setItem("colonize-mars-language","en");
  jest.setSystemTime(new Date("2026-12-01T13:00:00Z"));
  try{
    const {container}=render(<LanguageProvider>
      <IncomingAttackTiming arrival={Date.parse("2026-12-01T13:00:12Z")} offset={10000}/>
    </LanguageProvider>);
    expect(screen.getByText(/Arrives in 00:00:02/)).toBeTruthy();
    act(()=>jest.advanceTimersByTime(1000));
    expect(screen.getByText(/Arrives in 00:00:01/)).toBeTruthy();
    act(()=>jest.advanceTimersByTime(1000));
    expect(screen.getByText(/Awaiting battle result/)).toBeTruthy();
    expect(container.querySelector("time").dateTime).toBe("2026-12-01T13:00:12.000Z");
  }finally{
    localStorage.removeItem("colonize-mars-language");
    jest.useRealTimers();
  }
});
