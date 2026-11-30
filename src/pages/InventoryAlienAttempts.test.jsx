import React from "react";
import {act,fireEvent,render,screen} from "@testing-library/react";
import {LanguageProvider} from "../language";
import Inventory from "./Inventory";

const originalFetch=global.fetch;
const originalCrypto=Object.getOwnPropertyDescriptor(global,"crypto");
const {randomUUID}=require("node:crypto");

beforeEach(()=>{
  Object.defineProperty(global,"crypto",{configurable:true,value:{randomUUID}});
});
const item={en:/One additional Alien Base mission/,bg:/Една допълнителна мисия срещу извънземна база/};
const labels={
  en:{tab:"Market Items",quantity:"Activation quantity",confirm:"Confirm and activate",max:"MAX"},
  bg:{tab:"Предмети от пазара",quantity:"Количество за активиране",confirm:"Потвърди и активирай",max:"МАКС."},
};
async function openItem(language,post){
  localStorage.setItem("colonize-mars-language",language);
  sessionStorage.setItem("userId","1");
  sessionStorage.setItem("authToken","fixture");
  global.fetch=jest.fn(async(url,options)=>{
    if(options?.method==="POST")return post();
    return {ok:true,json:async()=>String(url).includes("/inventory/")?{items:{alien_attempt:55}}:{gameProgress:{}}};
  });
  render(<LanguageProvider><Inventory/></LanguageProvider>);
  const names=labels[language];
  fireEvent.click(screen.getByRole("button",{name:names.tab}));
  fireEvent.click(await screen.findByRole("button",{name:item[language]}));
  return {names,quantity:screen.getByRole("spinbutton",{name:names.quantity}),confirm:screen.getByRole("button",{name:names.confirm})};
}
const requests=()=>global.fetch.mock.calls.filter(([,options])=>options?.method==="POST");

afterEach(()=>{
  global.fetch=originalFetch;
  if(originalCrypto)Object.defineProperty(global,"crypto",originalCrypto);
  else delete global.crypto;
  localStorage.clear();
  sessionStorage.clear();
});

test.each([["en","default",1],["bg","editable",40],["en","max",55]])(
  "activates %s %s quantity in one request",async(language,mode,amount)=>{
    let complete;
    const response=new Promise(resolve=>{complete=resolve;});
    const {names,quantity,confirm}=await openItem(language,()=>response);
    expect(quantity.value).toBe("1");
    if(mode==="editable")fireEvent.change(quantity,{target:{value:"40"}});
    if(mode==="max")fireEvent.click(screen.getByRole("button",{name:names.max}));
    expect(quantity.value).toBe(String(amount));
    act(()=>{confirm.click();confirm.click();});
    expect(requests()).toHaveLength(1);
    const [url,options]=requests()[0];
    expect(url).toMatch(/\/inventory\/use-item$/);
    expect(JSON.parse(options.body)).toEqual({userId:"1",item:"alien_attempt",amount,requestId:expect.stringMatching(/^[a-f0-9-]{36}$/)});
    await act(async()=>complete({ok:true,json:async()=>({inventory:{items:{}}})}));
    expect(screen.queryByRole("spinbutton",{name:names.quantity})).toBeNull();
  }
);

test("blocks invalid amounts and retains a usable confirmation after insufficient stock",async()=>{
  const {quantity,confirm}=await openItem("en",async()=>({ok:false,status:400,json:async()=>({message:"You do not have that many items."})}));
  for(const value of ["","0","-1","2.5","56"]){
    fireEvent.change(quantity,{target:{value}});
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
  }
  expect(requests()).toHaveLength(0);
  fireEvent.change(quantity,{target:{value:"40"}});
  fireEvent.click(screen.getByRole("button",{name:"Decrease quantity"}));
  expect(quantity.value).toBe("39");
  fireEvent.click(screen.getByRole("button",{name:"Increase quantity"}));
  expect(quantity.value).toBe("40");
  fireEvent.click(confirm);
  expect((await screen.findByRole("status")).textContent).toBe("You do not have that many items.");
  expect(quantity.value).toBe("40");
  expect(confirm.disabled).toBe(false);
});
