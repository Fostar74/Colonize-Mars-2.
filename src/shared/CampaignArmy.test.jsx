import React,{useState} from "react";
import {fireEvent,render,screen} from "@testing-library/react";
import {LanguageProvider} from "../language";
import CampaignArmy from "./CampaignArmy.jsx";

test("shortcuts, category buttons and exact inputs all respect weighted capacity",()=>{
  localStorage.setItem("colonize-mars-language","en");
  function Draft(){
    const [army,setArmy]=useState({});
    return <CampaignArmy available={{"AI General":5000,"Gene Warrior":2,"Railgunner":32}} selected={army} onChange={setArmy} limit={{basis:"population",max:50000}}/>;
  }
  render(<LanguageProvider><Draft/></LanguageProvider>);
  const total=()=>screen.getByText(/Selected population/).textContent;
  const general=screen.getByRole("spinbutton",{name:/AI General/});
  expect(screen.getByText(/Available home army population/).textContent).toContain("50,052");
  fireEvent.click(screen.getByRole("button",{name:"¼"}));
  expect(total()).toContain("12,500 / 50,000");
  fireEvent.click(screen.getByRole("button",{name:"MAX"}));
  expect(total()).toContain("50,000 / 50,000");
  fireEvent.click(screen.getByRole("button",{name:"CLEAR"}));
  fireEvent.change(screen.getByRole("slider",{name:/AI General/}),{target:{value:"4998"}});
  fireEvent.click(screen.getByRole("button",{name:"Ranged"}));
  expect(general.value).toBe("4998");
  expect(screen.getByRole("spinbutton",{name:/Railgunner/}).value).toBe("20");
  fireEvent.change(general,{target:{value:"5000"}});
  expect(general.value).toBe("4998");
  expect(total()).toContain("50,000 / 50,000");
});
