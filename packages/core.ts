export type Question = {
  id: string;
  prompt: string;
  icon: string;
  options: string[];
  key: number;
  why: string;
  difficulty: number;
};
export type Player = { id: string; name: string };
export type Match = {
  id: string;
  mode: "practice" | "public" | "private" | "fallback" | "daily";
  players: Player[];
  seed: number;
  challenge?: Question[];
  day?: number;
};
type Answer = {
  msg: string;
  index: number;
  seat: number;
  pick: number;
  at: number;
  points: number;
};
export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const bots = [
  { name: "Miko", avatar: "fox", level: "Santai", skill: -0.8, pace: 900 },
  { name: "Piko", avatar: "octopus", level: "Reguler", skill: 0, pace: 0 },
  { name: "Roko", avatar: "rocket", level: "Mahir", skill: 0.8, pace: -700 },
] as const;

export function create(m: Match, questions: Question[], start: number) {
  const rand = random(m.seed);
  const bot = m.players.length === 1 ? bots[m.seed % bots.length] : undefined;
  const plan = questions.map((q) => {
    const chance = Math.min(
      0.98,
      0.25 + 0.75 / (1 + Math.exp(q.difficulty - (bot?.skill ?? 0))),
    );
    return {
      delay:
        rand() < 0.035
          ? 9000
          : Math.max(
              500,
              Math.floor(
                1100 + rand() * 5000 + q.difficulty * 630 + (bot?.pace ?? 0),
              ),
            ),
      pick: rand() < chance ? q.key : (q.key + 1 + Math.floor(rand() * 3)) % 4,
    };
  });
  return {
    ...m,
    rules: 1,
    questions,
    start,
    plan,
    bot,
    index: 0,
    phase: "open" as "open" | "reveal" | "completed" | "void" | "abandoned",
    answers: [] as Answer[],
    seq: 1,
    end: 0,
    leaver: -1,
  };
}
export type State = ReturnType<typeof create>;
export const opens = (s: State) => s.start + s.index * 10000;
export function due(s: State) {
  if (s.end) return Infinity;
  if (s.phase === "reveal") return opens(s) + 10000;
  const delay =
    s.players.length === 1 &&
    !s.answers.some((a) => a.index === s.index && a.seat === 1)
      ? s.plan[s.index].delay
      : 8000;
  return opens(s) + Math.min(8000, delay);
}
export function answer(
  s: State,
  seat: number,
  index: number,
  pick: number,
  msg: string,
  at: number,
) {
  const old = s.answers.find((a) => a.msg === msg && a.seat === seat);
  if (old) return old.index === index && old.pick === pick;
  const t = at - opens(s);
  if (
    s.phase !== "open" ||
    index !== s.index ||
    t < 0 ||
    t >= 8000 ||
    !Number.isInteger(pick) ||
    pick < 0 ||
    pick > 3
  )
    return false;
  const prev = s.answers.findIndex((a) => a.index === index && a.seat === seat);
  if (prev >= 0) return s.answers[prev].pick === pick;
  const next = {
    seat,
    index,
    pick,
    msg,
    at,
    points:
      pick === s.questions[index].key ? 100 + Math.floor((8000 - t) / 160) : 0,
  };
  s.answers.push(next);
  s.seq++;
  return true;
}
export function advance(s: State, now: number, leave = -1) {
  while (now >= due(s)) {
    const at = due(s);
    if (now >= opens(s) + 18000) {
      s.phase = "void";
      s.end = now;
    } else if (s.phase === "reveal") {
      if (s.index === 9) {
        s.end = at;
        s.phase = s.players.every(
          (_, j) => !s.answers.some((a) => a.seat === j),
        )
          ? "abandoned"
          : "completed";
      } else {
        s.index++;
        s.phase = "open";
      }
    } else if (at === opens(s) + 8000) s.phase = "reveal";
    else answer(s, 1, s.index, s.plan[s.index].pick, "bot" + s.index, at);
    s.seq++;
  }
  if (leave >= 0 && !s.end) {
    s.phase = "abandoned";
    s.end = now;
    s.leaver = leave;
    s.seq++;
  }
}
export function snapshot(s: State, seat: number, now: number) {
  const order = [seat, 1 - seat],
    q = s.questions[s.index],
    visible =
      s.phase === "completed" ? 10 : s.index + Number(s.phase === "reveal");
  const rows = s.questions.slice(0, visible).map((question, index) => ({
    ...question,
    answers: order.map((j) => {
      const a = s.answers.find((a) => a.index === index && a.seat === j);
      return { pick: a?.pick ?? -1, points: a?.points ?? 0 };
    }),
  }));
  return {
    id: s.id,
    v: 1,
    seq: s.seq,
    seat,
    mode: s.mode,
    phase: s.phase,
    index: s.index,
    now,
    deadline: opens(s) + 8000,
    rows,
    names: order.map((j) => s.players[j]?.name ?? s.bot?.name ?? "Komputer"),
    bot: s.bot && {
      name: s.bot.name,
      avatar: s.bot.avatar,
      level: s.bot.level,
    },
    scores: order.map((seat) =>
      s.answers.reduce(
        (n, a) =>
          n + (a.seat === seat && (s.end || a.index < visible) ? a.points : 0),
        0,
      ),
    ),
    pick:
      s.answers.find((a) => a.seat === seat && a.index === s.index)?.pick ?? -1,
    question: { prompt: q.prompt, icon: q.icon, options: q.options },
    end: s.end,
    leaver: s.leaver,
  };
}
export type View = ReturnType<typeof snapshot>;
