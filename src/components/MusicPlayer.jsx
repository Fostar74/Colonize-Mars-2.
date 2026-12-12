import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useLanguage } from "../language";

const TRACKS = [
  { label: "Leaving Earth", src: "/music/leaving-earth.mp3" },
  { label: "The Legend of Cyber Knight", src: "/music/rise-of-cyber-knight.mp3" },
  { label: "Orange Shadow", src: "/music/orange-shadow.mp3" }
];

const ALBUMS = [
  { label: "The Legend of Cyber Knight", url: "https://www.youtube.com/playlist?list=OLAK5uy_leWTj9gVAEi4l3VWdoma1gvuqNrikvMg8" },
  { label: "The Legend of Cyber Knight 2", url: "https://www.youtube.com/playlist?list=OLAK5uy_mySrUtbquz5ngyrLfxVfyvAprcqX9uVAI" }
];

export default function MusicPlayer() {
  const { t,label } = useLanguage();
  const { pathname } = useLocation();
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const [trackIndex, setTrackIndex] = useState(2);
  const [openAlbums, setOpenAlbums] = useState([false, false]);
  const [openTracks, setOpenTracks] = useState([false, false, false]);
  const playRequestRef = useRef(0);
  const inGame = pathname === "/game" || pathname === "/map";

  useEffect(() => {
    if (inGame) return;
    audioRef.current?.pause();
    setPlaying(false);
  }, [inGame]);

  const playTrack = async (index) => {
    const audio = audioRef.current;
    if (!audio) return;
    setError("");
    const requestId = ++playRequestRef.current;
    const selected = TRACKS[index];
    const currentSource = audio.getAttribute("src");
    if (currentSource === selected.src && !audio.paused) {
      audio.pause();
      setPlaying(false);
      return;
    }
    // Keep the audio source under DOM control. React must not reset src
    // during a pending play() promise when the selected track changes.
    if (currentSource !== selected.src) {
      audio.pause();
      audio.setAttribute("src", selected.src);
      // play() starts loading automatically; an explicit load() can abort playback.
    }
    setTrackIndex(index);
    try {
      await audio.play();
      if (requestId === playRequestRef.current) setPlaying(true);
    } catch (reason) {
      if (requestId !== playRequestRef.current || reason?.name === "AbortError") return;
      setPlaying(false);
      const code = audio.error?.code;
      const message = reason?.name === "NotAllowedError"
        ? t("Tap the song again to allow playback.","Натисни песента отново, за да разрешиш възпроизвеждането.")
        : code === 4
          ? t("Audio format or file is unavailable.","Аудиофайлът липсва или форматът не се поддържа.")
          : t("The song could not be loaded. Please try again.","Песента не можа да се зареди. Опитай отново.");
      setError(message);
    }
  };

  if (!inGame) return null;

  const buttonStyle = (selected) => ({
    minHeight: 40, padding: "8px 13px", border: "1px solid #93d8ff",
    borderRadius: 22, background: selected ? "#174f64" : "rgba(12,24,34,.94)",
    color: "#fff", fontWeight: 700, boxShadow: "0 2px 12px rgba(0,0,0,.55)",
    cursor: "pointer", maxWidth: "min(280px,85vw)", textAlign: "center"
  });

  return <>
    <audio ref={audioRef} preload="none" loop
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onError={() => { if (audioRef.current?.networkState === 3) { setPlaying(false); setError(t("Audio file could not be loaded.","Аудиофайлът не може да се зареди.")); } }} />
    <div className="game-music-dock" style={{ position:"fixed", right:0, bottom:"calc(150px + env(safe-area-inset-bottom))", zIndex:12000, display:"flex", flexDirection:"column", alignItems:"flex-end", gap:6, maxWidth:"90vw" }}>
      {ALBUMS.map((album,index) => <div key={album.label} style={{display:"flex",alignItems:"center",justifyContent:"flex-end",maxWidth:"90vw"}}>
        {openAlbums[index] && <a href={album.url} target="_blank" rel="noopener noreferrer"
          style={{...buttonStyle(false),minHeight:36,textDecoration:"none",display:"flex",alignItems:"center",marginRight:3}}>
          {album.label} ↗
        </a>}
        <button type="button" onClick={() => setOpenAlbums(current => current.map((opened,i) => i===index ? !opened : opened))}
          aria-expanded={openAlbums[index]}
          aria-label={t("Toggle album link: ","Покажи или скрий албума: ")+album.label}
          title={album.label}
          style={{...buttonStyle(false),minWidth:30,width:30,minHeight:36,padding:"4px 5px",borderRadius:"9px 0 0 9px",marginRight:0}}>
          {openAlbums[index]?"›":"‹"}
        </button>
      </div>)}
      {error && <span role="status" style={{maxWidth:240,marginRight:12,padding:"6px 9px",borderRadius:7,background:"#281414",color:"#fff",fontSize:12}}>{label(error)}</span>}
      {TRACKS.map((track,index) => <div key={track.src}
        style={{display:"flex",alignItems:"center",justifyContent:"flex-end",maxWidth:"90vw"}}>
        {openTracks[index] && <button type="button" onClick={() => playTrack(index)}
          aria-pressed={playing && trackIndex===index}
          style={{...buttonStyle(playing && trackIndex===index),marginRight:3}}>
          {playing && trackIndex===index ? "⏸ " : "▶ "}{track.label}
        </button>}
        <button type="button"
          onClick={() => setOpenTracks(current => current.map((opened,i) => i===index ? !opened : opened))}
          aria-expanded={openTracks[index]}
          aria-label={t("Show or hide song: ","Покажи или скрий песента: ")+track.label}
          title={track.label}
          style={{...buttonStyle(playing && trackIndex===index),minWidth:30,width:30,minHeight:36,padding:"4px 5px",borderRadius:"9px 0 0 9px",marginRight:0}}>
          {openTracks[index]?"›":"‹"}
        </button>
      </div>)}
    </div>
  </>;
}
