import React from "react";
import {fireEvent,render,screen,waitFor,within} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {LanguageProvider} from "../language";
import ReportsPanel from "./ReportsPanel";
import SharedBattleReport from "../shared/SharedBattleReport";
import {gatheringReportNoticeText,isGatheringReportNotice} from "../shared/gatheringReports";

test("economic alerts identify both return types and localize the credited resource",()=>{
  const notice={kind:"gathering_return",allianceName:"Gold · 1500"};
  const bg={t:(en,bg)=>bg,label:()=> "Злато",locale:"bg-BG"};
  const en={t:en=>en,label:value=>value,locale:"en-US"};
  expect(isGatheringReportNotice(notice)).toBe(true);
  expect(isGatheringReportNotice({kind:"alliance_mine_recalled"})).toBe(true);
  expect(isGatheringReportNotice({kind:"alliance_mine_started"})).toBe(false);
  expect(gatheringReportNoticeText(notice,bg)).toContain("Злато · "+(1500).toLocaleString("bg-BG"));
  expect(gatheringReportNoticeText(notice,en)).toContain("Gold · 1,500");
});

test("opening a leaf clears only that category and keeps all pages",async()=>{
  localStorage.setItem("colonize-mars-language","en");
  sessionStorage.setItem("userId","213");
  const reports=Array.from({length:7},(_,i)=>({id:i+1,quantity:1,target:{username:"Pilot "+(i+1)},report:{scoutedAt:i+1}}));
  let keys=[...reports.map(report=>"scout:"+report.id),"gathering:1","trade:1","orange:1"];
  const summary=()=>({unreadKeys:keys,combat:keys.filter(key=>/^(scout|orange):/.test(key)).length,economy:keys.filter(key=>/^(gathering|trade):/.test(key)).length});
  const onRead=jest.fn(),before=global.fetch;
  const categories=[];
  global.fetch=jest.fn(async(url,options)=>{
    let data;
    if(url.endsWith("/read")){
      const {category}=JSON.parse(options.body);
      categories.push(category);
      keys=keys.filter(key=>!key.startsWith(category+":"));
      data=summary();
    }else data={playerScoutMissions:reports,gatheringReports:[{id:1,mineId:42,amount:1,resource:"Gold",returnedAt:10}],
      tradeReports:[{id:1,sender:"Pilot",body:"Received water",sentAt:11}],reportUnread:summary()};
    return {ok:true,json:async()=>data};
  });
  try{
    render(<MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}><LanguageProvider><ReportsPanel initialTab="espionage" onRead={onRead}/></LanguageProvider></MemoryRouter>);
    await waitFor(()=>expect(categories).toEqual(["scout"]));
    expect(screen.getAllByRole("heading",{level:3})).toHaveLength(5);
    fireEvent.click(screen.getByRole("button",{name:"Next"}));
    expect(screen.getAllByRole("heading",{level:3})).toHaveLength(2);
    expect(screen.queryByRole("checkbox",{name:"Unread only"})).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:/Economy/}));
    await waitFor(()=>expect(categories).toEqual(["scout","gathering"]));
    expect(screen.getByText("1 gold").closest("p").textContent).toBe("Your workers returned to your base and brought 1 gold.");
    fireEvent.click(screen.getByRole("button",{name:/^Trade/}));
    await waitFor(()=>expect(categories).toEqual(["scout","gathering","trade"]));
    expect(screen.getByRole("heading",{name:/Trade report/})).toBeTruthy();
    expect(onRead).toHaveBeenLastCalledWith({unreadKeys:["orange:1"],combat:1,economy:0});
  }finally{global.fetch=before;sessionStorage.removeItem("userId");}
});

