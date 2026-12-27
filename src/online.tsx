import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Heart,
  RotateCcw,
  Send,
  Star,
  Target,
  X,
  XCircle,
} from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate, Navigate } from "@tanstack/react-router";
import type { HomeSummary } from "../edge/home";
import type { View } from "../packages/core";
import { uuidv7 } from "../packages/uuid";
import { Button as B } from "./components/ui/button";
import { Dialog } from "radix-ui";
type BoardRow = { name: string; wins: number; points: number; me?: boolean };
type BoardData = {
  rows: BoardRow[];
  rank: number;
  wins: number;
  points: number;
  streak: number;
  playedToday: boolean;
};
type Reply = {
  permit: string;
  anonymous: boolean;
  error?: string;
  correct: number;
  ticket: Ticket | null;
  name: string;
  displayName?: string;
  image?: string | null;
  message: string;
  rows: HistoryRow[];
  more?: boolean;
  totals?: { win: number; draw: number; loss: number } | null;
  board?: BoardData;
  home?: HomeSummary;
  frame?: Frame;
};
let guest: Promise<boolean> | null = null;
export function guestSession() {
  guest ??= fetch("/api/auth/sign-in/anonymous", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  })
    .then((r) => r.ok)
    .finally(() => {
      guest = null;
    });
  return guest;
}
async function request(cmd: string, body: object): Promise<Reply> {
  const r = await fetch("/api/" + cmd, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (r.status === 401 && !("retry" in body) && (await guestSession()))
    return request(cmd, { ...body, retry: true });
  const data = (await r.json().catch(() => ({}))) as Reply;
  if (!r.ok || data.error)
    throw Object.assign(
      new Error(data.error ?? "Gagal terhubung. Coba lagi."),
      { status: r.status },
    );
  return data;
}
let queue: Promise<unknown> = Promise.resolve();
export function api(cmd: string, body: object = {}): Promise<Reply> {
  const task = queue.then(() => request(cmd, body));
  queue = task.then(
    () => {},
    () => {},
  );
  return task;
}
type Ticket = {
  id: string;
  status: "waiting" | "host" | "offer" | "playing";
  until: number;
  joined: number;
  other?: string;
  ready?: boolean;
  rematch?: boolean;
  private?: boolean;
};
type Frame = View & { saved: boolean };
declare module "@tanstack/react-router" {
  interface HistoryState {
    dismissedMatch?: string;
  }
}
export function useOnline(
  rename: (n: string) => void,
  close: () => void,
  match: string | null = null,
) {
  const navigate = useNavigate();
  const dismissedMatch = useLocation({
    select: (location) => location.state.dismissedMatch,
  });
  const [anonymous, A] = useState(true),
    [image, setImage] = useState<string | null>(null),
    [ticket, set] = useState<Ticket | null>(null),
    [error, E] = useState(""),
    [ready, R] = useState(false);
  const ticketRef = useRef<Ticket | null>(null),
    alive = useRef(true);
  function openMatch(id: string) {
    if (id !== match)
      void navigate({ to: "/match/$id", params: { id }, replace: true });
  }
  function back() {
    void navigate({
      to: "/",
      replace: true,
      state: { dismissedMatch: match ?? undefined },
    });
  }
  async function act(cmd: string, id = ticketRef.current?.id) {
    try {
      const data = await api(cmd, { id });
      if (!alive.current) return;
      ticketRef.current = data.ticket;
      set(data.ticket);
      E("");
      if (data.ticket) {
        close();
        if (data.ticket.status === "playing") {
          if (cmd !== "status" || data.ticket.id !== dismissedMatch)
            openMatch(data.ticket.id);
        } else if (match) back();
      }
    } catch (e) {
      if (alive.current) E(String(e));
    }
  }
  useEffect(() => {
    alive.current = true;
    let disposed = false;
    const start = setTimeout(
      () =>
        api("session")
          .then((r) => {
            if (disposed) return;
            A(r.anonymous);
            rename(r.displayName ?? r.name);
            setImage(r.image ?? null);
            if (match) return;
            const invite = new URL(location.href).searchParams.get("invite");
            if (invite && r.anonymous) return;
            if (invite) {
              void navigate({ to: "/", replace: true });
              void act("invite", invite);
            } else void act("status");
          })
          .catch((e) => {
            if (!disposed) E(String(e));
          })
          .finally(() => {
            if (!disposed) R(true);
          }),
      0,
    );
    return () => {
      disposed = true;
      alive.current = false;
      clearTimeout(start);
    };
  }, [match]);
  useEffect(() => {
    if (!ticket || ticket.status === "playing" || match) return;
    const timer = setInterval(
      () => act("status"),
      ticket.status === "host" ? 1200 : 650,
    );
    return () => clearInterval(timer);
  }, [ticket, match]);
  return {
    anonymous,
    image,
    ready,
    ticket,
    match,
    act,
    error,
    E,
    resume: () => {
      if (ticketRef.current?.status === "playing")
        openMatch(ticketRef.current.id);
    },
    dismissMatch: back,
    back,
  };
}
export function Lobby({
  online,
  login,
}: {
  online: ReturnType<typeof useOnline>;
  login: () => void;
}) {
  const { ticket: t, act } = online,
    [note, F] = useState("");
  if (!t || t.status === "playing") return null;
  const link = location.origin + "/?invite=" + t.id;
  const wait = Math.ceil((t.joined + 8000 - Date.now()) / 1000);
  return (
    <Dialog.Root open>
      <Dialog.Portal>
        <Dialog.Overlay className="mk-overlay" />
        <Dialog.Content className="mk-dialog" aria-describedby={undefined}>
          <Dialog.Title className="mk-dialog-title">
            {t.rematch
              ? "Menunggu tanding ulang"
              : t.other
                ? "Lawan ditemukan"
                : t.private
                  ? "Ruang privat"
                  : "Mencari lawan…"}
          </Dialog.Title>
          {online.anonymous ? (
            <>
              Masuk untuk melanjutkan pertandingan ini.
              <B onClick={() => void act("cancel").then(login)}>
                Masuk / Daftar
              </B>
            </>
          ) : t.rematch ? (
            "Lawan juga harus menyetujui."
          ) : t.other ? (
            <>
              <span className="mk-dialog-meta">
                <b>{t.other}</b>
                <small>
                  {Math.max(0, Math.ceil((t.until - Date.now()) / 1000))} detik
                </small>
              </span>
              <B
                className="yellow"
                disabled={t.ready}
                onClick={() => act("ready")}
              >
                {t.ready ? "Menunggu lawan…" : "Siap"}
              </B>
            </>
          ) : t.private ? (
            <>
              Bagikan tautan ini. Ruang berlaku 10 menit.
              <input readOnly onFocus={(e) => e.target.select()} value={link} />
              <B
                onClick={() => {
                  void api("share", { id: t.id });
                  navigator.clipboard
                    .writeText(link)
                    .then(() => F("Disalin!"))
                    .catch(() => F("Salin tautan di atas"));
                }}
              >
                {note || "Salin tautan"}
              </B>
            </>
          ) : wait > 0 ? (
            "Pilihan komputer tersedia dalam " + wait + " detik."
          ) : (
            <>
              Masih mencari pemain. Mau langsung bermain?
              <B onClick={() => act("fallback")}>Duel bot</B>
              <small>Masuk peringkat bot</small>
            </>
          )}
          <B onClick={() => act("cancel")}>Batal</B>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function MatchScreen({
  online,
  result = false,
}: {
  online: ReturnType<typeof useOnline>;
  result?: boolean;
}) {
  const id = online.match!,
    onlineRef = useRef(online),
    initialResult = useRef(result).current;
  onlineRef.current = online;
  const [view, V] = useState<Frame>(),
    [note, F] = useState(""),
    [offline, O] = useState(true),
    [card, K] = useState(0),
    [time, T] = useState(0),
    [conflict, setConflict] = useState(false),
    [unavailable, setUnavailable] = useState(false),
    [connecting, setConnecting] = useState(false);
  const takeover = useRef<() => void>(() => {});
  const sock = useRef<WebSocket | null>(null);
  const offset = useRef(0);
  useEffect(() => {
    const connection = uuidv7();
    let lastSeen = 0,
      stop = false,
      retry: number,
      blocked = false,
      pending = false,
      failures = 0;
    function retryConnection() {
      const delay = Math.min(5000, 500 * 2 ** Math.min(failures++, 4));
      retry = window.setTimeout(connect, delay * (0.8 + Math.random() * 0.2));
    }
    function block() {
      blocked = true;
      pending = false;
      clearTimeout(retry);
      setConflict(true);
      setConnecting(false);
      O(true);
      V(undefined);
    }
    async function connect(take = false) {
      if (stop || pending || (blocked && !take)) return;
      pending = true;
      setConnecting(true);
      let permit;
      try {
        if (initialResult) {
          try {
            const frame = (await api("result", { id })).frame;
            if (frame) {
              blocked = frame.saved;
              pending = false;
              offset.current = frame.now - Date.now();
              T(frame.now);
              V(frame);
              O(false);
              setConflict(false);
              setConnecting(false);
              if (!frame.saved) retry = window.setTimeout(connect, 2000);
              return;
            }
          } catch (e) {
            const status = (e as { status?: number }).status;
            if (status === 404) {
              blocked = true;
              pending = false;
              setUnavailable(true);
              setConnecting(false);
              O(false);
              return;
            }
            if (status !== 409) throw e;
          }
        }
        permit = (await api("admit", { id, takeover: take, connection }))
          .permit;
        if (!permit) throw Object.assign(new Error(), { status: 403 });
      } catch (e) {
        if (!stop) {
          pending = false;
          setConnecting(false);
          const status = (e as { status?: number }).status;
          if (status === 409) return block();
          if (status === 403 || status === 404) {
            if (!initialResult) return onlineRef.current.back();
            blocked = true;
            setUnavailable(true);
            O(false);
            return;
          }
          O(true);
          if (!blocked) retryConnection();
        }
        return;
      }
      if (stop) return;
      const w = new WebSocket(
        location.origin.replace(/^http/, "ws") + "/api/ws/" + id,
        permit,
      );
      sock.current?.close();
      sock.current = w;
      lastSeen = performance.now();
      w.onmessage = (e) => {
        if (stop || sock.current !== w) return;
        lastSeen = performance.now();
        if (e.data === "pong") return;
        const r: Frame | { type: "takeover" } = JSON.parse(e.data);
        if (!("now" in r)) {
          sock.current = null;
          w.close();
          return block();
        }
        blocked = false;
        failures = 0;
        pending = false;
        offset.current = r.now - Date.now();
        T(r.now);
        V(r);
        O(false);
        setConflict(false);
        setConnecting(false);
      };
      w.onclose = (event) => {
        if (stop || sock.current !== w) return;
        sock.current = null;
        pending = false;
        O(true);
        setConnecting(false);
        if (event.code === 4001) return block();
        if (!blocked) retryConnection();
      };
    }
    const heartbeat = window.setInterval(() => {
      const w = sock.current;
      if (!w || blocked || stop) return;
      if (performance.now() - lastSeen > 15000) {
        sock.current = null;
        w.close();
        pending = false;
        setConnecting(false);
        O(true);
        retryConnection();
      } else if (w.readyState === WebSocket.OPEN) w.send("ping");
    }, 5000);
    takeover.current = () => {
      clearTimeout(retry);
      void connect(true);
    };
    retry = window.setTimeout(connect, 0);
    return () => {
      stop = true;
      clearTimeout(retry);
      clearInterval(heartbeat);
      sock.current?.close();
      sock.current = null;
    };
  }, [id]);
  const clockRunning = !!view && !view.end && !conflict;
  useEffect(() => {
    if (!clockRunning) return;
    const timer = setInterval(() => T(Date.now() + offset.current), 150);
    return () => clearInterval(timer);
  }, [clockRunning]);
  function send(type: string, pick?: number) {
    if (sock.current?.readyState === 1)
      sock.current.send(
        JSON.stringify({
          v: 1,
          id,
          index: view?.index,
          type,
          pick,
          msg: uuidv7(),
        }),
      );
  }
  if (unavailable)
    return (
      <div className="mk-shell mk-match-shell">
        <main className="mk-main">
          <section className="mk-quiz-card" role="alert">
            <h3>Hasil tidak tersedia</h3>
            <p>Pertandingan ini sudah tidak bisa dibuka dari sesi ini.</p>
            <B onClick={online.back}>Kembali ke beranda</B>
          </section>
        </main>
      </div>
    );
  if (conflict)
    return (
      <div className="mk-shell mk-match-shell">
        <main className="mk-main">
          <section className="mk-quiz-card" role="alert">
            <h3>Pertandingan dibuka di perangkat lain</h3>
            <p>
              Lanjutkan di sini untuk memutus koneksi permainan sebelumnya.
              Waktu pertandingan tetap berjalan.
            </p>
            <B disabled={connecting} onClick={() => takeover.current()}>
              {connecting ? "Menyambungkan…" : "Lanjutkan di perangkat ini"}
            </B>
            <B onClick={online.dismissMatch}>Kembali ke beranda</B>
          </section>
        </main>
      </div>
    );
  if (!view)
    return (
      <div className="mk-shell mk-match-shell">
        <main className="mk-main">
          <section className="mk-quiz-card" role="status">
            <h3>Menyambungkan…</h3>
            <B onClick={online.back}>Kembali</B>
          </section>
        </main>
      </div>
    );
  if (!view.end !== !result)
    return (
      <Navigate
        to={result ? "/match/$id" : "/match/$id/result"}
        params={{ id }}
        replace
      />
    );
  const { question: q, index, rows, pick, scores, names, end, phase } = view,
    r = rows[index],
    computer = ["practice", "fallback", "daily"].includes(view.mode);
  const opponent = computer
    ? view.bot
      ? `${view.bot.name} (Bot)`
      : "Komputer"
    : names[1];
  const daily = view.mode === "daily";
  const shareText = daily
    ? `Skor kuis harian Mikiro-ku ${scores[0]} poin! Coba soal hari ini: ${location.origin}/?daily=1`
    : `Skorku ${scores[0]} melawan ${opponent} di Mikiro! Bisakah kamu mengalahkannya? ${location.origin}/?challenge=${id}`;
  async function share() {
    void api("share", { id });
    try {
      if (navigator.share)
        await navigator.share({ title: "Tantangan Mikiro", text: shareText });
      else {
        await navigator.clipboard.writeText(shareText);
        F("Tantangan disalin");
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError"))
        F("Tidak bisa membagikan tantangan");
    }
  }
  const outcome =
    phase === "void"
      ? "Duel dibatalkan"
      : phase === "abandoned"
        ? "Duel dihentikan"
        : daily
          ? "Kuis harian selesai!"
          : scores[0] === scores[1]
            ? "Seri!"
            : scores[0] > scores[1]
              ? "Kamu menang!"
              : "Kamu kalah";
  const remain = Math.max(0, view.deadline - time);
  const correctCount = rows.filter(
    (row) => row.answers[0]?.pick === row.key,
  ).length;
  const accuracy = Math.round((correctCount / Math.max(1, rows.length)) * 100);
  const ci = Math.min(card, Math.max(0, rows.length - 1)),
    rev = rows[ci];
  return (
    <div
      className={"mk-shell mk-match-shell" + (end ? " is-end" : " is-playing")}
    >
      <main className="mk-main">
        {offline && (
          <aside role="alert" className="mk-toast">
            Koneksi terputus, menyambungkan ulang…
          </aside>
        )}
        {end ? (
          <div className="mk-result-wrap">
            <div className="mk-stars-row" aria-hidden="true">
              <Star size={26} fill="#ffd43b" color="#ffd43b" />
              <Star size={36} fill="#ffd43b" color="#ffd43b" />
              <Star size={26} fill="#ffd43b" color="#ffd43b" />
            </div>
            <div className="mk-trophy-hero">
              <img src="/art/trophy.png" alt="" />
            </div>
            <h2>{outcome}</h2>
            <p className={"mk-result-sub" + (daily ? " is-split" : "")}>
              <span>
                {view.saved ? "Hasil tersimpan" : "Menunggu penyimpanan hasil…"}
              </span>
              {daily && (
                <span>
                  {online.anonymous
                    ? "Masuk untuk ikut peringkat"
                    : "Percobaan pertama masuk peringkat"}
                </span>
              )}
            </p>
            <div className="mk-stats-card">
              <div className="mk-stat-col">
                <Star size={20} fill="#ffb82e" color="#ffb82e" />
                <b>+{scores[0]}</b>
                <span>Skor kamu</span>
              </div>
              <div className="mk-stat-col">
                <Target size={20} color="#2eb846" />
                <b>{accuracy}%</b>
                <span>Akurasi</span>
              </div>
              <div className="mk-stat-col">
                <Clock3 size={20} color="#7c4dff" />
                <b>{scores[1]}</b>
                <span className="mk-stat-opponent">
                  <span>{opponent}</span>
                </span>
              </div>
            </div>
            {online.error && <p role="alert">{online.error}</p>}
            {note && <p role="status">{note}</p>}
            {rev && (
              <div className="mk-review-card">
                <div className="mk-flash-head">
                  <b>Kartu kilas</b>
                  <span>
                    Soal {ci + 1} / {rows.length}
                  </span>
                </div>
                <p className="mk-flash-q">{rev.prompt}</p>
                <div className="mk-flash-answers">
                  <div
                    className={
                      "mk-flash-box you" +
                      (rev.answers[0].pick === rev.key ? " ok" : " bad")
                    }
                  >
                    <span>Jawabanmu</span>
                    <b>{rev.options[rev.answers[0].pick] ?? "kosong"}</b>
                  </div>
                  <div className="mk-flash-box key">
                    <span>Kunci</span>
                    <b>{rev.options[rev.key]}</b>
                  </div>
                </div>
                <p className="mk-flash-why">{rev.why}</p>
                <div className="mk-flash-nav">
                  <button
                    className="mk-flash-arrow"
                    disabled={ci === 0}
                    onClick={() => K(ci - 1)}
                    aria-label="Soal sebelumnya"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <div className="mk-flash-dots">
                    {rows.map((row, j) => (
                      <button
                        key={row.id}
                        className={
                          "mk-flash-dot" +
                          (row.answers[0].pick === row.key ? " ok" : " bad") +
                          (j === ci ? " is-active" : "")
                        }
                        onClick={() => K(j)}
                        aria-label={"Soal " + (j + 1)}
                      />
                    ))}
                  </div>
                  <button
                    className="mk-flash-arrow"
                    disabled={ci === rows.length - 1}
                    onClick={() => K(ci + 1)}
                    aria-label="Soal berikutnya"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
                <div className="mk-flash-foot">
                  <span className="mk-flash-stat">
                    <span>+{rev.answers[0].points} poin</span>
                    <span>
                      {correctCount}/{rows.length} benar
                    </span>
                  </span>
                  {!online.anonymous && (
                    <button
                      className="mk-flash-report"
                      onClick={() => {
                        const reason = prompt("Apa masalah soal ini?");
                        if (reason)
                          api("report", { id, index: ci, reason })
                            .then(() => F("Laporan diterima"))
                            .catch((e) => F(String(e)));
                      }}
                    >
                      Laporkan
                    </button>
                  )}
                </div>
              </div>
            )}
            <div className="mk-result-actions">
              <button
                className="mk-circle-btn"
                onClick={() =>
                  online.act(
                    daily
                      ? "daily"
                      : view.mode === "fallback"
                        ? "bot"
                        : computer
                          ? "practice"
                          : "join",
                  )
                }
                disabled={
                  (online.anonymous && view.mode !== "practice") || daily
                }
                aria-label={computer ? "Main lagi" : "Cari lawan"}
                title={computer ? "Main lagi" : "Cari lawan"}
              >
                <RotateCcw size={20} />
              </button>
              {!online.anonymous &&
              !computer &&
              phase === "completed" &&
              view.saved &&
              time - end < 30000 ? (
                <>
                  <button
                    className="mk-cta-orange"
                    onClick={() => online.act("rematch", id)}
                  >
                    Tanding ulang
                  </button>
                  <button className="mk-btn-soft" onClick={online.back}>
                    Keluar
                  </button>
                </>
              ) : (
                <button className="mk-cta-orange" onClick={online.back}>
                  Keluar
                </button>
              )}
              {phase === "completed" && (
                <button
                  className="mk-circle-btn"
                  aria-label="Bagikan tantangan"
                  title="Bagikan tantangan"
                  onClick={() => void share()}
                >
                  <Send size={18} />
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="mk-match-top">
              <button
                className="mk-circle-btn"
                aria-label="Keluar"
                onClick={() => {
                  if (confirm("Keluar dan hentikan duel?")) send("leave");
                }}
              >
                <X size={20} />
              </button>
              <div className="mk-progress-wrap">
                <div
                  className="mk-progress-bar"
                  style={{ width: `${((index + 1) / 10) * 100}%` }}
                />
              </div>
              <div className="mk-stat-pill">
                <Heart size={15} fill="#ff5a6e" color="#ff5a6e" />
                <span>{scores[0]}</span>
              </div>
            </div>
            {computer && (
              <div className="mk-bot-opponent">
                <span className="mk-bot-avatar">
                  <img
                    src={"/art/" + (view.bot?.avatar ?? "fox") + ".png"}
                    alt=""
                  />
                </span>
                <span className="mk-bot-info">
                  <span className="mk-bot-name">{opponent}</span>
                  <span className="mk-bot-level">
                    {view.bot?.level ?? "Bot"}
                  </span>
                </span>
                <span className="mk-bot-mode">
                  {daily
                    ? "Kuis harian"
                    : view.mode === "fallback"
                      ? "Duel bot"
                      : "Latihan"}
                </span>
              </div>
            )}
            <section className="mk-quiz-card" data-round={index + 1}>
              <h3>{q.prompt}</h3>
              <div className="mk-choices">
                {q.options.map((o, j) => (
                  <button
                    key={j}
                    disabled={offline || pick >= 0 || time >= view.deadline}
                    className={
                      "mk-choice" +
                      (r?.key === j
                        ? " good"
                        : pick === j
                          ? r
                            ? " bad"
                            : " chosen"
                          : "")
                    }
                    onClick={() => j !== pick && send("answer", j)}
                  >
                    <u>
                      {r?.key === j ? "✓" : pick === j && r ? "×" : "ABCD"[j]}
                    </u>
                    <span>{o}</span>
                  </button>
                ))}
              </div>
              {r && (
                <aside
                  role="status"
                  className={
                    "mk-feedback" +
                    (pick < 0 ? " idle" : pick === r.key ? " good" : " bad")
                  }
                >
                  <p className="mk-feedback-head">
                    {pick < 0 ? (
                      <Clock3 size={16} />
                    ) : pick === r.key ? (
                      <CheckCircle2 size={16} />
                    ) : (
                      <XCircle size={16} />
                    )}
                    <span>
                      {pick < 0
                        ? "Waktu habis"
                        : pick === r.key
                          ? "Benar"
                          : "Kurang tepat"}
                    </span>
                    <span>Kamu +{r.answers[0].points}</span>
                    <span>Lawan +{r.answers[1].points}</span>
                  </p>
                  <p className="mk-feedback-why">{r.why}</p>
                </aside>
              )}
            </section>
            <div
              className={"mk-timer" + (remain <= 3000 ? " is-low" : "")}
              role="timer"
              aria-label="Sisa waktu menjawab"
            >
              <div
                className="mk-timer-fill"
                style={{ width: `${Math.min(1, remain / 8000) * 100}%` }}
              />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
export type HistoryRow = {
  id: string;
  mode: string;
  score: number;
  opponent: number;
  ended: number;
  phase: string;
};
export function Leaderboard({
  ready,
  anonymous,
  duel,
  bot,
  daily,
  onActivity,
}: {
  ready: boolean;
  anonymous: boolean;
  duel: () => void;
  bot: () => void;
  daily: () => void;
  onActivity: (activity: { streak: number; playedToday: boolean }) => void;
}) {
  const [category, setCategory] = useState<"human" | "bot" | "daily">("human");
  const [boards, setBoards] = useState<
    Partial<Record<typeof category, BoardData>>
  >({});
  const b = boards[category];
  const played = category === "daily" && !!b?.playedToday;
  useEffect(() => setBoards({}), [anonymous]);
  const boardLabel =
    category === "human"
      ? (["Duel antar pemain", "Sepanjang waktu"] as const)
      : category === "bot"
        ? (["Duel bot", "Sepanjang waktu"] as const)
        : (["Kuis harian", "Hari ini (WIB)"] as const);
  const start = category === "human" ? duel : category === "bot" ? bot : daily;
  const actionLabel =
    category === "human"
      ? "Cari lawan"
      : category === "bot"
        ? "Mulai duel bot"
        : "Mulai kuis harian";
  const [boardError, setBoardError] = useState(false);
  useEffect(() => {
    if (!ready) return;
    let disposed = false;
    let pending = false;
    async function refresh() {
      if (disposed || pending || document.visibilityState !== "visible") return;
      pending = true;
      try {
        const { board } = await api("board", { category });
        if (!disposed && board) {
          setBoards((previous) => ({ ...previous, [category]: board }));
          onActivity({ streak: board.streak, playedToday: board.playedToday });
          setBoardError(false);
        }
      } catch {
        if (!disposed) setBoardError(true);
      } finally {
        pending = false;
      }
    }
    void refresh();
    const interval = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      disposed = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [ready, anonymous, category, onActivity]);
  const rows = b?.rows ?? [];
  return (
    <section className="mk-board-card">
      <header className="mk-board-head">
        <img src="/art/crown.png" alt="" />
        <div className="mk-board-title">
          <h3>Papan juara</h3>
          <span className="mk-board-subtitle">
            <small>{boardLabel[0]}</small>
            <small>{boardLabel[1]}</small>
          </span>
        </div>
      </header>
      <div
        className="mk-board-tabs"
        role="group"
        aria-label="Kategori papan juara"
      >
        {(
          [
            ["human", "Pemain"],
            ["bot", "Bot"],
            ["daily", "Harian"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            aria-pressed={category === key}
            onClick={() => {
              if (category !== key) {
                setBoardError(false);
                setCategory(key);
              }
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mk-board-content">
        {category === "daily" && (
          <p className="mk-board-note">
            Percobaan pertama hari ini yang dihitung.
          </p>
        )}
        {!b && boardError ? (
          <p className="mk-board-note" role="status">
            Papan juara belum dapat dimuat. Mencoba lagi…
          </p>
        ) : !b ? (
          <>
            <ol className="mk-board-list mk-board-skel" aria-hidden="true">
              {[0, 1].map((i) => (
                <li key={i}>
                  <span className="mk-board-rank" />
                  <span className="mk-board-name" />
                  <span className="mk-board-score" />
                </li>
              ))}
            </ol>
            <p className="mk-board-note" aria-hidden="true">
              &nbsp;
            </p>
          </>
        ) : !rows.length ? (
          <div className="mk-board-empty">
            <img src="/art/trophy.png" alt="" />
            <p>
              {anonymous
                ? "Masuk atau daftar supaya kemenanganmu ikut dihitung."
                : "Belum ada juara. Jadilah yang pertama!"}
            </p>
            {!anonymous && (
              <button
                className="mk-cta-orange is-compact mk-board-action"
                disabled={played}
                onClick={start}
              >
                {played ? "Sudah dimainkan" : actionLabel}
              </button>
            )}
          </div>
        ) : (
          <>
            <ol className="mk-board-list">
              {rows.map((r, i) => (
                <li key={i} className={r.me ? "is-me" : ""}>
                  <span className="mk-board-rank">{i + 1}</span>
                  <span className="mk-board-name">
                    {r.name}
                    {r.me && <em>kamu</em>}
                  </span>
                  <span className="mk-board-score">
                    {category === "daily" ? (
                      <b>{r.points} poin</b>
                    ) : (
                      <>
                        <b>{r.wins} menang</b>
                        <small>{r.points} poin</small>
                      </>
                    )}
                  </span>
                </li>
              ))}
              {b.rank > rows.length && (
                <li className="is-me is-far">
                  <span className="mk-board-rank">{b.rank}</span>
                  <span className="mk-board-name">Kamu</span>
                  <span className="mk-board-score">
                    {category === "daily" ? (
                      <b>{b.points} poin</b>
                    ) : (
                      <>
                        <b>{b.wins} menang</b>
                        <small>{b.points} poin</small>
                      </>
                    )}
                  </span>
                </li>
              )}
            </ol>
            {(anonymous || !b.rank) && (
              <p className="mk-board-note">
                {anonymous
                  ? "Masuk atau daftar supaya kemenanganmu ikut dihitung."
                  : "Selesaikan pertandingan untuk masuk peringkat."}
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
