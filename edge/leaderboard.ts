import { dailyDay, dailyStreak } from "../packages/growth.ts";

export type BoardKind = "human" | "bot" | "daily";
type Row = { id: string; name: string; wins: number; points: number };

// Older daily receipts lack the explicit WIB day; their start time is the fallback.
const dayOf =
  "COALESCE(json_extract(r.payload,'$.day'), CAST((r.start+25200000)/86400000 AS INTEGER))";

export const dailyBoardSql = `WITH attempts AS (
  SELECT COALESCE(h.player, json_extract(r.payload,'$.players[0].id')) player,
         h.score, r.phase,
         ROW_NUMBER() OVER (
           PARTITION BY COALESCE(h.player, json_extract(r.payload,'$.players[0].id'))
           ORDER BY r.start, r.id
         ) attempt
  FROM results r LEFT JOIN history h ON h.match=r.id
  WHERE r.mode='daily' AND r.phase IN ('completed','abandoned') AND ${dayOf}=?
)
SELECT p.player id, u.name, 0 wins, a.score points
FROM attempts a JOIN players p ON p.player=a.player
JOIN user u ON u.id=p.userId
WHERE a.attempt=1 AND a.phase='completed' AND a.score IS NOT NULL
  AND COALESCE(u.isAnonymous,0)=0
ORDER BY points DESC, id`;

export const duelBoardSql = `SELECT p.player id, u.name,
       SUM(h.score > h.opponent) wins, SUM(h.score) points
FROM history h JOIN results r ON r.id=h.match
JOIN players p ON p.player=h.player JOIN user u ON u.id=p.userId
WHERE r.phase='completed' AND COALESCE(u.isAnonymous,0)=0
AND ((?='human' AND r.mode IN ('public','private')) OR (?='bot' AND r.mode='fallback'))
GROUP BY p.player ORDER BY wins DESC, points DESC, id`;

export async function playedDaily(db: D1Database, player: string, day: number) {
  return !!(await db
    .prepare(
      `SELECT 1 FROM results r LEFT JOIN history h ON h.match=r.id
      WHERE r.mode='daily' AND r.phase IN ('completed','abandoned')
      AND ${dayOf}=? AND COALESCE(h.player,json_extract(r.payload,'$.players[0].id'))=?
      LIMIT 1`,
    )
    .bind(day, player)
    .first());
}

export async function leaderboard(
  db: D1Database,
  player: string,
  kind: BoardKind,
  includeActivity = true,
) {
  const today = dailyDay(Date.now());
  const board =
    kind === "daily"
      ? db.prepare(dailyBoardSql).bind(today)
      : db.prepare(duelBoardSql).bind(kind, kind);
  const [ranking, activity] = await Promise.all([
    board.all<Row>(),
    includeActivity
      ? db
          .prepare(
            `SELECT ${dayOf} day, r.phase FROM results r
      LEFT JOIN history h ON h.match=r.id
      WHERE r.mode='daily' AND r.phase IN ('completed','abandoned')
      AND COALESCE(h.player,json_extract(r.payload,'$.players[0].id'))=?`,
          )
          .bind(player)
          .all<{ day: number; phase: string }>()
      : Promise.resolve({ results: [] as { day: number; phase: string }[] }),
  ]);
  const rows = ranking.results;
  const mine = rows.findIndex((r) => r.id === player);
  return {
    rows: rows.slice(0, 8).map((r) => ({
      name: r.name.slice(0, 14),
      wins: r.wins,
      points: r.points,
      me: r.id === player || undefined,
    })),
    rank: mine + 1,
    wins: rows[mine]?.wins ?? 0,
    points: rows[mine]?.points ?? 0,
    streak: dailyStreak(
      activity.results.filter((r) => r.phase === "completed").map((r) => r.day),
      today,
    ),
    playedToday: activity.results.some((r) => r.day === today),
  };
}
