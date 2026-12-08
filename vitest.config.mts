import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL(".", import.meta.url));
const workspaces = ["apps/admin", "apps/marketing", "packages/ui", "packages/db", "packages/supabase"];

export default defineConfig({
  test: {
    projects: workspaces.map((workspace) => ({
      root: `${root}${workspace}`,
      plugins: [react()],
      resolve: { tsconfigPaths: true },
      test: {
        name: workspace.split("/").at(-1),
        environment: "node",
        include: ["src/**/*.test.{ts,tsx}"],
        setupFiles: [`${root}tests/setup.ts`],
        clearMocks: true,
        restoreMocks: true,
      },
    })),
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      reportsDirectory: "coverage",
      include: ["apps/*/src/**/*.{ts,tsx}", "packages/*/src/**/*.{ts,tsx}"],
      exclude: ["**/*.test.{ts,tsx}", "**/*.d.ts"],
    },
  },
});
