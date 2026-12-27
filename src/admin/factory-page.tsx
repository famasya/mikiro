import { useEffect, useState, type FormEvent } from "react";
import { Alert, Card, errorText, send } from "./common";
import {
  languages,
  canonical,
  type Language,
  type FactoryQuestion,
  type FactoryValidation,
  type FactoryReview,
} from "../../packages/factory";

type Batch = {
  id: string;
  topic: string;
  difficulty: number;
  languages: string;
  model: string;
  validator: string;
  total: number;
  pending: number;
  published: number;
  failed: number;
  created: number;
};
type Row = {
  id: string;
  revision: number;
  status: string;
  content: FactoryQuestion | null;
  validation: FactoryValidation | null;
  error: string | null;
  review:
    | (Partial<FactoryReview> & {
        reason?: string;
        reviewer: string;
        at: number;
      })
    | null;
  updated: number;
};
type Detail = {
  batch: Omit<Batch, "languages"> & { languages: Language[] };
  questions: Row[];
};
const statusLabels: Record<string, string> = {
  queued: "Dalam antrean",
  generating: "Generate",
  draft: "Draf",
  validation_queued: "Antrean validasi",
  validating: "Validasi",
  validated: "Lulus validasi",
  needs_review: "Perlu perbaikan",
  rejected: "Ditolak",
  published: "Terbit",
  failed: "Gagal",
};
const active = (s: string) =>
  ["queued", "generating", "validation_queued", "validating"].includes(s);
const running = (s: string) => ["generating", "validating"].includes(s);
type ActionExtras = {
  content?: FactoryQuestion;
  review?: FactoryReview;
  reason?: string;
};
const checks = [
  ["factual", "Fakta & jawaban"],
  ["unambiguous", "Satu jawaban benar"],
  ["languages", "Kesetaraan bahasa"],
  ["unique", "Duplikasi"],
] as const;

