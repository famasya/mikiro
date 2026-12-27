import { useEffect, useState } from "react";
import type { HomeSummary } from "../edge/home";
import { api } from "./online";

export function useHomeSummary(ready: boolean, anonymous: boolean) {
  const [summary, setSummary] = useState<HomeSummary>();
  useEffect(() => {
    setSummary(undefined);
    if (!ready) return;
    let disposed = false,
      pending = false;
    async function refresh() {
      if (disposed || pending || document.visibilityState !== "visible") return;
      pending = true;
      try {
        const { home } = await api("home");
        if (!disposed) setSummary(home);
      } catch {
        // Keep the last successful snapshot while reconnecting.
      } finally {
        pending = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [ready, anonymous]);
  return summary;
}

function Bar({ value, max }: { value: number; max: number }) {
  return (
    <div
      className="mk-home-progress-bar"
      role="progressbar"
      aria-valuenow={Math.min(value, max)}
      aria-valuemin={0}
      aria-valuemax={max}
    >
      <span style={{ width: Math.min(100, (value / max) * 100) + "%" }} />
    </div>
  );
}

export function PlayerProgress({
  name,
  summary,
  anonymous,
  login,
}: {
  name: string;
  summary?: HomeSummary;
  anonymous: boolean;
  login: () => void;
}) {
  const p = summary?.progress;
  return (
    <section className="mk-dashboard-card">
      <div className="mk-dashboard-heading">
        <img src="/art/trophy.png" alt="" />
        <div>
          <h2>Halo, {anonymous ? "Tamu" : name}!</h2>
          <small>Penjelajah trivia</small>
        </div>
        {p && <span className="mk-level">Lv. {p.level}</span>}
      </div>
      {anonymous ? (
        <>
          <p>Masuk untuk menyimpan progres dan menyelesaikan misi.</p>
          <button className="mk-btn-soft" onClick={login}>
            Masuk / Daftar
          </button>
        </>
      ) : p ? (
        <>
          <div className="mk-xp">
            <span>Menuju level {p.level + 1}</span>
            <span>{p.xp % 1000} / 1.000 XP</span>
          </div>
          <Bar value={p.xp % 1000} max={1000} />
          <div className="mk-home-stats">
            <div>
              <b>{p.wins}</b>
              <small>Menang</small>
            </div>
            <div>
              <b>{p.winRate}%</b>
              <small>Win rate</small>
            </div>
            <div>
              <b>🔥 {p.streak}</b>
              <small>Hari streak</small>
            </div>
          </div>
        </>
      ) : (
        <p role="status">Memuat progres pemain…</p>
      )}
    </section>
  );
}

export function DailyMissions({
  summary,
  anonymous,
  login,
}: {
  summary?: HomeSummary;
  anonymous: boolean;
  login: () => void;
}) {
  const m = summary?.progress?.missions;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const minutes = Math.max(
    0,
    Math.ceil(((summary?.resetAt ?? now) - now) / 60000),
  );
  const quests = [
    {
      icon: "🏆",
      title: "Menangkan 3 duel",
      value: m?.wins ?? 0,
      max: 3,
      unit: "kemenangan",
      xp: 50,
    },
    {
      icon: "🎯",
      title: "Jawab 10 soal benar",
      value: m?.correct ?? 0,
      max: 10,
      unit: "soal",
      xp: 30,
    },
    {
      icon: "✓",
      title: "Kuis harian",
      value: Number(m?.daily ?? false),
      max: 1,
      unit: "kuis",
      xp: 25,
    },
  ];
  return (
    <section className="mk-dashboard-card">
      <div className="mk-dashboard-heading">
        <img src="/art/lightning.png" alt="" />
        <h2>Misi harian</h2>
        {summary && (
          <small className="mk-reset">
            ⏱ {Math.floor(minutes / 60)}j {minutes % 60}m lagi
          </small>
        )}
      </div>
      {anonymous ? (
        <p>
          Masuk untuk mulai mengumpulkan XP.{" "}
          <button className="mk-btn-soft" onClick={login}>
            Mulai misi
          </button>
        </p>
      ) : !m ? (
        <p role="status">Memuat misi…</p>
      ) : (
        quests.map((q) => (
          <div className="mk-quest" key={q.title}>
            <span className="mk-quest-icon">{q.icon}</span>
            <div className="mk-quest-content">
              <h3>{q.title}</h3>
              <small>
                {q.value >= q.max
                  ? "Selesai!"
                  : Math.min(q.value, q.max) + " dari " + q.max + " " + q.unit}
              </small>
              <Bar value={q.value} max={q.max} />
            </div>
            <span
              className={"mk-reward" + (q.value >= q.max ? " is-complete" : "")}
            >
              +{q.xp} XP {q.value >= q.max ? "✓" : ""}
            </span>
          </div>
        ))
      )}
    </section>
  );
}

export function PopularCategories({ summary }: { summary?: HomeSummary }) {
  const categories = summary?.categories ?? [];
  if (!categories.length) return null;
  return (
    <section className="mk-dashboard-card">
      <div className="mk-dashboard-heading">
        <h2>Kategori populer</h2>
      </div>
      <div className="mk-popular-categories">
        {categories.map((c) => (
          <span key={c.category + c.icon}>
            <img src={"/art/" + (c.icon || "light_bulb") + ".png"} alt="" />
            {c.category}
          </span>
        ))}
      </div>
    </section>
  );
}
