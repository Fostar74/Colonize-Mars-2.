import React,{useEffect,useState} from "react";
import { LanguageProvider } from "./language";
import { HashRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import LoginRegister from "./pages/LoginRegister";
import PasswordReset from "./pages/PasswordReset";
import Game from "./pages/Game";
import Map from "./pages/Map"; // ✅ still capital filename
import HiddenFortress from "./pages/HiddenFortress";
import MusicPlayer from "./components/MusicPlayer";

function PlayerRoutes(){
  const [holiday,setHoliday]=useState(null);
  useEffect(()=>{
    const api=(process.env.REACT_APP_API_URL||(window.location.hostname==="localhost"?"http://localhost:3001":window.location.origin)).replace(/\/$/,"");
    const controller=new AbortController();
    let next;
    const update=async()=>{
      let delay=15000;
      try{
        const response=await fetch(api+"/holiday-status",{cache:"no-store",signal:controller.signal});
        if(response.ok){
          const state=await response.json();
          if(controller.signal.aborted)return;
          setHoliday(state);
          const boundary=state.closed?state.opensAt:state.upcoming?state.closesAt:null;
          if(boundary)delay=Math.max(100,Math.min(delay,boundary-state.serverTime));
          else if(state.closed===false&&state.upcoming===false)return;
        }
      }catch{}
      if(!controller.signal.aborted)next=window.setTimeout(update,delay);
    };
    update();
    return ()=>{controller.abort();window.clearTimeout(next);};
  },[]);

  return <Routes>
    <Route path="/" element={<LoginRegister holiday={holiday}/>}/>
    <Route path="/password-reset" element={holiday?.closed?<Navigate to="/" replace/>:<PasswordReset/>}/>
    <Route path="/game" element={holiday?.closed?<Navigate to="/" replace/>:<Game/>}/>
    <Route path="/hidden-fortress" element={holiday?.closed?<Navigate to="/" replace/>:<HiddenFortress/>}/>
    <Route path="/map" element={holiday?.closed?<Navigate to="/" replace/>:<Map/>}/>
  </Routes>;
}

function App() {
  return (
    <LanguageProvider>
    <Router>
      <MusicPlayer />
      <PlayerRoutes />
    </Router>
    </LanguageProvider>
  );
}

export default App;
