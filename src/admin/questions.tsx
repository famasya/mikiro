import { languages } from "../../packages/factory";
import { useEffect, useState, type FormEvent } from "react";
import {
  Alert,
  AccuracyRow,
  BankRow,
  Card,
  Empty,
  Loading,
  Question,
  QuestionPage,
  TIER,
  Translation,
  errorText,
  num,
  pct,
  send,
} from "./common";

type Filter = {
  q: string;
  category: string;
  lang: string;
  difficulty: string;
  status: string;
};
const EMPTY: Filter = {
  q: "",
  category: "",
  lang: "",
  difficulty: "",
  status: "",
};
const MAX_SELECT = 50;
const when = (at: number | null) =>
  at
    ? new Date(at).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      })
    : "–";

export function QuestionsPage() {
  const [bank, setBank] = useState<BankRow[] | null>(null);
  const [tr, setTr] = useState<Translation | null>(null);
  const [accuracy, setAccuracy] = useState<AccuracyRow[] | null>(null);
  const [filter, setFilter] = useState<Filter>(EMPTY);
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);
  const [list, setList] = useState<QuestionPage | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const loadBank = () =>
    send("bank").then((r) => {
      setBank(r.bank as BankRow[]);
      setTr(r.translation as Translation);
    });
  useEffect(() => {
    loadBank().catch((e) => setError(errorText(e)));
    send("accuracy")
      .then((r) => setAccuracy(r.accuracy as AccuracyRow[]))
      .catch((e) => setError(errorText(e)));
  }, []);
  useEffect(() => {
    let alive = true;
    send("questions", { ...filter, page })
      .then((r) => alive && setList(r as QuestionPage))
      .catch((e) => alive && setError(errorText(e)));
    return () => {
      alive = false;
    };
  }, [filter, page, tick]);
  function search(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "");
    setPage(1);
    setSelected(new Set());
    setFilter({
      q: get("q").trim(),
      category: get("category"),
      lang: get("lang"),
      difficulty: get("difficulty"),
      status: get("status"),
    });
  }
  function changePage(next: number) {
    setPage(next);
    setSelected(new Set());
  }
  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else if (next.size < MAX_SELECT) next.add(id);
      return next;
    });
  }
  const selectable = (list?.rows ?? []).filter(
    (q) => q.lang === "en" && q.id.startsWith("o1-"),
  );
  const allChecked =
    selectable.length > 0 && selectable.every((q) => selected.has(q.id));
  function toggleAll() {
    setSelected((s) => {
      const next = new Set(s);
      if (allChecked) selectable.forEach((q) => next.delete(q.id));
      else
        for (const q of selectable) {
          if (next.size >= MAX_SELECT) break;
          next.add(q.id);
        }
      return next;
    });
  }
  async function translateSelected() {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const r = (await send("translate", { ids: [...selected] })) as {
        error?: string;
        translated: number;
        failed: number;
        remaining: number;
        reason?: string;
      };
      if (r.error) throw Error(r.error);
      setNotice(
        `${r.translated} soal diterjemahkan${r.failed ? `, ${r.failed} gagal` : ""}. Sisa ${r.remaining} soal bahasa Inggris.`,
      );
      if (r.failed)
        setError(`${r.failed} soal gagal diterjemahkan: ${r.reason}`);
      setSelected(new Set());
      setTick((t) => t + 1);
      await loadBank();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  if (!bank || !accuracy) return error ? <Alert text={error} /> : <Loading />;
  const pages = list ? Math.max(1, Math.ceil(list.total / list.pageSize)) : 1;
  const count = selected.size;
  return (
    <>
      {error && <Alert text={error} />}
      <div className="adm-cols">
        <Card
          title="Ringkasan bank"
          hint="Jumlah soal hasil impor per kategori."
        >
          {bank.length ? (
            <div className="adm-scroll">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Kategori</th>
                    <th className="adm-num">Total</th>
                    <th className="adm-num">Mudah</th>
                    <th className="adm-num">Sedang</th>
                    <th className="adm-num">Sulit</th>
                  </tr>
                </thead>
                <tbody>
                  {bank.map((b) => (
                    <tr key={b.category}>
                      <td>{b.category}</td>
                      <td className="adm-num">{num.format(b.total)}</td>
                      <td className="adm-num">{num.format(b.easy)}</td>
                      <td className="adm-num">{num.format(b.medium)}</td>
                      <td className="adm-num">{num.format(b.hard)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty />
          )}
        </Card>

        <Card
          title="Akurasi per soal"
          hint="Persentase jawaban benar dari pemain, diurutkan dari soal yang paling sering dijawab."
        >
          {accuracy.length ? (
            <div className="adm-scroll adm-scroll-tall">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Soal</th>
                    <th>Kunci jawaban</th>
                    <th className="adm-num">Dijawab</th>
                    <th>Akurasi</th>
                  </tr>
                </thead>
                <tbody>
                  {accuracy.map((a) => (
                    <tr key={a.version}>
                      <td className="adm-wrap">
                        <div className="adm-q">{a.prompt ?? a.version}</div>
                        <div className="adm-muted">{a.version}</div>
                      </td>
                      <td>{a.answer ?? "–"}</td>
                      <td className="adm-num">{num.format(a.answers)}</td>
                      <td>
                        <div className="adm-meter">
                          <div className="adm-bar">
                            <span style={{ width: `${a.accuracy * 100}%` }} />
                          </div>
                          <span className="adm-num">{pct(a.accuracy)}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty />
          )}
        </Card>
      </div>

      <Card
        title="Daftar soal"
        hint="Semua soal hasil impor. Soal lokal dari kode tidak termasuk."
      >
        <form className="adm-filters" onSubmit={search}>
          <label className="adm-field adm-span-2">
            Cari teks soal
            <input
              name="q"
              defaultValue={filter.q}
              placeholder="Misalnya: planet, Batman"
              className="adm-input"
            />
          </label>
          <label className="adm-field">
            Kategori
            <select
              name="category"
              defaultValue={filter.category}
              className="adm-input"
            >
              <option value="">Semua kategori</option>
              {bank.map((b) => (
                <option key={b.category} value={b.category}>
                  {b.category}
                </option>
              ))}
            </select>
          </label>
          <label className="adm-field">
            Bahasa
            <select
              name="lang"
              defaultValue={filter.lang}
              className="adm-input"
            >
              <option value="">Semua</option>
              {Object.entries(languages).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="adm-field">
            Tingkat
            <select
              name="difficulty"
              defaultValue={filter.difficulty}
              className="adm-input"
            >
              <option value="">Semua</option>
              <option value="-1">Mudah</option>
              <option value="0">Sedang</option>
              <option value="1">Sulit</option>
            </select>
          </label>
          <label className="adm-field">
            Status
            <select
              name="status"
              defaultValue={filter.status}
              className="adm-input"
            >
              <option value="">Semua</option>
              <option value="active">Aktif</option>
              <option value="blocked">Karantina</option>
            </select>
          </label>
          <button className="adm-btn adm-btn-primary">Terapkan</button>
        </form>

        <div className="adm-bulk">
          <span className="adm-muted">
            {count
              ? `${num.format(count)} soal dipilih (maks. ${MAX_SELECT})`
              : "Centang soal bahasa Inggris untuk diterjemahkan"}
          </span>
          <div className="adm-row-actions">
            {count > 0 && (
              <button
                className="adm-btn"
                disabled={busy}
                onClick={() => setSelected(new Set())}
              >
                Kosongkan
              </button>
            )}
            <button
              className="adm-btn adm-btn-primary"
              disabled={busy || !count || !tr?.configured}
              onClick={translateSelected}
            >
              {busy
                ? "Menerjemahkan…"
                : `Terjemahkan ${num.format(count)} terpilih`}
            </button>
          </div>
        </div>
        {!tr?.configured && (
          <div role="alert" className="adm-notice is-error">
            OPENROUTER_API_KEY belum diatur di secret Cloudflare.
          </div>
        )}
        {notice && (
          <div role="status" className="adm-notice is-ok">
            {notice}
          </div>
        )}

        {!list ? (
          <Loading />
        ) : list.rows.length ? (
          <div className="adm-scroll adm-scroll-xl">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>
                    <label className="adm-check">
                      <input
                        type="checkbox"
                        aria-label="Pilih semua soal bahasa Inggris di halaman ini"
                        checked={allChecked}
                        disabled={!selectable.length || busy}
                        onChange={toggleAll}
                      />
                    </label>
                  </th>
                  <th>Soal</th>
                  <th>Pilihan</th>
                  <th>Kategori</th>
                  <th>Tingkat</th>
                  <th>Bahasa</th>
                  <th>Status</th>
                  <th>Ditambahkan</th>
                </tr>
              </thead>
              <tbody>
                {list.rows.map((q: Question) => {
                  const isEn = q.lang === "en" && q.id.startsWith("o1-");
                  return (
                    <tr key={q.id}>
                      <td>
                        <label className="adm-check">
                          <input
                            type="checkbox"
                            aria-label={`Pilih soal ${q.id}`}
                            checked={selected.has(q.id)}
                            disabled={
                              !isEn ||
                              busy ||
                              (count >= MAX_SELECT && !selected.has(q.id))
                            }
                            onChange={() => toggle(q.id)}
                          />
                        </label>
                      </td>
                      <td className="adm-wrap">
                        <div className="adm-q">{q.prompt}</div>
                        <div className="adm-muted">{q.id}</div>
                      </td>
                      <td>
                        <ol className="adm-opts">
                          {q.options.map((o, i) => (
                            <li
                              key={i}
                              className={
                                "adm-opt" +
                                (i === q.correct ? " is-correct" : "")
                              }
                            >
                              {o}
                            </li>
                          ))}
                        </ol>
                      </td>
                      <td>{q.category}</td>
                      <td>{TIER[String(q.difficulty)] ?? "–"}</td>
                      <td>
                        <span className="adm-badge">
                          {q.lang.toUpperCase()}
                        </span>
                      </td>
                      <td>
                        <span
                          className={
                            "adm-badge" + (q.blocked ? " is-danger" : "")
                          }
                        >
                          {q.blocked ? "Karantina" : "Aktif"}
                        </span>
                      </td>
                      <td>{when(q.at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty text="Tidak ada soal yang cocok." />
        )}

        {list && (
          <div className="adm-pager">
            <button
              className="adm-btn"
              disabled={page <= 1 || busy}
              onClick={() => changePage(page - 1)}
            >
              Sebelumnya
            </button>
            <span className="adm-muted">
              <span className="adm-muted-line">
                Halaman {page} dari {pages}
              </span>
              <span className="adm-muted-line">
                {num.format(list.total)} soal
              </span>
            </span>
            <button
              className="adm-btn"
              disabled={page >= pages || busy}
              onClick={() => changePage(page + 1)}
            >
              Berikutnya
            </button>
          </div>
        )}
      </Card>
    </>
  );
}