test.each([
  ["en","Report pages","Next","Previous","Economy"],
  ["bg","Страници с доклади","Следваща","Предишна","Икономика"],
])("report pagination shows 5+2 and resets on category changes (%s)",async(language,pages,next,previous,economy)=>{
  localStorage.setItem("colonize-mars-language",language);
  const reports=Array.from({length:7},(_,i)=>({
    id:i+1,quantity:1,target:{username:"Scout fixture "+(i+1)},report:{scoutedAt:i+1},
  }));
  const fetchBefore=global.fetch;
  global.fetch=jest.fn(async()=>({ok:true,json:async()=>({
    playerScoutMissions:reports,
    gatheringReports:[{id:1,mineId:42,returnedAt:10,resource:"Iron",amount:5000,source:"alliance",reason:"cargo_full",x:12,y:34,units:{"Mech Walker":9}}],
  })}));
  try{
    render(<MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}><LanguageProvider><ReportsPanel initialTab="espionage"/></LanguageProvider></MemoryRouter>);
    const nav=await screen.findByRole("navigation",{name:pages});
    expect(nav.closest(".combat-inbox-scroll")).toBeNull();
    const headings=()=>screen.getAllByRole("heading",{level:3}).map(node=>node.textContent);
    expect(headings()).toHaveLength(5);
    expect(headings()[0]).toContain("Scout fixture 7");
    expect(within(nav).getByRole("button",{name:previous}).disabled).toBe(true);
    fireEvent.click(within(nav).getByRole("button",{name:next}));
    expect(headings()).toHaveLength(2);
    expect(headings()[0]).toContain("Scout fixture 2");
    expect(within(nav).getByRole("button",{name:next}).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button",{name:economy}));
    const amount=(5000).toLocaleString(language==="bg"?"bg-BG":"en-US");
    const card=screen.getByText(language==="bg"?amount+" желязо":amount+" iron").closest("article");
    expect(card.querySelector("p").textContent).toBe((language==="bg"?
      "Вашите работници се завърнаха във вашата база и донесоха ":"Your workers returned to your base and brought ")+amount+(language==="bg"?" желязо.":" iron."));
    expect(card.querySelector("img")).toBeTruthy();
    expect(card.querySelector("time").textContent).toBe("1970-01-01 00:00:00 UTC");
    expect(card.textContent).not.toMatch(/#42|Mech Walker|cargo_full/);
    expect(within(card).getByRole("link",{name:"12:34"}).getAttribute("href")).toBe("#/map?reportX=12&reportY=34");
    expect(screen.queryByRole("navigation",{name:pages})).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:/Espionage|Шпионажи/}));
    expect(headings()).toHaveLength(5);
    expect(screen.getByRole("button",{name:"1"}).getAttribute("aria-current")).toBe("page");
    expect(global.fetch.mock.calls[0][0]).toMatch(/\?history=1$/);
  }finally{
    global.fetch=fetchBefore;
  }
});

test("Command Ship inbox, formation and shared view show recorded damage without PvP placeholders",async()=>{
  localStorage.setItem("colonize-mars-language","en");
  const original=global.fetch;
  const at=Date.UTC(2026,11,7,2,46,43);
  const formation=[{unit:"Explorer Trooper",count:83,row:1,column:2}];
  const units={"Explorer Trooper":83};
  const target={x:47,y:45};
  const battle={kind:"mothership",at,units,formation,attacker:{name:"MazeRunner"},defender:{coordinates:{x:50,y:50}},
    shipCoordinates:target,result:{damage:7049069,xpEarned:7049}};
  global.fetch=jest.fn(async url=>({ok:true,json:async()=>url.includes("/reports/shared/")?{battle}:{
    mothershipEvent:{coordinates:target},
    mothershipReports:[{id:83,attacker_name:"MazeRunner",resolved_at:at,damage:7049069,xp:7049,target:{x:50,y:50},army:units,formation}],
  }}));
  const verify=async()=>{
    expect(await screen.findByText(/Shield damage · 7,049,069/)).toBeTruthy();
    expect(screen.getByText("7,049 XP")).toBeTruthy();
    expect(screen.getByText("2026-12-07 02:46:43 UTC")).toBeTruthy();
    expect(screen.getByRole("link",{name:"47:45"}).getAttribute("href")).toBe("#/map?reportX=47&reportY=45&reportShip=1");
    const tile=screen.getByRole("listitem",{name:"Explorer Trooper · Initial 83 · Losses —"});
    expect(tile.querySelector("img").getAttribute("src")).toMatch(/explorer-trooper/);
    expect(tile.textContent).toBe("83—");
    expect(screen.queryByText(/Outcome unavailable|Defense Grid|Loot|Desertion|Protocol effects|Round replay/)).toBeNull();
  };
  try{
    const {unmount}=render(<MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}><LanguageProvider><ReportsPanel/></LanguageProvider></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button",{name:"Command ship"}));
    await verify();
    fireEvent.click(screen.getByText("Full report · Formation"));
    const grid=screen.getByLabelText("Formation").querySelector(".campaign-formation-grid");
    expect(grid.children).toHaveLength(32);
    const cell=grid.children[27];
    expect(cell.querySelector(".report-troop-art img").getAttribute("src")).toMatch(/explorer-trooper/);
    expect(cell.querySelector(".report-troop-tile").textContent).toBe("83—");
    unmount();
    const {container}=render(<LanguageProvider><SharedBattleReport api="" messageId={90}/></LanguageProvider>);
    const details=container.querySelector("details");
    details.open=true;
    fireEvent(details,new Event("toggle"));
    await verify();
  }finally{global.fetch=original;}
});
