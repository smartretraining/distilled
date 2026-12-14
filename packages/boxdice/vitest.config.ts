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
    // The decode tests are offline (fixtures only). Live tests, once a
    // tenant key exists, will need the same headroom Reapit's do.
    testTimeout: 120000,
  },
};
