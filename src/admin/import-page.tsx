import { useEffect, useState, type FormEvent } from "react";
import {
  Alert,
  Card,
  Category,
  Translation,
  errorText,
  num,
  send,
} from "./common";

export function ImportPage() {
  const [tr, setTr] = useState<Translation | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [notice, setNotice] = useState("");
  const [tNotice, setTNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const loadTranslation = () =>
    send("bank").then((r) => setTr(r.translation as Translation));
  useEffect(() => {
    loadTranslation().catch((e) => setError(errorText(e)));
    send("categories")
      .then((r) => setCats((r as { categories: Category[] }).categories))
      .catch(() => {});
  }, []);
  async function run(task: () => Promise<void>, reset: () => void) {
    setBusy(true);
    reset();
    setError("");
    try {
      await task();
      await loadTranslation();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  function sync(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    return run(
      async () => {
        const r = (await send("sync", {
          category: Number(f.get("category")) || undefined,
          difficulty: String(f.get("difficulty") || "") || undefined,
          amount: Number(f.get("amount")) || 20,
          translate: f.get("translate") === "on",
        })) as {
          error?: string;
          added: number;
          skipped: number;
          translated: number;
          failed: number;
          reason?: string;
        };
        if (r.error) throw Error(r.error);
        setNotice(
          `Impor selesai: ${r.added} soal baru${r.translated ? `, ${r.translated} diterjemahkan` : ""}. ${r.skipped} sudah ada.`,
        );
        if (r.failed)
          setError(`${r.failed} soal tetap bahasa Inggris: ${r.reason}`);
      },
      () => setNotice(""),
    );
  }
  function saveTranslation(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    return run(
      async () => {
        await send("settings", { model: String(f.get("model") ?? "").trim() });
        setTNotice("Pengaturan terjemahan disimpan.");
      },
      () => setTNotice(""),
    );
  }
  function translateNext() {
    return run(
      async () => {
        const r = (await send("translate", { amount: 10 })) as {
          error?: string;
          translated: number;
          failed: number;
          remaining: number;
          reason?: string;
        };
        if (r.error) throw Error(r.error);
        if (r.failed)
          setError(`${r.failed} soal gagal diterjemahkan: ${r.reason}`);
        setTNotice(
          `${r.translated} soal diterjemahkan. Sisa ${r.remaining} soal bahasa Inggris.`,
        );
      },
      () => setTNotice(""),
    );
  }
  if (!tr)
    return error ? (
      <Alert text={error} />
    ) : (
      <div className="adm-card adm-narrow">Memuat…</div>
    );
  return (
    <>
      {error && <Alert text={error} />}
      <div className="adm-cols">
        <Card
          title="Impor soal OpenTDB"
          hint="Salin soal pilihan ganda ke bank. Soal yang dicentang akan diterjemahkan ke bahasa Indonesia saat diimpor."
        >
          <form
            key={String(tr.configured)}
            className="adm-sync"
            onSubmit={sync}
          >
            <label className="adm-field">
              Kategori
              <select name="category" defaultValue="" className="adm-input">
                <option value="">Semua kategori</option>
                {cats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="adm-field">
              Tingkat
              <select name="difficulty" defaultValue="" className="adm-input">
                <option value="">Semua tingkat</option>
                <option value="easy">Mudah</option>
                <option value="medium">Sedang</option>
                <option value="hard">Sulit</option>
              </select>
            </label>
            <label className="adm-field">
              Jumlah (1–50)
              <input
                name="amount"
                type="number"
                min={1}
                max={50}
                defaultValue={20}
                className="adm-input"
              />
            </label>
            <label className="adm-check">
              <input
                type="checkbox"
                name="translate"
                defaultChecked={tr.configured}
                disabled={!tr.configured}
              />
              Terjemahkan ke bahasa Indonesia
            </label>
            <button className="adm-btn adm-btn-primary" disabled={busy}>
              {busy ? "Mengimpor…" : "Impor soal"}
            </button>
          </form>
          {notice && (
            <div role="status" className="adm-notice is-ok">
              {notice}
            </div>
          )}
        </Card>

        <Card
          title="Terjemahan soal"
          hint="Model OpenRouter lewat AI SDK, dipakai saat impor dan saat menerjemahkan soal lama."
        >
          {!tr.configured && (
            <div role="alert" className="adm-notice is-error">
              OPENROUTER_API_KEY belum diatur di secret Cloudflare.
            </div>
          )}
          <form key={tr.model} className="adm-sync" onSubmit={saveTranslation}>
            <label className="adm-field">
              Model OpenRouter
              <input
                name="model"
                defaultValue={tr.model}
                required
                maxLength={100}
                className="adm-input"
              />
            </label>
            <button className="adm-btn" disabled={busy}>
              Simpan pengaturan
            </button>
          </form>
          <div className="adm-row">
            <span className="adm-muted">
              {num.format(tr.pending)} soal masih bahasa Inggris
            </span>
            <button
              className="adm-btn adm-btn-primary"
              disabled={busy || !tr.configured || !tr.pending}
              onClick={translateNext}
            >
              {busy
                ? "Menerjemahkan…"
                : `Terjemahkan ${num.format(Math.min(10, tr.pending))} soal`}
            </button>
          </div>
          {tNotice && (
            <div role="status" className="adm-notice is-ok">
              {tNotice}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
