import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Mesmo alias "@/*" do tsconfig.json.
    alias: { "@": import.meta.dirname },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    // As suítes compartilham o mesmo banco e uma delas chega a pará-lo:
    // rodar arquivos em paralelo geraria corrida.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 90_000,
    reporters: ["verbose"],
  },
});