function Review({
  row,
  action,
  busy,
}: {
  row: Row;
  action: (row: Row, action: string, extras?: ActionExtras) => Promise<boolean>;
  busy: boolean;
}) {
  const [lang, setLang] = useState<Language>(() =>
    row.content ? canonical(row.content).lang : "id",
  );
  const [edit, setEdit] = useState<FactoryQuestion | null>(null);
  const [decision, setDecision] = useState<"publish" | "reject" | null>(null);
  const question = edit ?? row.content;
  const variant =
    question?.variants.find((v) => v.lang === lang) ?? question?.variants[0];
  const locked = busy || row.status === "published" || running(row.status);
  function updateVariant(patch: Partial<NonNullable<typeof variant>>) {
    if (!edit || !variant) return;
    setEdit({
      ...edit,
      variants: edit.variants.map((v) =>
        v.lang === variant.lang ? { ...v, ...patch } : v,
      ),
    });
  }
  return (
    <article className="factory-question">
      <div className="factory-question-head">
        <span
          className={
            "adm-badge" +
            (row.status === "published" || row.status === "validated"
              ? " is-ok"
              : row.status === "failed" || row.status === "needs_review"
                ? " is-danger"
                : "")
          }
        >
          {statusLabels[row.status] ?? row.status}
        </span>
        <small>{row.id.slice(-8)}</small>
      </div>
      {question && variant ? (
        <>
          <div className="factory-languages">
            {question.variants.map((v) => (
              <button
                type="button"
                key={v.lang}
                className={
                  "adm-btn" +
                  (v.lang === variant.lang ? " adm-btn-primary" : "")
                }
                onClick={() => setLang(v.lang)}
              >
                {languages[v.lang]}
              </button>
            ))}
          </div>
          {edit ? (
            <input
              aria-label="Pertanyaan"
              className="adm-input"
              value={variant.prompt}
              onChange={(e) => updateVariant({ prompt: e.target.value })}
            />
          ) : (
            <h3>{variant.prompt}</h3>
          )}
          <ol className="factory-options">
            {variant.options.map((option, i) => (
              <li
                key={i}
                className={question.correct === i ? "is-correct" : ""}
              >
                {edit ? (
                  <>
                    <input
                      type="radio"
                      aria-label={"Jawaban " + (i + 1) + " benar"}
                      checked={edit.correct === i}
                      onChange={() => setEdit({ ...edit, correct: i })}
                    />
                    <input
                      aria-label={"Pilihan " + (i + 1)}
                      className="adm-input"
                      value={option}
                      onChange={(e) =>
                        updateVariant({
                          options: variant.options.map((x, j) =>
                            j === i ? e.target.value : x,
                          ),
                        })
                      }
                    />
                  </>
                ) : (
                  <>
                    <span>{String.fromCharCode(65 + i)}</span>
                    {option}
                    {question.correct === i && <b>✓</b>}
                  </>
                )}
              </li>
            ))}
          </ol>
          {edit ? (
            <>
              <label className="adm-field">
                Penjelasan
                <textarea
                  className="adm-input"
                  value={variant.why}
                  onChange={(e) => updateVariant({ why: e.target.value })}
                />
              </label>
              <label className="adm-field">
                Referensi
                <input
                  className="adm-input"
                  value={edit.reference}
                  onChange={(e) =>
                    setEdit({ ...edit, reference: e.target.value })
                  }
                />
              </label>
            </>
          ) : (
            <>
              <div className="factory-explanation">{variant.why}</div>
              {question.reference && (
                <small>Referensi yang disarankan: {question.reference}</small>
              )}
            </>
          )}
        </>
      ) : (
        <p className="adm-muted">
          {row.status === "failed"
            ? "Generate belum berhasil."
            : "Menunggu hasil generate…"}
        </p>
      )}
      {row.validation && !edit && (
        <div className="factory-validation">
          <div className="factory-checks">
            {checks.map(([key, label]) => (
              <span
                key={key}
                className={row.validation![key] ? "is-pass" : "is-fail"}
              >
                {row.validation![key] ? "✓" : "✕"} {label}
              </span>
            ))}
          </div>
          <p>{row.validation.notes}</p>
          <small>
            Penilaian AI · perlu pemeriksaan admin sebelum publikasi.
          </small>
        </div>
      )}
      {row.review && (
        <div className="factory-validation">
          <b>
            {row.status === "published"
              ? "Persetujuan admin"
              : "Penolakan admin"}
          </b>
          {row.review.source && (
            <a href={row.review.source} target="_blank" rel="noreferrer">
              Buka sumber terverifikasi ↗
            </a>
          )}
          <p>{row.review.evidence ?? row.review.reason}</p>
          <small>
            {row.review.reviewer} ·{" "}
            {new Date(row.review.at).toLocaleString("id-ID")}
          </small>
        </div>
      )}
      {row.error && <Alert text={row.error} />}
      {decision && (
        <form
          className="factory-form factory-decision"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const extras: ActionExtras =
              decision === "publish"
                ? {
                    review: {
                      source: String(f.get("source")),
                      evidence: String(f.get("evidence")),
                      rightsConfirmed: true,
                    },
                  }
                : { reason: String(f.get("reason")) };
            if (await action(row, decision, extras)) setDecision(null);
          }}
        >
          {decision === "publish" ? (
            <>
              <label className="adm-field">
                URL sumber yang diperiksa
                <input
                  name="source"
                  type="url"
                  required
                  className="adm-input"
                  placeholder="https://…"
                />
              </label>
              <label className="adm-field">
                Ringkasan bukti fakta
                <textarea
                  name="evidence"
                  required
                  minLength={10}
                  maxLength={2000}
                  className="adm-input"
                />
              </label>
              <label className="adm-check">
                <input type="checkbox" required />
                Saya sudah memeriksa fakta, setiap bahasa, dan hak penggunaan
                sumber.
              </label>
            </>
          ) : (
            <label className="adm-field">
              Alasan penolakan
              <textarea
                name="reason"
                className="adm-input"
                required
                minLength={3}
                maxLength={1000}
              />
            </label>
          )}
          <div className="factory-actions">
            <button className="adm-btn adm-btn-primary" disabled={busy}>
              {decision === "publish"
                ? "Setujui & terbitkan"
                : "Konfirmasi penolakan"}
            </button>
            <button
              className="adm-btn"
              type="button"
              onClick={() => setDecision(null)}
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {row.status !== "published" && !decision && (
        <div className="factory-actions">
          {edit ? (
            <>
              <button
                className="adm-btn adm-btn-primary"
                disabled={busy}
                onClick={async () => {
                  if (await action(row, "edit", { content: edit }))
                    setEdit(null);
                }}
              >
                Simpan draf
              </button>
              <button className="adm-btn" onClick={() => setEdit(null)}>
                Batal
              </button>
            </>
          ) : (
            <>
              {row.content &&
                !active(row.status) &&
                row.status !== "rejected" && (
                  <button
                    className="adm-btn"
                    disabled={locked}
                    onClick={() => setEdit(structuredClone(row.content!))}
                  >
                    Edit
                  </button>
                )}
              {row.content &&
                ["draft", "needs_review", "failed", "validated"].includes(
                  row.status,
                ) && (
                  <button
                    className="adm-btn"
                    disabled={locked}
                    onClick={() => action(row, "validate")}
                  >
                    Validasi
                  </button>
                )}
              {row.status === "validated" && (
                <button
                  className="adm-btn adm-btn-primary"
                  disabled={locked}
                  onClick={() => setDecision("publish")}
                >
                  Terbitkan
                </button>
              )}
              {(!active(row.status) || row.status === "queued") && (
                <button
                  className="adm-btn"
                  disabled={locked}
                  onClick={() => action(row, "regenerate")}
                >
                  Generate ulang
                </button>
              )}
              {(["queued", "validation_queued", "failed"].includes(
                row.status,
              ) ||
                (running(row.status) &&
                  Date.now() - row.updated >= 300000)) && (
                <button
                  className="adm-btn"
                  disabled={busy}
                  onClick={() => action(row, "retry")}
                >
                  Ulangi job
                </button>
              )}
              {!running(row.status) && row.status !== "rejected" && (
                <button
                  className="adm-btn"
                  disabled={locked}
                  onClick={() => setDecision("reject")}
                >
                  Tolak
                </button>
              )}
            </>
          )}
        </div>
      )}
    </article>
  );
}

