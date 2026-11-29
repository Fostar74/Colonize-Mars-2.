import React from "react";
import {render,screen} from "@testing-library/react";
import {LanguageProvider} from "../language";
import InvasionStandings from "./InvasionStandings";

test("a numeric zero elimination flag does not add a digit to the defeat counter",()=>{
  localStorage.setItem("colonize-mars-language","bg");
  try{
    const players=[0,1,2].map(defeats=>({
      userId:defeats+1,rank:defeats+1,username:"Player "+defeats,
      score:0,defeats,waves:10,eliminated:Number(defeats===2),
    }));
    render(<LanguageProvider><InvasionStandings players={players} /></LanguageProvider>);
    expect(screen.getByText("Поражения 0/2")).toBeTruthy();
    expect(screen.getByText("Поражения 1/2 · Нуждае се от подкрепление")).toBeTruthy();
    expect(screen.getByText("Поражения 2/2 · Елиминиран")).toBeTruthy();
  }finally{
    localStorage.removeItem("colonize-mars-language");
  }
});
