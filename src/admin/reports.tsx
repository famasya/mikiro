import { Fragment, useEffect, useState, type FormEvent } from "react";
import {
  Alert,
  Card,
  Empty,
  Loading,
  Report,
  errorText,
  num,
  send,
} from "./common";

export function ReportsPage() {
  const [rows, setRows] = useState<Report[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<{ id: string; block: boolean } | null>(
    null,
  );
  const [reason, setReason] = useState("");
  const load = () =>
    send("reports").then((r) => setRows(r.reports as Report[]));
  useEffect(() => {
    load().catch((e) => setError(errorText(e)));
  }, []);
  async function decide(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!review || !reason.trim()) return;
    setBusy(true);
    setError("");
    try {
      await send("review", { ...review, reason: reason.trim() });
      await load();
      setReview(null);
      setReason("");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  if (!rows) return error ? <Alert text={error} /> : <Loading />;
  return (
    <>
      {error && <Alert text={error} />}
      <Card
        title="Laporan soal"
        hint="Karantina menonaktifkan soal di pertandingan berikutnya. Laporan lama tidak mengubah skor."
      >
        {rows.length ? (
          <div className="adm-scroll">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Soal</th>
                  <th className="adm-num">Laporan</th>
                  <th>Alasan</th>
                  <th>Status</th>
                  <th className="adm-num">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <Fragment key={r.id}>
                    <tr>
                      <td>
                        <div className="adm-q">{r.prompt ?? r.id}</div>
                        {r.answer && (
                          <div className="adm-muted">Kunci: {r.answer}</div>
                        )}
                        <div className="adm-muted">{r.id}</div>
                      </td>
                      <td className="adm-num">{num.format(r.reports)}</td>
                      <td className="adm-wrap">{r.reasons || "–"}</td>
                      <td>
                        <span
                          className={
                            "adm-badge" + (r.blocked ? " is-danger" : "")
                          }
                        >
                          {r.blocked ? "Karantina" : "Aktif"}
                        </span>
                      </td>
                      <td className="adm-num">
                        <button
                          className={
                            "adm-btn adm-btn-sm" +
                            (r.blocked ? " adm-btn-ok" : " adm-btn-danger")
                          }
                          onClick={() => {
                            setReview({ id: r.id, block: !r.blocked });
                            setReason("");
                          }}
                        >
                          {r.blocked ? "Pulihkan" : "Karantina"}
                        </button>
                      </td>
                    </tr>
                    {review?.id === r.id && (
                      <tr className="adm-decide">
                        <td colSpan={5}>
                          <form className="adm-decide-form" onSubmit={decide}>
                            <input
                              className="adm-input"
                              aria-label="Alasan keputusan"
                              placeholder="Tulis alasan keputusan"
                              value={reason}
                              onChange={(e) => setReason(e.target.value)}
                              autoFocus
                            />
                            <button
                              className={
                                "adm-btn adm-btn-sm " +
                                (review.block ? "adm-btn-danger" : "adm-btn-ok")
                              }
                              disabled={busy || !reason.trim()}
                            >
                              {review.block
                                ? "Karantina soal"
                                : "Pulihkan soal"}
                            </button>
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm"
                              onClick={() => setReview(null)}
                            >
                              Batal
                            </button>
                          </form>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty text="Tidak ada laporan." />
        )}
      </Card>
    </>
  );
}
