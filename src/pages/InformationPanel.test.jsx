import React from "react";
import {fireEvent,render,screen,within} from "@testing-library/react";
import {LanguageProvider} from "../language";
import InformationPanel from "./InformationPanel";
import {defenseGridLevels} from "../shared/unitEconomy";

test.each([
  ["en","Buildings","Building","Choose level","Base hourly production","Attack"],
  ["bg","Сгради","Сграда","Избери ниво","Базов добив на час","Атака"],
])("shows the Defensive Network table only for its own building in %s",(language,buildings,building,level,production,attack)=>{
  localStorage.setItem("colonize-mars-language",language);
  render(<LanguageProvider><InformationPanel onClose={()=>{}}/></LanguageProvider>);
  fireEvent.click(screen.getByRole("button",{name:buildings}));
  const picker=screen.getByRole("combobox",{name:building,exact:true});
  expect(screen.getByText(production)).toBeTruthy();
  expect(screen.queryByRole("table")).toBeNull();

  fireEvent.change(picker,{target:{value:"Defense Grid"}});
  const table=screen.getByRole("table");
  fireEvent.change(screen.getByRole("combobox",{name:level}),{target:{value:"2"}});
  const attackRow=within(table).getByRole("rowheader",{name:attack}).closest("tr");
  expect(attackRow.cells[1].textContent).toBe(defenseGridLevels[2].attack.toLocaleString(language==="bg"?"bg-BG":"en-US"));

  fireEvent.change(picker,{target:{value:"Iron Driller"}});
  expect(screen.queryByRole("table")).toBeNull();
  expect(screen.getByText(production)).toBeTruthy();
  expect(screen.getByRole("combobox",{name:level}).value).toBe("1");
});
