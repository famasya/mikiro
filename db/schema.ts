import {
  sqliteTable,
  text,
  integer,
  index,
  primaryKey,
} from "drizzle-orm/sqlite-core";
const id = () => text().primaryKey();
const created = () =>
  integer({ mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date());
const updated = () => created().$onUpdate(() => new Date());
export const user = sqliteTable("user", {
  id: id(),
  name: text().notNull(),
  email: text().unique().notNull(),
  emailVerified: integer({ mode: "boolean" }).notNull().default(false),
  image: text(),
  createdAt: created(),
  updatedAt: updated(),
  isAnonymous: integer({ mode: "boolean" }).default(false),
});
const userId = () =>
  text()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });
export const session = sqliteTable(
  "session",
  {
    id: id(),
    token: text().notNull().unique(),
    expiresAt: integer({ mode: "timestamp_ms" }).notNull(),
    userId: userId(),
    ipAddress: text(),
    userAgent: text(),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("session_player").on(t.userId)],
);
export const account = sqliteTable(
  "account",
  {
    id: id(),
    userId: userId(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: integer({ mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer({ mode: "timestamp_ms" }),
    scope: text(),
    password: text(),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("account_player").on(t.userId)],
);
export const verification = sqliteTable(
  "verification",
  {
    id: id(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: integer({ mode: "timestamp_ms" }).notNull(),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("verification_key").on(t.identifier)],
);
export const players = sqliteTable("players", {
  userId: userId().primaryKey(),
  player: text().notNull().unique(),
});
export const results = sqliteTable(
  "results",
  {
    id: id(),
    phase: text(),
    mode: text(),
    start: integer(),
    ended: integer(),
    payload: text(),
  },
  (t) => [index("plays").on(t.ended)],
);
export const history = sqliteTable(
  "history",
  {
    player: text().notNull(),
    match: text().notNull(),
    score: integer(),
    opponent: integer(),
  },
  (t) => [primaryKey({ columns: [t.player, t.match] })],
);
export const reports = sqliteTable(
  "reports",
  {
    player: text().notNull(),
    id: text().notNull(),
    reason: text(),
    at: integer(),
  },
  (t) => [
    primaryKey({ columns: [t.player, t.id] }),
    index("reports_version").on(t.id),
  ],
);
export const blocked = sqliteTable("blocked", { id: id() });
export const bank = sqliteTable("bank", {
  id: id(),
  prompt: text().notNull(),
  options: text().notNull(),
  correct: integer().notNull(),
  why: text(),
  icon: text(),
  difficulty: integer(),
  category: text(),
  at: integer(),
  lang: text().notNull().default("en"),
});
export const settings = sqliteTable("settings", {
  key: text().primaryKey(),
  value: text().notNull(),
});
export const events = sqliteTable("events", {
  id: id(),
  player: text(),
  kind: text(),
  at: integer(),
  ref: text(),
});

export const factoryBatches = sqliteTable("factory_batches", {
  id: id(),
  topic: text().notNull(),
  difficulty: integer().notNull(),
  languages: text().notNull(),
  model: text().notNull(),
  validator: text().notNull(),
  created: integer().notNull(),
});
export const factoryQuestions = sqliteTable(
  "factory_questions",
  {
    id: id(),
    batch: text()
      .notNull()
      .references(() => factoryBatches.id, { onDelete: "cascade" }),
    status: text().notNull(),
    content: text(),
    validation: text(),
    review: text(),
    error: text(),
    revision: integer().notNull().default(0),
    updated: integer().notNull(),
  },
  (t) => [index("factory_batch").on(t.batch)],
);
export const questionTranslations = sqliteTable(
  "question_translations",
  {
    question: text()
      .notNull()
      .references(() => bank.id, { onDelete: "cascade" }),
    lang: text().notNull(),
    prompt: text().notNull(),
    options: text().notNull(),
    why: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.question, t.lang] })],
);
