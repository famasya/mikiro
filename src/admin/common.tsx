import type { ReactNode } from "react";
import { guestSession } from "../online";
export type Category = { id: number; name: string };
export type Stats = {
  referrals: { activations: number; referrers: number }[];
  waits: {
    kind: string;
    total: number;
    p50_ms: number | null;
    p95_ms: number | null;
  }[];
  firstGame: { started: number | null; completed: number | null }[];
  matches: { mode: string; phase: string; matches: number }[];
  cohorts: {
    cohort: string;
    size: number;
    d1: number;
    d7: number;
    mature1: number;
    mature7: number;
  }[];
  activity: { wau: number; dau: number }[];
  events: { kind: string; total: number }[];
  heatmap: { hour: string; minute: number; matches: number }[];
};
export type Report = {
  id: string;
  reports: number;
  reasons: string | null;
  blocked: number;
  prompt?: string;
  answer?: string;
};
export type AccuracyRow = {
  version: string;
  answers: number;
  accuracy: number;
  prompt?: string;
  answer?: string;
};
export type BankRow = {
  category: string;
  total: number;
  easy: number;
  medium: number;
  hard: number;
};
export type Translation = {
  configured: boolean;
  model: string;
  pending: number;
};
export type Question = {
  id: string;
  prompt: string;
  options: string[];
  correct: number;
  category: string;
  difficulty: number;
  lang: "en" | "id";
  at: number | null;
  blocked: number;
};
export type QuestionPage = {
  page: number;
  pageSize: number;
  total: number;
  rows: Question[];
};

export async function send(
  cmd: string,
  body: object = {},
  retry = true,
): Promise<any> {
  const res = await fetch("/api/admin/" + cmd, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.status === 401 && retry && (await guestSession()))
    return send(cmd, body, false);
  const data = await res.json().catch(() => ({}) as never);
  if (!res.ok)
    throw Error(
      (data as { error?: string }).error ??
        (res.status === 403 ? "Akses ditolak" : "Permintaan gagal"),
    );
  return data;
}
export const num = new Intl.NumberFormat("id-ID");
export const pct = (v: number) => `${num.format(Math.round(v * 100))}%`;
export const dur = (ms: number | null) =>
  ms == null
    ? "–"
    : `${(ms / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} dtk`;
export const day = (iso: string) =>
  new Date(iso + "T00:00:00+07:00").toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
export const errorText = (e: unknown) =>
  e instanceof Error ? e.message : String(e);
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const MODE: Record<string, string> = {
  public: "Duel",
  private: "Duel privat",
  practice: "Latihan",
  fallback: "Duel bot",
  daily: "Kuis harian",
};
export const PHASE: Record<string, string> = {
  completed: "Selesai",
  abandoned: "Ditinggalkan",
};
export const KIND: Record<string, string> = {
  invite: "Undangan",
  host: "Buka ruang",
  offer: "Tawaran pemain",
  bot_offer: "Tawaran komputer",
  quarantine: "Karantina",
  release: "Rilis karantina",
  sync: "Impor soal",
  translate: "Terjemahan soal",
  translate_settings: "Pengaturan terjemahan",
};
export const TIER: Record<string, string> = {
  "-1": "Mudah",
  "0": "Sedang",
  "1": "Sulit",
};
export const kept = (hit: number, size: number, mature: number) =>
  mature ? (
    <>
      {pct(hit / size)}{" "}
      <span className="adm-muted">
        {num.format(hit)}/{num.format(size)}
      </span>
    </>
  ) : (
    <span className="adm-muted">–</span>
  );

export function Card({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="adm-card">
      <div>
        <h2 className="adm-card-title">{title}</h2>
        {hint && <div className="adm-hint">{hint}</div>}
      </div>
      {children}
    </section>
  );
}

export function Kpi({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="adm-kpi">
      <div className="adm-kpi-label">{label}</div>
      <div className="adm-kpi-value">{value}</div>
      <div className="adm-kpi-sub">{sub}</div>
    </div>
  );
}

export function Empty({ text = "Belum ada data" }: { text?: string }) {
  return <div className="adm-empty">{text}</div>;
}

export function Alert({ text }: { text: string }) {
  return (
    <div role="alert" className="adm-notice is-error">
      {text}
    </div>
  );
}

export function Loading() {
  return <div className="adm-card adm-narrow">Memuat…</div>;
}
