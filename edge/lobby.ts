import { DurableObject } from "cloudflare:workers";
import type { Match, Player, Question } from "../packages/core";
import { uuidv7 } from "../packages/uuid";
import { dailyDay } from "../packages/growth";
export type Ticket = {
  p: Player;
  joined: number;
  until: number;
  id: string;
  status: "waiting" | "host" | "offer" | "playing";
  other?: Player;
  ready?: boolean;
  private?: boolean;
  match?: Match;
  initializing?: boolean;
  rematch?: string;
};
export class MatchmakerDO extends DurableObject<Env> {
  get store() {
    return this.ctx.storage;
  }
  schedule() {
    const next = Math.min(
      ...Array.from(new Map(this.store.kv.list<Ticket>()).values())
        .filter((t) => t.status !== "playing" || t.initializing)
        .map((t) => t.until),
    );
    if (isFinite(next)) void this.store.setAlarm(next);
  }
  expire(now: number) {
    const kv = this.store.kv;
    for (const t of new Map(kv.list<Ticket>()).values()) {
      if (t.status === "playing" || t.until > now) continue;
      if (t.status === "offer" && t.ready && !t.private)
        kv.put(t.p.id, {
          ...t,
          status: "waiting",
          id: uuidv7(),
          ready: false,
          other: undefined,
          until: now + 60000,
        });
      else kv.delete(t.p.id);
    }
  }
  async alarm() {
    const now = Date.now();
    const pending = this.store.transactionSync(() => {
      this.expire(now);
      const matches = new Map<string, Match>();
      for (const t of new Map(this.store.kv.list<Ticket>()).values()) {
        if (t.initializing && t.match && t.until <= now) {
          matches.set(t.id, t.match);
          this.store.kv.put(t.p.id, { ...t, until: now + 10000 });
        }
      }
      return [...matches.values()];
    });
    this.schedule();
    await Promise.all(
      pending.map(async (match) => {
        try {
          const room = this.ctx.exports.GameRoomDO.getByName(match.id);
          await room.init(match);
          this.initialized(match);
        } catch (error) {
          console.error(
            "Pending match initialization",
            match.id,
            String(error),
          );
        }
      }),
    );
  }
  initialized(match: Match) {
    this.store.transactionSync(() => {
      for (const p of match.players) {
        const t = this.store.kv.get<Ticket>(p.id);
        if (t?.id === match.id && t.initializing) {
          this.store.kv.put(p.id, {
            ...t,
            initializing: false,
            until: t.joined + 604800000,
          });
        }
      }
    });
    this.schedule();
  }
  act(
    p: Player,
    cmd: string,
    id: string,
    rematch: string,
    challenge?: Question[],
  ) {
    const now = Date.now(),
      kv = this.store.kv;
    return this.store.transactionSync(() => {
      this.expire(now);
      let t = kv.get<Ticket>(p.id);
      const fresh = (): Ticket => ({
        p,
        id: uuidv7(),
        joined: now,
        until: now + 60000,
        status: "waiting",
      });
      const start = (mode: Match["mode"], players: Player[]) => {
        const match: Match = {
          players,
          challenge,
          mode,
          id: uuidv7(),
          ...(mode === "daily" ? { day: dailyDay(now) } : {}),
          seed:
            mode === "daily"
              ? dailyDay(now)
              : crypto.getRandomValues(new Uint32Array(1))[0],
        };
        for (const player of players)
          kv.put(player.id, {
            ...fresh(),
            p: player,
            id: match.id,
            status: "playing",
            match,
            initializing: true,
            until: now + 10000,
          });
      };
      if (!t) {
        if (cmd === "rematch" && rematch) {
          const opponent = kv.get<Ticket>(rematch);
          if (opponent?.rematch === id) start("private", [p, opponent.p]);
          else
            t = {
              ...fresh(),
              private: true,
              rematch: id,
              until: now + 30000,
              status: "host",
            };
        }
        if (cmd === "daily") start("daily", [p]);
        if (cmd === "bot") start("fallback", [p]);
        if (cmd === "practice" || cmd === "challenge") start("practice", [p]);
        if (cmd === "join") t = fresh();
        if (cmd === "host")
          t = {
            ...fresh(),
            status: "host",
            private: true,
            until: now + 600000,
          };
        if (cmd === "invite") {
          const host = Array.from(new Map(kv.list<Ticket>()).values()).find(
            (x) => x.status === "host" && !x.rematch && x.id === id,
          );
          if (!host)
            return { error: "Undangan sudah terpakai atau kedaluwarsa." };
          t = {
            ...fresh(),
            private: true,
            status: "offer",
            id,
            other: host.p,
            until: host.until,
          };
          kv.put(host.p.id, { ...host, status: "offer", other: p });
        }
        if (t) kv.put(p.id, t);
      } else if (t.id === id && t.status !== "playing") {
        const other = t.other && kv.get<Ticket>(t.other.id);
        if (cmd === "cancel") {
          kv.delete(p.id);
          if (other?.id === id) {
            if (t.private) kv.delete(other.p.id);
            else
              kv.put(other.p.id, {
                ...fresh(),
                p: other.p,
                joined: other.joined,
              });
          }
          t = undefined;
        } else if (
          cmd === "ready" &&
          t.status === "offer" &&
          other?.id === id
        ) {
          if (other.ready)
            start(t.private ? "private" : "public", [p, other.p]);
          else kv.put(p.id, { ...t, ready: true });
        } else if (
          cmd === "fallback" &&
          t.status === "waiting" &&
          now - t.joined >= 8000
        ) {
          start("fallback", [p]);
          t = undefined;
        }
      }
      if (t?.status === "waiting") {
        const pair = Array.from(new Map(kv.list<Ticket>()).values())
          .filter((x) => x.status === "waiting" && x.p.id !== p.id)
          .sort((a, b) => a.joined - b.joined)[0];
        if (pair) {
          const oid = uuidv7();
          for (const [x, y] of [
            [t, pair],
            [pair, t],
          ])
            kv.put(x.p.id, {
              ...x,
              status: "offer",
              other: y.p,
              id: oid,
              until: now + 3000,
            });
        }
      }
      this.schedule();
      return { ticket: kv.get<Ticket>(p.id) };
    });
  }
  activeDuels() {
    const duels = new Set<string>();
    for (const [, ticket] of this.store.kv.list<Ticket>()) {
      if (ticket.status === "playing" && !ticket.initializing && ticket.match && ["public", "private", "fallback"].includes(ticket.match.mode))
        duels.add(ticket.id);
    }
    return duels.size;
  }
  finish(m: Match) {
    this.store.transactionSync(() => {
      for (const p of m.players) this.release(p.id, m.id);
    });
  }
  release(player: string, id: string) {
    if (this.store.kv.get<Ticket>(player)?.id === id)
      this.store.kv.delete(player);
  }
}
