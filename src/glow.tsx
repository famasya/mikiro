import { Flame, LockKeyhole, Play } from "lucide-react";
import { useHydrated } from "./utils";
import "./glow.css";

export function Glow({
  duels,
  play,
  duel,
  daily,
  dailyActivity,
  anonymous,
  bot,
  invite,
  login,
}: {
  duels?: number;
  daily: () => void;
  dailyActivity?: { streak: number; playedToday: boolean };
  anonymous: boolean;
  bot: () => void;
  play: () => void;
  duel: () => void;
  invite: () => void;
  login: () => void;
}) {
  const hydrated = useHydrated();
  return (
    <div className="mk-home">
      {/* Main Duel 1v1 Hero Card */}
      <section className="mk-hero-card">
        <div className="mk-hero-art">
          <img
            src="/art/fox_trophy.png"
            alt="Maskot Mikiro memegang trofi"
            className="mk-hero-mascot"
          />
        </div>

        <div className="mk-hero-copy">
          {duels !== undefined && (
            <span className="mk-duel-count">⚡ {duels} duel berlangsung</span>
          )}
          <h1>Siap Adu Otak?</h1>
          <p className="mk-hero-sub">
            <span>
              Tantang pemain lain dan buktikan siapa yang paling jago!
            </span>
          </p>

          <button
            className="mk-cta-orange"
            disabled={!hydrated}
            onClick={anonymous ? login : duel}
          >
            {anonymous ? (
              <LockKeyhole size={18} />
            ) : (
              <Play size={18} fill="currentColor" />
            )}
            {anonymous ? "Masuk untuk cari lawan" : "Cari lawan sekarang"}
          </button>
        </div>
      </section>

      {/* Secondary Game Modes */}
      <h2 className="mk-home-label">Mau main apa?</h2>
      <div className="mk-mode-grid">
        <button className="mk-mode-card" disabled={!hydrated} onClick={play}>
          <span className="mk-mode-icon">
            <img src="/art/rocket.png" alt="" />
          </span>
          <b>Latihan</b>
          <small>Lawan komputer</small>
        </button>

        <button
          className={
            "mk-mode-card mk-mode-daily" + (anonymous ? " is-locked" : "")
          }
          disabled={!hydrated || (!anonymous && !!dailyActivity?.playedToday)}
          onClick={anonymous ? login : daily}
        >
          <span className="mk-mode-icon">
            <img src="/art/lightning.png" alt="" />
          </span>
          {anonymous && <LockKeyhole className="mk-mode-lock" size={15} />}
          <b>Kuis harian</b>
          <small>
            {anonymous
              ? "Masuk untuk bermain"
              : dailyActivity?.playedToday
                ? "Sudah dimainkan"
                : "Soal hari ini"}
          </small>
          {!anonymous && dailyActivity && (
            <span className="mk-streak-badge">
              <Flame size={13} fill="#ffb74b" color="#e77a22" />
              {dailyActivity.streak} hari streak
            </span>
          )}
        </button>

        <button
          className={"mk-mode-card" + (anonymous ? " is-locked" : "")}
          disabled={!hydrated}
          onClick={anonymous ? login : bot}
        >
          <span className="mk-mode-icon">
            <img src="/art/game_die.png" alt="" />
          </span>
          {anonymous && <LockKeyhole className="mk-mode-lock" size={15} />}
          <b>Duel bot</b>
          <small>{anonymous ? "Masuk untuk bermain" : "Peringkat bot"}</small>
        </button>

        <button
          className={"mk-mode-card" + (anonymous ? " is-locked" : "")}
          disabled={!hydrated}
          onClick={anonymous ? login : invite}
        >
          <span className="mk-mode-icon">
            <img src="/art/phone.png" alt="" />
          </span>
          {anonymous && <LockKeyhole className="mk-mode-lock" size={15} />}
          <b>Ajak teman</b>
          <small>{anonymous ? "Masuk untuk bermain" : "Ruang privat"}</small>
        </button>
      </div>
    </div>
  );
}
