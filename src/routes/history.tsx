import { api, type HistoryRow } from "../online";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft } from "lucide-react";

export const Route = createFileRoute("/history")({ component: HistoryPage });

const MODES: Record<string, string> = {
  practice: "Latihan",
  fallback: "Duel bot",
  daily: "Kuis harian",
  public: "Duel",
  private: "Duel privat",
};
const ICONS: Record<string, string> = {
  practice: "rocket",
  fallback: "rocket",
  daily: "lightning",
  public: "trophy",
  private: "phone",
};
const COMPUTER = ["practice", "fallback", "daily"];

const ZERO = { win: 0, draw: 0, loss: 0 };
type Page = {
  rows: HistoryRow[];
  more: boolean;
  anonymous: boolean;
  totals: typeof ZERO;
};

function HistoryPage() {
  const [data, setData] = useState<Page | null>(null);
  const busy = useRef(false);
  const sentinel = useRef<HTMLParagraphElement>(null);
  const load = useCallback((before?: HistoryRow) => {
    if (busy.current) return;
    busy.current = true;
    api("history", before && { before: { ended: before.ended, id: before.id } })
      .then((r) =>
        setData((prev) => ({
          rows: [...(before ? (prev?.rows ?? []) : []), ...(r.rows ?? [])],
          more: !!r.more,
          anonymous: r.anonymous,
          totals: r.totals ?? ZERO,
        })),
      )
      .catch(() =>
        setData(
          (prev) =>
            prev ?? { rows: [], more: false, anonymous: true, totals: ZERO },
        ),
      )
      .finally(() => {
        busy.current = false;
      });
  }, []);
  useEffect(() => load(), [load]);
  const last = data?.rows.at(-1);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !data?.more || !last) return;
    const io = new IntersectionObserver(
      ([e]) => e.isIntersecting && load(last),
      {
        rootMargin: "200px",
      },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [data?.more, last, load]);
  const rows = data?.rows ?? [];
  const { win: w, draw: d, loss: l } = data?.totals ?? ZERO;
  const days = new Map<string, HistoryRow[]>();
  for (const r of rows) {
    const key = new Date(r.ended).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    days.set(key, [...(days.get(key) ?? []), r]);
  }
  return (
    <div className="mk-shell mk-home-shell">
      <header className="mk-header">
        <nav className="mk-nav">
          <Link to="/" className="mk-icon-pill" aria-label="Kembali ke beranda">
            <ChevronLeft size={18} />
          </Link>
          <img src="/mikiro-wordmark.webp" alt="mikiro" className="mk-brand" />
          <div className="mk-nav-right" />
        </nav>
      </header>
      <main className="mk-main mk-hist-main">
        <section className="mk-history-card">
          <h1>Riwayat pertandingan</h1>
          {!!rows.length && (
            <div className="mk-hist-stats">
              <div className="mk-hist-stat is-win">
                <b>{w}</b>
                <span>Menang</span>
              </div>
              <div className="mk-hist-stat is-draw">
                <b>{d}</b>
                <span>Seri</span>
              </div>
              <div className="mk-hist-stat is-loss">
                <b>{l}</b>
                <span>Kalah</span>
              </div>
            </div>
          )}
          {!data ? (
            <p className="mk-board-note">Memuat…</p>
          ) : !rows.length ? (
            <div className="mk-board-empty">
              <img src="/art/game_die.png" alt="" />
              <p>
                {data.anonymous
                  ? "Riwayat hanya tersimpan kalau kamu masuk atau daftar."
                  : "Belum ada pertandingan. Yuk main duel pertamamu."}
              </p>
              <Link to="/" className="mk-cta-orange is-compact">
                {data.anonymous ? "Ke beranda" : "Main sekarang"}
              </Link>
            </div>
          ) : (
            [...days].map(([day, list]) => (
              <section key={day} className="mk-hist-group">
                <h2 className="mk-hist-day">{day}</h2>
                <ol className="mk-hist-list">
                  {list.map((r) => {
                    const finished = r.phase === "completed",
                      result = !finished
                        ? "Batal"
                        : r.score > r.opponent
                          ? "Menang"
                          : r.score === r.opponent
                            ? "Seri"
                            : "Kalah",
                      cls = !finished
                        ? "is-void"
                        : r.score > r.opponent
                          ? "is-win"
                          : r.score === r.opponent
                            ? "is-draw"
                            : "is-loss";
                    return (
                      <li key={r.id} className={cls}>
                        <img
                          className="mk-hist-icon"
                          src={`/art/${ICONS[r.mode] ?? "trophy"}.png`}
                          alt=""
                        />
                        <span className="mk-hist-meta">
                          <b>{MODES[r.mode] ?? r.mode}</b>
                          <span className="mk-hist-sub">
                            <small>
                              vs{" "}
                              {COMPUTER.includes(r.mode)
                                ? "Komputer"
                                : "Pemain"}
                            </small>
                            <small>
                              {new Date(r.ended).toLocaleTimeString("id-ID", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </small>
                          </span>
                        </span>
                        <span className="mk-hist-end">
                          <span className="mk-hist-chip">{result}</span>
                          <b className="mk-hist-score">
                            {finished ? `${r.score} – ${r.opponent}` : "—"}
                          </b>
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))
          )}
          {data?.more && (
            <p ref={sentinel} className="mk-board-note">
              Memuat…
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
