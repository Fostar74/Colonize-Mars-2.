import {gamingUsername,usernameMessage} from "../shared/playerUsername";
import { LanguageOptions, useLanguage } from "../language";
import React, { useEffect, useState } from "react";
import {useLocation, useNavigate} from "react-router-dom";
import "./LoginRegister.css";
import riseImage from "../images/cyber-knight-rise.jpg";
import continuesImage from "../images/cyber-knight-continues.jpg";
import leavingEarthImage from "../images/cyber-knight-leaving-earth.jpg";

const API_BASE = (process.env.REACT_APP_API_URL || (window.location.hostname === "localhost" ? "http://localhost:3001" : window.location.origin)).replace(/\/$/, "");

const currentUtcTime = () => new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC";

const dailyResetCountdown = () => {
  const now = new Date();
  const nextReset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  const totalSeconds = Math.max(0, Math.floor((nextReset.getTime() - now.getTime()) / 1000));
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return hours + ":" + minutes + ":" + seconds;
};

function LoginRegister({holiday}) {
  const { t, label: localLabel, language, choose, applyPlayerLanguage } = useLanguage();
  const navigate = useNavigate();
  const {state} = useLocation();
  const [recoveryAvailable, setRecoveryAvailable] = useState(false);
  const [requestingReset, setRequestingReset] = useState(false);
  const [recoveryStatus, setRecoveryStatus] = useState(null);
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState(state?.sessionExpired ? "Session expired. Please log in again." : "");
  const [submitting, setSubmitting] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [utcNow, setUtcNow] = useState(currentUtcTime);
  const [resetCountdown, setResetCountdown] = useState(dailyResetCountdown);

  const slides = [
    { image: riseImage, title: t("Rise of Cyber Knight", "Възходът на Cyber Knight"), subtitle: t("The legend begins", "Легендата започва") },
    { image: continuesImage, title: t("Leaving Earth", "Напускане на Земята"), subtitle: t("The legend continues", "Легендата продължава") },
    { image: leavingEarthImage, title: t("Leaving Earth", "Напускане на Земята"), subtitle: t("The legend of Cyber Knight · Part II", "Легендата за Cyber Knight · Част II") },
  ];

  useEffect(() => {
    const slideTimer = window.setInterval(() => setActiveSlide(current => (current + 1) % 3), 7000);
    const clockTimer = window.setInterval(() => {
      setUtcNow(currentUtcTime());
      setResetCountdown(dailyResetCountdown());
    }, 1000);
    return () => {
      window.clearInterval(slideTimer);
      window.clearInterval(clockTimer);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/password-reset/request", {signal: controller.signal})
      .then(response => response.ok ? response.json() : null)
      .then(result => setRecoveryAvailable(result?.enabled === true))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  async function requestPasswordReset(event) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setRecoveryStatus(null);
    try {
      const response = await fetch("/password-reset/request", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({email}),
      });
      setRecoveryStatus(response.status === 202 ? "received" : "unavailable");
    } catch {
      setRecoveryStatus("unavailable");
    } finally {
      setSubmitting(false);
    }
  }

  const handleSubmit = async e => {
    e.preventDefault();
    if (submitting) return;
    const cleanUsername = username.trim();
    const cleanEmail = email.trim().toLowerCase();
    if(isRegister&&!gamingUsername(cleanUsername)){
      setMessage(usernameMessage);
      return;
    }
    if (isRegister && (!cleanEmail || password.length < 8)) {
      setMessage("Enter a valid email and username, and use a password of at least 8 characters.");
      return;
    }
    setSubmitting(true);
    setMessage("");
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(API_BASE + (isRegister ? "/register" : "/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isRegister ? {email:cleanEmail,username:cleanUsername,password} : {username:cleanUsername,password}),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) {
        setMessage(data?.message || "The game server is temporarily unavailable. Please try again.");
      } else if (isRegister) {
        setMessage("Account created. Enter your password to log in.");
        setIsRegister(false);
        setPassword("");
      } else if (data.token && data.userId && data.gameProgress?.castle) {
        const {gameProgress,gameStats} = data;
        sessionStorage.setItem("username", data.username);
        sessionStorage.setItem("userId", data.userId);
        sessionStorage.setItem("castle", JSON.stringify(gameProgress.castle));
        sessionStorage.setItem("resources", JSON.stringify(gameProgress.resources));
        sessionStorage.setItem("structures", JSON.stringify(gameProgress.structures));
        if (gameStats) sessionStorage.setItem("gameStats", JSON.stringify(gameStats));
        sessionStorage.setItem("authToken", data.token);
        applyPlayerLanguage(data.userId);
        navigate("/game", {replace:true});
      } else {
        setMessage("Your base could not be loaded. Please try logging in again.");
      }
    } catch {
      setMessage("Could not connect to the game server. Check your connection and try again.");
    } finally {
      window.clearTimeout(timeout);
      setSubmitting(false);
    }
  };

  return (
    <main className="login-page" style={{ backgroundImage: "linear-gradient(120deg, rgba(3, 8, 17, .96), rgba(5, 15, 29, .9))" }}>
      <label>{t("Language","Език")}{" "}
        <select value={language} onChange={event=>choose(event.target.value)}><LanguageOptions /></select>
      </label>
      <div className="landing-layout">
        <section className="landing-story" aria-label={t("Game introduction", "Представяне на играта")}>
          <div className="landing-brand">
            <span className="brand-orbit" aria-hidden="true">✦</span>
            <span>COLONIZE <b>MARS</b></span>
            <span className="brand-caption">{t("A strategy game", "Стратегическа игра")}</span>
          </div>
          <p className="landing-kicker">{t("THE FUTURE IS YOURS TO BUILD", "БЪДЕЩЕТО Е В ТВОИТЕ РЪЦЕ")}</p>
          <h1>{t("A new world awaits.", "Нов свят те очаква.")}</h1>
          <p className="landing-description">{t("Build your base. Gather resources across Mars. Stand with your alliance against the invasion.", "Изгради базата си. Добивай ресурси на Марс. Заедно с алианса защити колонията от нашествието.")}</p>

          <div className="poster-carousel" aria-live="polite">
            <img className="poster-image" key={activeSlide} src={slides[activeSlide].image} alt={slides[activeSlide].title} />
            <div className="poster-caption">
              <span>{slides[activeSlide].subtitle}</span>
              <strong>{slides[activeSlide].title}</strong>
            </div>
          </div>
          <div className="carousel-dots" aria-label={t("Choose artwork", "Избери изображение")}>
            {slides.map((slide, index) => (
              <button key={slide.image} type="button" aria-label={slide.title} aria-pressed={activeSlide === index} className={activeSlide === index ? "active" : ""} onClick={() => setActiveSlide(index)} />
            ))}
          </div>
        </section>

        <section className="login-panel" aria-label={t("Account access", "Достъп до акаунта")}>
          <div className="login-panel-heading">
            <span className="login-panel-kicker">{t("COMMANDER ACCESS", "ДОСТЪП НА КОМАНДИРА")}</span>
            <h2>{requestingReset ? t("Recover your account", "Възстанови достъпа си") : isRegister ? t("Join the colony", "Присъедини се към колонията") : t("Welcome back", "Добре дошъл отново")}</h2>
            <p>{requestingReset ? t("Enter the email you registered with.", "Въведи имейла, с който се регистрира.") : isRegister ? t("Create your account and take your place on Mars.", "Създай акаунт и заеми мястото си на Марс.") : t("Your colony is waiting for you.", "Колонията те очаква.")}</p>
          </div>

          {holiday?.closed&&<p role="status" className="login-message">{t(
            "HOLIDAY VACATION. Gameplay reopens January 2, 2027 at 00:00 UTC. All your progress is saved. Happy holidays, commanders!",
            "ПРАЗНИЧНА ВАКАНЦИЯ. Играта ще отвори отново на 2 януари 2027 г. в 00:00 UTC. Целият ви прогрес е запазен. Весели празници, командири!",
            "ПРАЗДНИЧНЫЕ КАНИКУЛЫ. Игра снова откроется 2 января 2027 года в 00:00 UTC. Весь ваш прогресс сохранён. С праздниками, командиры!")}</p>}
          {holiday?.upcoming&&<p role="status" className="login-message">{t(
            "Holiday schedule: closes December 25, 2026 at 00:00 UTC and reopens January 2, 2027 at 00:00 UTC.",
            "Празнична ваканция: затваряме на 25 декември 2026 г. в 00:00 UTC и отваряме на 2 януари 2027 г. в 00:00 UTC.",
            "Праздничные каникулы: закрытие 25 декабря 2026 года в 00:00 UTC, открытие 2 января 2027 года в 00:00 UTC.")}</p>}
          {!holiday?.closed&&(requestingReset ? <form onSubmit={requestPasswordReset} className="login-form">
            <label htmlFor="recovery-email">{t("Registered email", "Имейл за регистрация")}</label>
            <input id="recovery-email" type="email" autoComplete="email" required maxLength={254}
              value={email} onChange={event => setEmail(event.target.value)} />
            <button type="submit" className="primary-button" disabled={submitting}>{t("Send reset link", "Изпрати връзка за смяна")}</button>
            <button type="button" className="secondary-button" disabled={submitting} onClick={() => {
              setRequestingReset(false);
              setRecoveryStatus(null);
            }}>{t("Back to login", "Обратно към входа")}</button>
            {recoveryStatus && <p role="status">{recoveryStatus === "received"
              ? t("If an account matches, you’ll receive a reset link. Check your inbox and spam folder.", "Ако има акаунт с този имейл, ще получиш връзка за смяна на паролата. Провери входящата поща и папката за спам.")
              : t("Password recovery is temporarily unavailable.", "Възстановяването на паролата временно не е достъпно.")}</p>}
          </form> : <form onSubmit={handleSubmit} className="login-form">
            {isRegister && (
              <input type="email" placeholder={t("Email", "Имейл")} value={email} required autoComplete="email" onChange={e => setEmail(e.target.value)} />
            )}
            {isRegister&&<p id="registration-privacy">{t("Your gaming username is public. Your email address is private and is used for login and password recovery.","Вашето игрово име е публично. Имейл адресът ви е личен и се използва за вход и възстановяване на паролата.")}</p>}
            <input type="text" placeholder={isRegister ? t("Username", "Потребителско име") : t("Username or email", "Потребителско име или имейл")} value={username} required aria-describedby={isRegister?"registration-privacy":undefined} autoComplete="username" autoCapitalize="none" spellCheck={false} onChange={e => setUsername(e.target.value)} />
            <input
              type="password"
              minLength={isRegister ? 8 : undefined}
              autoComplete={isRegister ? "new-password" : "current-password"}
              placeholder={isRegister ? t("Password (at least 8 characters)", "Парола (поне 8 знака)") : t("Password", "Парола")}
              value={password}
              required
              onChange={e => setPassword(e.target.value)}
            />
            <button type="submit" className="primary-button" disabled={submitting}>{submitting ? t("Please wait…", "Моля, изчакай…") : isRegister ? t("Create account", "Създай акаунт") : t("Log in", "Вход")}</button>
            <button type="button" className="secondary-button" disabled={submitting} onClick={() => { setIsRegister(!isRegister); setPassword(""); setMessage(""); }}>
              {isRegister ? t("Already have an account? Log in", "Вече имаш акаунт? Вход") : t("New to Mars? Create an account", "Нов си на Марс? Създай акаунт")}
            </button>
            {!isRegister && recoveryAvailable && <button type="button" className="secondary-button" disabled={submitting} onClick={() => {
              setRequestingReset(true);
              setPassword("");
              setMessage("");
            }}>{t("Forgot password?", "Забравена парола?")}</button>}
          </form>)}
          {!requestingReset && message && <p role="status" className="login-message">{localLabel(message)}</p>}
        </section>
      </div>

      <footer className="reset-footer">
        <span className="reset-dot" aria-hidden="true" />
        <span>{t("Current UTC", "Текущо UTC")}: <strong className="utc-clock">{utcNow}</strong></span>
        <span className="reset-separator">·</span>
        <span>{t("Daily reset", "Смяна на деня")}: <strong>00:00 UTC</strong></span>
        <span className="reset-separator">·</span>
        <span>{t("Next reset in", "До смяната")} <strong className="countdown">{resetCountdown}</strong></span>
      </footer>
    </main>
  );
}

export default LoginRegister;
