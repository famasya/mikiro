import { betterAuth } from "better-auth";
import { anonymous } from "better-auth/plugins/anonymous";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/d1";
import { eq } from "drizzle-orm";
import * as schema from "../db/schema";
import initial from "../db/drizzle/0000_initial.sql?raw";
import bank from "../db/drizzle/0001_lowly_payback.sql?raw";
import translate from "../db/drizzle/0002_translate.sql?raw";
import factory from "../db/drizzle/0003_silent_magma.sql?raw";
import factoryReview from "../db/drizzle/0004_groovy_otto_octavius.sql?raw";
import { uuidv7 } from "../packages/uuid";
const { players } = schema;
export const database = (db: D1Database) => drizzle(db, { schema });
let initialized = false;
export async function initialize(db: D1Database) {
  if (initialized) return;
  if (import.meta.env.DEV) {
    const statements = [initial, bank, translate, factory, factoryReview]
      .flatMap((m) => m.split("--> statement-breakpoint"))
      .map((s) =>
        s
          .trim()
          .replace(
            /^CREATE (TABLE|UNIQUE INDEX|INDEX) /,
            "CREATE $1 IF NOT EXISTS ",
          ),
      );
    for (const s of statements.filter(Boolean))
      await db
        .prepare(s)
        .run()
        .catch((e) => {
          if (!/duplicate column/i.test(String(e))) throw e;
        });
  }
  initialized = true;
}
export async function identity(
  db: ReturnType<typeof database>,
  userId: string,
) {
  const row = await db.query.players.findFirst({
    where: eq(players.userId, userId),
  });
  if (row) return row.player;
  await db
    .insert(players)
    .values({ userId, player: uuidv7() })
    .onConflictDoNothing();
  return (await db.query.players.findFirst({
    where: eq(players.userId, userId),
  }))!.player;
}
export function makeAuth(env: Env, origin: string) {
  const secrets = env as Env & {
    BETTER_AUTH_SECRET?: string;
    BETTER_AUTH_URL?: string;
    GOOGLE_CLIENT_ID?: string;
    GOOGLE_CLIENT_SECRET?: string;
  };
  if (
    !secrets.BETTER_AUTH_SECRET ||
    (!import.meta.env.DEV && !secrets.BETTER_AUTH_URL)
  )
    throw Error("Konfigurasi autentikasi belum lengkap");
  const db = database(env.DB);
  return betterAuth({
    baseURL: secrets.BETTER_AUTH_URL || origin,
    secret: secrets.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: "sqlite", schema }),
    socialProviders:
      secrets.GOOGLE_CLIENT_ID && secrets.GOOGLE_CLIENT_SECRET
        ? {
            google: {
              clientId: secrets.GOOGLE_CLIENT_ID,
              clientSecret: secrets.GOOGLE_CLIENT_SECRET,
              prompt: "select_account",
            },
          }
        : {},
    emailAndPassword: {
      enabled: import.meta.env.DEV,
      minPasswordLength: 10,
      maxPasswordLength: 128,
    },
    session: { expiresIn: 2592000 },
    advanced: { ipAddress: { disableIpTracking: true } },
    plugins: [
      anonymous({
        generateName: () => "Tamu " + Math.floor(Math.random() * 900 + 100),
        async onLinkAccount({ anonymousUser, newUser }) {
          const from = anonymousUser.user.id,
            to = newUser.user.id;
          if (from === to) return;
          const old = await db.query.players.findFirst({
            where: eq(players.userId, from),
          });
          if (!old) return;
          const existing = await db.query.players.findFirst({
            where: eq(players.userId, to),
          });
          if (existing) {
            const player = existing.player;
            await env.DB.batch([
              env.DB.prepare(
                "UPDATE OR IGNORE history SET player=? WHERE player=?",
              ).bind(player, old.player),
              env.DB.prepare("DELETE FROM history WHERE player=?").bind(
                old.player,
              ),
              env.DB.prepare("UPDATE events SET player=? WHERE player=?").bind(
                player,
                old.player,
              ),
              env.DB.prepare(
                "UPDATE OR IGNORE reports SET player=? WHERE player=?",
              ).bind(player, old.player),
              env.DB.prepare("DELETE FROM reports WHERE player=?").bind(
                old.player,
              ),
              env.DB.prepare("DELETE FROM players WHERE userId=?").bind(from),
            ]);
          } else
            await db
              .update(players)
              .set({ userId: to })
              .where(eq(players.userId, from));
        },
      }),
    ],
  });
}