export function FactoryPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [selected, setSelected] = useState("");
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [model, setModel] = useState("");
  const [validator, setValidator] = useState("");
  const [wanted, setWanted] = useState<Language[]>(["id", "en"]);
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function list() {
    const r = await send("factory/list");
    setBatches(r.batches);
    setConfigured(r.configured);
    setModel((m) => m || r.model);
    setValidator((m) => m || r.model);
  }
  async function load(id: string) {
    if (id) setDetail(await send("factory/batch", { id }));
  }
  useEffect(() => {
    list().catch((e) => setError(errorText(e)));
  }, []);
  useEffect(() => {
    setDetail(null);
    setFilter("all");
    if (!selected) return;
    let alive = true,
      pending = false;
    async function refresh() {
      if (pending || document.visibilityState !== "visible") return;
      pending = true;
      try {
        const r = await send("factory/batch", { id: selected });
        if (alive) setDetail(r);
      } catch (e) {
        if (alive) setError(errorText(e));
      } finally {
        pending = false;
      }
    }
    void refresh();
    const timer = window.setInterval(() => {
      void refresh();
      void list().catch(() => {});
    }, 5000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [selected]);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(async () => {
      const r = await send("factory/create", {
        topic: f.get("topic"),
        difficulty: Number(f.get("difficulty")),
        amount: Number(f.get("amount")),
        languages: wanted,
        model,
        validator,
      });
      setSelected(r.id);
      setNotice(r.warning ?? "Batch dibuat. Generate berjalan di background.");
      await list();
    });
  }
  async function action(row: Row, actionName: string, extras?: ActionExtras) {
    return run(async () => {
      await send("factory/action", {
        id: row.id,
        revision: row.revision,
        action: actionName,
        ...extras,
      });
      await load(selected);
      await list();
    });
  }
  const rows = detail?.questions ?? [];
  const filtered = rows.filter((r) => filter === "all" || r.status === filter);
  const pending = rows.filter((r) => active(r.status)).length;
  const complete = rows.length - pending;
  return (
    <>
      <div className="factory-intro">
        <div>
          <h2>Question Factory</h2>
          <p>
            Generate, validasi, review dan terbitkan soal trivia multibahasa.
          </p>
        </div>
      </div>
      {error && <Alert text={error} />}
      {notice && (
        <div className="adm-notice is-ok" role="status">
          {notice}
        </div>
      )}
      <div className="factory-grid">
        <Card
          title="Batch baru"
          hint="Setiap soal memiliki satu jawaban benar dan beberapa versi bahasa."
        >
          {configured === false && (
            <Alert text="OPENROUTER_API_KEY belum diatur." />
          )}
          <form className="factory-form" onSubmit={create}>
            <label className="adm-field">
              Topik / kategori
              <input
                className="adm-input"
                name="topic"
                placeholder="Misalnya: sejarah Indonesia"
                required
                minLength={2}
                maxLength={200}
              />
            </label>
            <div className="factory-form-row">
              <label className="adm-field">
                Kesulitan
                <select
                  className="adm-input"
                  name="difficulty"
                  defaultValue="0"
                >
                  <option value="-1">Mudah</option>
                  <option value="0">Sedang</option>
                  <option value="1">Sulit</option>
                </select>
              </label>
              <label className="adm-field">
                Jumlah soal
                <input
                  className="adm-input"
                  name="amount"
                  type="number"
                  min={1}
                  max={200}
                  defaultValue={10}
                  required
                />
              </label>
            </div>
            <fieldset className="factory-fieldset">
              <legend>Bahasa</legend>
              <div className="factory-language-picker">
                {Object.entries(languages).map(([code, label]) => (
                  <label
                    key={code}
                    className={
                      wanted.includes(code as Language) ? "is-selected" : ""
                    }
                  >
                    <input
                      type="checkbox"
                      checked={wanted.includes(code as Language)}
                      onChange={(e) =>
                        setWanted((w) =>
                          e.target.checked
                            ? [...w, code as Language]
                            : w.filter((v) => v !== code),
                        )
                      }
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <small>
              Bank aktif menggunakan versi Indonesia atau Inggris. Versi bahasa
              lain disimpan bersama identitas soal.
            </small>
            <label className="adm-field">
              Model generate
              <input
                className="adm-input"
                required
                value={model}
                onChange={(e) => setModel(e.target.value)}
              />
            </label>
            <label className="adm-field">
              Model validasi
              <input
                className="adm-input"
                required
                value={validator}
                onChange={(e) => setValidator(e.target.value)}
              />
            </label>
            <button
              className="adm-btn adm-btn-primary"
              disabled={busy || !configured || !wanted.length}
            >
              Generate batch
            </button>
          </form>
        </Card>
        <Card title="Riwayat batch" hint="Lanjutkan review kapan saja.">
          {!batches.length && <div className="adm-muted">Belum ada batch.</div>}
          <div className="factory-batch-list">
            {batches.map((b) => (
              <button
                key={b.id}
                className={
                  "factory-batch" + (selected === b.id ? " is-selected" : "")
                }
                onClick={() => setSelected(b.id)}
              >
                <div>
                  <strong>{b.topic}</strong>
                  <small>
                    {new Date(b.created).toLocaleString("id-ID")} ·{" "}
                    {JSON.parse(b.languages).join(", ").toUpperCase()}
                  </small>
                </div>
                <div>
                  <b>
                    {b.published}/{b.total}
                  </b>
                  <small>
                    {b.pending
                      ? b.pending + " diproses"
                      : b.failed
                        ? b.failed + " gagal"
                        : "soal terbit"}
                  </small>
                </div>
              </button>
            ))}
          </div>
        </Card>
      </div>
      {detail && (
        <Card
          title={detail.batch.topic}
          hint={
            "Batch · " +
            detail.batch.languages.map((l) => languages[l]).join(", ")
          }
        >
          <div className="factory-summary">
            <div>
              <b>{rows.length}</b>
              <small>Total soal</small>
            </div>
            <div>
              <b>{pending}</b>
              <small>Diproses</small>
            </div>
            <div>
              <b>{rows.filter((r) => r.status === "validated").length}</b>
              <small>Lulus validasi</small>
            </div>
            <div>
              <b>{rows.filter((r) => r.status === "published").length}</b>
              <small>Terbit</small>
            </div>
            <div>
              <b>{rows.filter((r) => r.status === "failed").length}</b>
              <small>Gagal</small>
            </div>
          </div>
          <div className="factory-progress">
            <span
              style={{
                width: (rows.length ? (complete / rows.length) * 100 : 0) + "%",
              }}
            />
          </div>
          <div className="factory-toolbar">
            <select
              aria-label="Filter status soal"
              className="adm-input"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">Semua status</option>
              {Object.entries(statusLabels).map(([s, label]) => (
                <option key={s} value={s}>
                  {label}
                </option>
              ))}
            </select>
            <button
              className="adm-btn"
              disabled={
                busy ||
                !rows.some((r) => ["draft", "needs_review"].includes(r.status))
              }
              onClick={() =>
                run(async () => {
                  await send("factory/validate-batch", { id: selected });
                  await load(selected);
                })
              }
            >
              Validasi semua draf
            </button>
            <button
              className="adm-btn"
              disabled={busy || !pending}
              onClick={() =>
                run(async () => {
                  await send("factory/resume-batch", { id: selected });
                  await load(selected);
                })
              }
            >
              Lanjutkan antrean
            </button>
          </div>
          <div className="factory-review-grid">
            {filtered.map((row) => (
              <Review
                key={row.id + "-" + row.revision}
                row={row}
                action={action}
                busy={busy}
              />
            ))}
          </div>
          {!filtered.length && (
            <p className="adm-muted">Tidak ada soal dengan status ini.</p>
          )}
        </Card>
      )}
    </>
  );
}
