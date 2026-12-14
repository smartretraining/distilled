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
    // Every test hits the live API; a 25-record page over a slow link
    // comfortably exceeds vitest's 5s default.
    testTimeout: 120000,
    // Reapit API keys are IP-restricted and rate-limited per client; run
    // serially rather than hammering the account from several workers.
    pool: "forks",
    poolOptions: {
      forks: {
        singleFork: true,
      },
    },
  },
};
