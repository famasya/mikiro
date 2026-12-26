import { useEffect, useState } from "react";
import {
  Alert,
  Card,
  Empty,
  KIND,
  Kpi,
  Loading,
  MODE,
  PHASE,
  Stats,
  dur,
  day,
  errorText,
  kept,
  num,
  send,
  sum,
} from "./common";

export function StatsPage() {
  const [data, setData] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    send("stats")
      .then((r) => setData(r as Stats))
      .catch((e) => setError(errorText(e)));
  }, []);
  if (!data) return error ? <Alert text={error} /> : <Loading />;
  const d = data;
  const first = d.firstGame[0] ?? { started: 0, completed: 0 };
  const started = first.started ?? 0,
    completed = first.completed ?? 0;
  const ref = d.referrals[0] ?? { activations: 0, referrers: 0 };
  const act = d.activity[0] ?? { wau: 0, dau: 0 };
  const totalMatches = sum(d.matches.map((r) => r.matches));
  const doneMatches = sum(
    d.matches.filter((r) => r.phase === "completed").map((r) => r.matches),
  );
  const topSlot = Math.max(1, ...d.heatmap.map((h) => h.matches));
  return (
    <>
      {error && <Alert text={error} />}
      <div className="adm-kpis">
        <Kpi
          label="Pemain aktif hari ini"
          value={num.format(act.dau)}
          sub={`${num.format(act.wau)} aktif dalam 7 hari`}
        />
        <Kpi
          label="Mulai pertandingan pertama"
          value={num.format(started)}
          sub={
            started
              ? `${num.format(Math.round((completed / started) * 100))}% sampai selesai`
              : "Belum ada data"
          }
        />
        <Kpi
          label="Pertandingan selesai"
          value={num.format(doneMatches)}
          sub={`dari ${num.format(totalMatches)} tercatat`}
        />
        <Kpi
          label="Aktivasi referral"
          value={num.format(ref.activations)}
          sub={`${num.format(ref.referrers)} pengajak`}
        />
      </div>

      <div className="adm-cols">
        <Card
          title="Waktu tunggu & aktivasi"
          hint="Median dan persentil ke-95 waktu tunggu tawaran pertandingan."
        >
          {d.waits.length ? (
            <div className="adm-scroll">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Jenis</th>
                    <th className="adm-num">Sampel</th>
                    <th className="adm-num">Median</th>
                    <th className="adm-num">P95</th>
                  </tr>
                </thead>
                <tbody>
                  {d.waits.map((w) => (
                    <tr key={w.kind}>
                      <td>{KIND[w.kind] ?? w.kind}</td>
                      <td className="adm-num">{num.format(w.total)}</td>
                      <td className="adm-num">{dur(w.p50_ms)}</td>
                      <td className="adm-num">{dur(w.p95_ms)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty />
          )}
          <div className="adm-muted">
            {num.format(ref.activations)} pemain baru bergabung lewat undangan
            dalam 7 hari sebelum pertandingan pertama, dari{" "}
            {num.format(ref.referrers)} pengajak.
          </div>
        </Card>

        <Card
          title="Retensi kohor"
          hint="Pemain yang bermain lagi tepat 1 dan 7 hari setelah hari pertama (WIB). Tanda – berarti belum matang."
        >
          {d.cohorts.length ? (
            <div className="adm-scroll adm-scroll-tall">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Kohor</th>
                    <th className="adm-num">Pemain</th>
                    <th className="adm-num">Hari 1</th>
                    <th className="adm-num">Hari 7</th>
                  </tr>
                </thead>
                <tbody>
                  {d.cohorts.map((c) => (
                    <tr key={c.cohort}>
                      <td>{day(c.cohort)}</td>
                      <td className="adm-num">{num.format(c.size)}</td>
                      <td className="adm-num">
                        {kept(c.d1, c.size, c.mature1)}
                      </td>
                      <td className="adm-num">
                        {kept(c.d7, c.size, c.mature7)}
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

        <Card
          title="Mode & hasil"
          hint="Jumlah pertandingan per mode dan fase."
        >
          {d.matches.length ? (
            <div className="adm-scroll">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Mode</th>
                    <th>Fase</th>
                    <th className="adm-num">Pertandingan</th>
                  </tr>
                </thead>
                <tbody>
                  {d.matches.map((r) => (
                    <tr key={r.mode + r.phase}>
                      <td>{MODE[r.mode] ?? r.mode}</td>
                      <td>{PHASE[r.phase] ?? r.phase}</td>
                      <td className="adm-num">{num.format(r.matches)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={2}>Total</td>
                    <td className="adm-num">{num.format(totalMatches)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <Empty />
          )}
        </Card>

        <Card title="Jam ramai" hint="Duel publik per 15 menit (WIB).">
          {d.heatmap.length ? (
            <div className="adm-scroll adm-scroll-tall adm-slots">
              {d.heatmap.map((h) => (
                <div className="adm-slot" key={h.hour + h.minute}>
                  <span>
                    {h.hour}:{String(h.minute).padStart(2, "0")}
                  </span>
                  <div className="adm-bar">
                    <span
                      style={{ width: `${(h.matches / topSlot) * 100}%` }}
                    />
                  </div>
                  <span className="adm-num">{num.format(h.matches)}</span>
                </div>
              ))}
            </div>
          ) : (
            <Empty />
          )}
        </Card>

        <Card
          title="Aktivitas"
          hint="Jumlah kejadian per jenis sepanjang waktu."
        >
          {d.events.length ? (
            <div className="adm-scroll adm-scroll-tall">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Kejadian</th>
                    <th className="adm-num">Jumlah</th>
                  </tr>
                </thead>
                <tbody>
                  {[...d.events]
                    .sort((a, b) => b.total - a.total)
                    .map((e) => (
                      <tr key={e.kind}>
                        <td>{KIND[e.kind] ?? e.kind}</td>
                        <td className="adm-num">{num.format(e.total)}</td>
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
    </>
  );
}
