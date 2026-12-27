import "../admin.css";
import { useEffect, useState } from "react";
import { Link, Outlet } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { api } from "../online";
import { Account } from "../account";
import { send } from "./common";

const TABS = [
  { to: "/admin/factory", label: "Question Factory" },
  { to: "/admin/questions", label: "Bank soal" },
  { to: "/admin/stats", label: "Statistik" },
  { to: "/admin/import", label: "Impor" },
  { to: "/admin/reports", label: "Laporan" },
] as const;

export function AdminLayout() {
  const [state, setState] = useState<"loading" | "denied" | "ready">("loading");
  const [anonymous, setAnonymous] = useState(true);
  useEffect(() => {
    api("session")
      .then((r) => setAnonymous(r.anonymous))
      .catch(() => {});
    send("ping")
      .then(() => setState("ready"))
      .catch(() => setState("denied"));
  }, []);
  return (
    <div className="adm">
      <header className="adm-top">
        <div className="adm-top-in">
          <div>
            <span className="adm-eyebrow">Mikiro</span>
            <h1 className="adm-title">Operasional</h1>
          </div>
          <Link to="/" className="adm-btn">
            <ChevronLeft size={16} aria-hidden="true" />
            Beranda
          </Link>
        </div>
        {state === "ready" && (
          <div className="adm-top-in adm-tabs" role="navigation">
            {TABS.map((t) => (
              <Link
                key={t.to}
                to={t.to}
                className="adm-tab"
                activeProps={{ className: "adm-tab is-active" }}
              >
                {t.label}
              </Link>
            ))}
          </div>
        )}
      </header>
      <main className="adm-main">
        {state === "loading" && (
          <section className="adm-card adm-narrow">Memeriksa akses…</section>
        )}
        {state === "denied" && (
          <section className="adm-card adm-narrow">
            <h2 className="adm-card-title">Halaman ini khusus admin</h2>
            <div className="adm-muted">
              {anonymous
                ? "Masuk dengan akun yang terdaftar sebagai admin."
                : "Akun ini tidak terdaftar sebagai admin."}
            </div>
            <Account anonymous={anonymous} callback="/admin" />
          </section>
        )}
        {state === "ready" && <Outlet />}
      </main>
    </div>
  );
}
