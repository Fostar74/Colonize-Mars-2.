import React,{useState} from "react";
import {fireEvent,render,screen} from "@testing-library/react";
import {LanguageProvider} from "../language";
import CampaignArmy from "./CampaignArmy.jsx";

test("shows weighted population and lets players trim an over-cap draft",()=>{
  localStorage.setItem("colonize-mars-language","en");
  function Draft(){
    const [army,setArmy]=useState({});
    return <CampaignArmy available={{"AI General":5000,"Gene Warrior":2}} selected={army} onChange={setArmy} limit={{basis:"population",max:50000}}/>;
  }
  render(<LanguageProvider><Draft/></LanguageProvider>);
  expect(screen.getByText(/Available home army population/).textContent).toContain("50,020");
  fireEvent.click(screen.getByRole("button",{name:"ALL"}));
  expect(screen.getByText(/Selected population/).textContent).toContain("50,020 / 50,000");
  expect(screen.getByText(/Population to remove/).textContent).toContain("20");
  fireEvent.change(screen.getByRole("spinbutton"),{target:{value:"4997"}});
  expect(screen.getByText(/Remaining capacity/).textContent).toContain("10");
});
