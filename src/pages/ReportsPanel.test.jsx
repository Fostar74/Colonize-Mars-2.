import React from "react";
import {fireEvent,render,screen,within} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {LanguageProvider} from "../language";
import ReportsPanel from "./ReportsPanel";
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
    gatheringReports:[{id:1,mineId:42,returnedAt:10,resource:"gold",amount:1}],
  })}));
  try{
    render(<MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}><LanguageProvider><ReportsPanel initialTab="espionage"/></LanguageProvider></MemoryRouter>);
    const nav=await screen.findByRole("navigation",{name:pages});
    const headings=()=>screen.getAllByRole("heading",{level:3}).map(node=>node.textContent);
    expect(headings()).toHaveLength(5);
    expect(headings()[0]).toContain("Scout fixture 7");
    expect(within(nav).getByRole("button",{name:previous}).disabled).toBe(true);
    fireEvent.click(within(nav).getByRole("button",{name:next}));
    expect(headings()).toHaveLength(2);
    expect(headings()[0]).toContain("Scout fixture 2");
    expect(within(nav).getByRole("button",{name:next}).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button",{name:economy}));
    expect(headings()).toHaveLength(1);
    expect(headings()[0]).toContain("#42");
    expect(screen.queryByRole("navigation",{name:pages})).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:/Espionage|Шпионажи/}));
    expect(headings()).toHaveLength(5);
    expect(screen.getByText("1 / 2")).toBeTruthy();
    expect(global.fetch.mock.calls[0][0]).toMatch(/\?history=1$/);
  }finally{
    global.fetch=fetchBefore;
  }
});
