import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      "packages/*",
      "apps/web",
      "apps/worker",
      // Data-sync helpers (PR summary for the scheduled data check).
      { test: { name: "scripts", include: ["scripts/**/*.test.ts"] } },
    ],
  },
});
