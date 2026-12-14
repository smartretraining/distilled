import { resolve } from "path";
import { config } from "dotenv";

config({ path: resolve(__dirname, "../../.env") });
config({ path: resolve(__dirname, ".env") });

// Workspace packages (@distilled.cloud/dev) export their TypeScript source
// under the `bun` condition and have no build; resolve it first, as the root
// vitest.config.ts does.
const conditions = ["bun", "import", "module", "node", "default"];

export default {
  resolve: { conditions },
  ssr: { resolve: { conditions, externalConditions: conditions } },
  test: {
    include: ["test/**/*.test.ts"],
    testTimeout: 120000,
    // Rex's testing account is shared; run serially to stay friendly.
    fileParallelism: false,
    pool: "forks",
  },
};
