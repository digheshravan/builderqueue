import { defineProject } from "vitest/config";

export default defineProject({
  test: { name: "telegram", include: ["test/**/*.test.ts"], testTimeout: 20_000 },
});
