import { randomBytes } from "node:crypto";
import { writeFileSync, existsSync } from "node:fs";
const secret = () => randomBytes(32).toString("hex");
if (!existsSync(".dev.vars"))
  writeFileSync(
    ".dev.vars",
    `BETTER_AUTH_URL=http://localhost:5173
BETTER_AUTH_SECRET=${secret()}
ADMIN_TOKEN=${secret()}
ADMIN_EMAILS=
`,
    { mode: 0o600, flag: "wx" },
  );
