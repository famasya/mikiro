import { bindings, defineConfig, exports, triggers } from "cf/config";
import * as entrypoint from "./edge/index.ts" with { type: "cf-worker" };
export default defineConfig(() => ({
  worker: {
    name: "mikiro",
    compatibilityDate: "2026-12-01",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint,
    env: {
      BETTER_AUTH_URL: bindings.secret(),
      BETTER_AUTH_SECRET: bindings.secret(),
      GOOGLE_CLIENT_ID: bindings.secret(),
      GOOGLE_CLIENT_SECRET: bindings.secret(),
      ADMIN_TOKEN: bindings.secret(),
      ADMIN_EMAILS: bindings.secret(),
      OPENROUTER_API_KEY: bindings.secret(),
      DB: bindings.d1({ name: "mikiro" }),
      RESULTS_QUEUE: bindings.queue({ name: "results" }),
      FACTORY_QUEUE: bindings.queue({ name: "question-factory" }),
      EVIDENCE_BUCKET: bindings.r2({ name: "mikiro-evidence" }),
    },
    exports: {
      MatchmakerDO: exports.durableObject({ storage: "sqlite" }),
      GameRoomDO: exports.durableObject({ storage: "sqlite" }),
    },
    triggers: [
      triggers.queue({
        name: "question-factory",
        maxBatchSize: 2,
        maxConcurrency: 2,
        maxBatchTimeout: 1,
        deadLetterQueue: "question-factory-dlq",
      }),
      triggers.queue({
        name: "results",
        maxBatchTimeout: 1,
        deadLetterQueue: "results-dlq",
      }),
    ],
  },
}));
