import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    exclude: ["functions/**", "dist/**", "node_modules/**"]
  }
});
