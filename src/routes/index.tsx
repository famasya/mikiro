import { Account } from "../account";
import { api, Leaderboard, Lobby, useOnline } from "../online";
import {
  useHomeSummary,
  PlayerProgress,
  DailyMissions,
  PopularCategories,
} from "../home-summary";
import { Glow } from "../glow";
import {
  useLocation,
  createFileRoute,
  Link,
  Navigate,
  redirect,
} from "@tanstack/react-router";
import { useState } from "react";
import { Dialog } from "radix-ui";
import { ChevronDown, History, LogIn, X } from "lucide-react";
import { Button as B } from "../components/ui/button";
import { useHydrated } from "../utils";

export const Route = createFileRoute("/")({
  beforeLoad: ({ location }) => {
    const id = new URLSearchParams(location.searchStr).get("match");
    if (id && /^[a-f0-9-]{36}$/.test(id))
      throw redirect({ to: "/match/$id", params: { id }, replace: true });
  },
  component: Game,
});

function Game() {
  const searchString = useLocation().searchStr,
    hydrated = useHydrated();
  const [challenge, Clear] = useState(
    new URLSearchParams(searchString).get("challenge"),
  );
  const [modal, M] = useState(
      new URLSearchParams(searchString).has("authError") ? "Masuk" : "",
    ),
    [name, N] = useState("Tamu"),
    [dailyActivity, setDailyActivity] = useState<{
      streak: number;
      playedToday: boolean;
    }>();
  const online = useOnline(N, () => M(""));
  const summary = useHomeSummary(online.ready, online.anonymous);
  const invitation = new URLSearchParams(searchString).get("invite");
  const dailyLink = new URLSearchParams(searchString).has("daily");
  const play = () => {
    M("");
    online.act("practice");
  };
  const invite = () => online.act("host");

  if (new URLSearchParams(searchString).has("admin"))
    return <Navigate to="/admin" replace />;

  return (
    <>
      <Lobby online={online} login={() => M("Masuk")} />
      {online.error && (
        <button role="alert" className="mk-toast" onClick={() => online.E("")}>
          {online.error}
        </button>
      )}
      <div className="mk-shell mk-home-shell">
        <header className="mk-header">
          <nav className="mk-nav">
            <img
              src="/mikiro-wordmark.webp"
              alt="mikiro"
              className="mk-brand"
            />
            <div className="mk-nav-right">
              {online.anonymous ? (
                <button
                  className="mk-account-pill"
                  disabled={!hydrated || !online.ready}
                  onClick={() => M("Masuk")}
                >
                  <LogIn size={17} />
                  <span>Masuk</span>
                </button>
              ) : (
                <button
                  className="mk-account-pill is-profile"
                  aria-label={`Profil pemain: ${name}`}
                  title={name}
                  disabled={!hydrated}
                  onClick={() => M("Profil pemain")}
                >
                  <span className="mk-account-avatar">
                    {name.trim().charAt(0).toUpperCase() || "?"}
                    {online.image && (
                      <img
                        key={online.image}
                        src={online.image}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.hidden = true;
                        }}
                      />
                    )}
                  </span>
                  <span className="mk-account-name">{name}</span>
                  <ChevronDown size={16} />
                </button>
              )}
            </div>
          </nav>
        </header>

        <main className="mk-main">
          {online.ticket?.status === "playing" && (
            <section className="mk-quiz-card">
              <h3>Pertandingan masih berlangsung</h3>
              <B className="yellow" onClick={online.resume}>
                Lanjutkan pertandingan
              </B>
            </section>
          )}
          {invitation && online.anonymous && online.ready && (
            <section className="mk-challenge-card">
              <h2>Undangan duel privat</h2>
              <p>Masuk untuk menerima undangan temanmu.</p>
              <button className="mk-cta-orange" onClick={() => M("Masuk")}>
                Masuk / Daftar
              </button>
            </section>
          )}
          {challenge && (
            <section className="mk-challenge-card">
              <h2>Adu skor 10 soal yang sama</h2>
              <p>
                Mainkan set soal yang sama melawan komputer. Tautan berlaku 7
                hari.
              </p>
              <div className="mk-challenge-actions">
                <button
                  className="mk-cta-orange"
                  disabled={!hydrated}
                  onClick={() =>
                    online.anonymous
                      ? M("Masuk")
                      : online.act("challenge", challenge)
                  }
                >
                  {online.anonymous ? "Masuk / Daftar" : "Terima tantangan"}
                </button>
                <button
                  className="mk-btn-soft"
                  disabled={!hydrated}
                  onClick={() => {
                    Clear(null);
                    history.replaceState(null, "", "/");
                  }}
                >
                  Lewati
                </button>
              </div>
            </section>
          )}

          {dailyLink && (
            <section className="mk-challenge-card">
              <h2>Tantangan kuis harian</h2>
              <p>
                10 soal yang sama untuk semua pemain hari ini. Adu skor dan
                lanjutkan streak-mu!
              </p>
              <button
                className="mk-cta-orange"
                disabled={
                  !hydrated ||
                  (!online.anonymous && !!dailyActivity?.playedToday)
                }
                onClick={() =>
                  online.anonymous ? M("Masuk") : online.act("daily")
                }
              >
                {online.anonymous
                  ? "Masuk / Daftar"
                  : dailyActivity?.playedToday
                    ? "Sudah dimainkan"
                    : "Mulai kuis harian"}
              </button>
            </section>
          )}

          <div className="mk-home-column">
            <Glow
              duels={summary?.duels}
              play={play}
              anonymous={online.anonymous}
              dailyActivity={dailyActivity}
              bot={() => online.act("bot")}
              daily={() => online.act("daily")}
              invite={invite}
              duel={() => online.act("join")}
              login={() => M("Masuk")}
            />

            <PopularCategories summary={summary} />
          </div>
          <div className="mk-home-column">
            <PlayerProgress
              name={name}
              summary={summary}
              anonymous={online.anonymous}
              login={() => M("Masuk")}
            />
            <Leaderboard
              ready={online.ready}
              anonymous={online.anonymous}
              onActivity={setDailyActivity}
              duel={() => online.act("join")}
              bot={() => online.act("bot")}
              daily={() => online.act("daily")}
            />
            <DailyMissions
              summary={summary}
              anonymous={online.anonymous}
              login={() => M("Masuk")}
            />
          </div>
        </main>
      </div>

      <Dialog.Root open={!!modal} onOpenChange={() => M("")}>
        <Dialog.Portal>
          <Dialog.Overlay className="mk-overlay" />
          <Dialog.Content className="mk-dialog" aria-describedby={undefined}>
            <Dialog.Close className="mk-dialog-close" aria-label="Tutup">
              <X size={18} />
            </Dialog.Close>
            <Dialog.Title className="mk-dialog-title">{modal}</Dialog.Title>
            {modal === "Profil pemain" || modal === "Masuk" ? (
              <div className="mk-dialog-body">
                {!online.anonymous && (
                  <form
                    className="mk-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      api("profile", {
                        name: new FormData(e.currentTarget).get("player"),
                      }).then((r) => N(r.name));
                      M("");
                    }}
                  >
                    <label>
                      Nama pemain
                      <input
                        name="player"
                        defaultValue={name.slice(0, 14)}
                        maxLength={14}
                      />
                    </label>
                    <button className="mk-cta-orange is-compact" type="submit">
                      Simpan
                    </button>
                  </form>
                )}
                {new URLSearchParams(searchString).has("authError") && (
                  <p role="alert">
                    Login Google belum berhasil. Silakan coba lagi.
                  </p>
                )}
                {!online.anonymous && (
                  <Link
                    to="/history"
                    className="mk-btn-soft"
                    onClick={() => M("")}
                  >
                    <History size={15} />
                    Riwayat pertandingan
                  </Link>
                )}
                <Account
                  anonymous={online.anonymous}
                  callback={
                    invitation
                      ? "/?invite=" + encodeURIComponent(invitation)
                      : challenge
                        ? "/?challenge=" + encodeURIComponent(challenge)
                        : dailyLink
                          ? "/?daily=1"
                          : "/"
                  }
                />
              </div>
            ) : (
              <div className="mk-dialog-body">
                <button
                  className="mk-cta-orange is-compact"
                  disabled={online.anonymous}
                  onClick={() => online.act("join")}
                >
                  Cari lawan
                </button>
                <B onClick={play}>Lawan komputer</B>
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
