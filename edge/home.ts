import { dailyDay, dailyStreak } from "../packages/growth.ts";

export const playerDaysSql = `WITH completed AS (
  SELECT r.mode, h.score, h.opponent,
    CASE WHEN r.mode='daily' THEN COALESCE(json_extract(r.payload,'$.day'), CAST((r.start+25200000)/86400000 AS INTEGER))
      ELSE CAST((r.ended+25200000)/86400000 AS INTEGER) END day,
    (SELECT COUNT(*) FROM json_each(r.payload,'$.answers') a
      WHERE json_extract(a.value,'$.points') > 0
      AND json_extract(a.value,'$.seat') = CASE WHEN json_extract(r.payload,'$.players[0].id')=h.player THEN 0 ELSE 1 END) correct
  FROM history h JOIN results r ON r.id=h.match
  WHERE h.player=? AND r.phase='completed'
)
SELECT day, SUM(mode IN ('public','private','fallback')) duels,
  SUM(CASE WHEN mode IN ('public','private','fallback') AND score>opponent THEN 1 ELSE 0 END) wins,
  SUM(correct) correct, MAX(mode='daily') daily, COUNT(*) games
FROM completed GROUP BY day`;

type Day = {
  day: number;
  duels: number;
  wins: number;
  correct: number;
  daily: number;
  games: number;
};
export function playerProgress(days: Day[], today: number) {
  const wins = days.reduce((sum, d) => sum + d.wins, 0);
  const duels = days.reduce((sum, d) => sum + d.duels, 0);
  const xp = days.reduce(
    (sum, d) =>
      sum +
      d.games * 20 +
      d.correct * 10 +
      (d.wins >= 3 ? 50 : 0) +
      (d.correct >= 10 ? 30 : 0) +
      (d.daily ? 25 : 0),
    0,
  );
  const current = days.find((d) => d.day === today);
  return {
    wins,
    winRate: duels ? Math.round((wins / duels) * 100) : 0,
    xp,
    level: 1 + Math.floor(xp / 1000),
    streak: dailyStreak(
      days.filter((d) => d.daily).map((d) => d.day),
      today,
    ),
    missions: {
      wins: current?.wins ?? 0,
      correct: current?.correct ?? 0,
      daily: !!current?.daily,
    },
  };
}

export async function homeSummary(
  db: D1Database,
  player: string,
  anonymous: boolean,
) {
  const now = Date.now(),
    today = dailyDay(now);
  const [personal, categories] = await Promise.all([
    anonymous
      ? Promise.resolve(null)
      : db.prepare(playerDaysSql).bind(player).all<Day>(),
    db
      .prepare(
        `WITH recent AS (SELECT payload FROM results WHERE phase='completed' ORDER BY ended DESC LIMIT 200),
      used AS (SELECT v.value id FROM recent, json_each(recent.payload,'$.versions') v),
      classified AS (
        SELECT COALESCE(b.category, CASE
          WHEN used.id LIKE 't1-0-%' OR used.id LIKE 't1-1-%' THEN 'Geografi'
          WHEN used.id LIKE 't1-2-%' OR used.id LIKE 't1-5-%' THEN 'Sains'
          WHEN used.id LIKE 't1-3-%' THEN 'Bahasa'
          WHEN used.id LIKE 't1-4-%' THEN 'Musik'
          WHEN used.id LIKE 't1-6-%' THEN 'Sastra'
          WHEN used.id LIKE 's1-%' THEN 'Matematika'
        END) category,
        COALESCE(b.icon, CASE
          WHEN used.id LIKE 't1-0-%' OR used.id LIKE 't1-1-%' THEN 'globe_showing_asia-australia'
          WHEN used.id LIKE 't1-2-%' OR used.id LIKE 't1-5-%' THEN 'test_tube'
          WHEN used.id LIKE 't1-3-%' OR used.id LIKE 't1-6-%' THEN 'books'
          WHEN used.id LIKE 't1-4-%' THEN 'musical_notes'
          WHEN used.id LIKE 's1-%' THEN 'triangular_ruler'
        END) icon
        FROM used LEFT JOIN bank b ON b.id=used.id
      ) SELECT category, MIN(icon) icon, COUNT(*) plays FROM classified
      WHERE category IS NOT NULL AND category!=''
      GROUP BY category ORDER BY plays DESC,category LIMIT 4`,
      )
      .all<{ category: string; icon: string; plays: number }>(),
  ]);
  return {
    now,
    resetAt: (today + 1) * 86400000 - 25200000,
    progress: personal ? playerProgress(personal.results, today) : null,
    categories: categories.results,
  };
}
export type HomeSummary = Awaited<ReturnType<typeof homeSummary>> & {
  duels: number;
};
