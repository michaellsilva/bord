import js from "@eslint/js";
import vitest from "@vitest/eslint-plugin";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";
import tseslint from "typescript-eslint";

const NO_MOCKS =
  "Sem mocks nos testes (AGENTS.md): use o banco e o servidor reais, e tests/fakes/ no lugar de serviços externos.";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Regras recomendadas do ESLint e do typescript-eslint para TypeScript. As que
  // usam os tipos (promessa esquecida, `any` que se espalha) leem o tsconfig.
  {
    files: ["**/*.{ts,tsx,mts}"],
    extends: [js.configs.recommended, tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true },
    },
    rules: {
      // Evento do React aceita função assíncrona: `onClick={save}`.
      "@typescript-eslint/no-misused-promises": [
        "error",
        { checksVoidReturn: { attributes: false } },
      ],
    },
  },
  {
    // Nos testes o JSON da resposta fica sem tipo de propósito: quem confere o
    // formato é o `expect`, não o compilador.
    files: ["tests/**/*.ts"],
    rules: {
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-call": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-return": "off",
    },
  },
  {
    // Nada de mock, nem no Vitest (`vi.mock`, `vi.fn`) nem no navegador.
    files: ["tests/**/*.ts"],
    plugins: { vitest },
    rules: {
      "vitest/no-restricted-vi-methods": [
        "error",
        Object.fromEntries(
          [
            "mock",
            "doMock",
            "importMock",
            "mockObject",
            "mocked",
            "hoisted",
            "fn",
            "spyOn",
            "stubGlobal",
            "stubEnv",
            "useFakeTimers",
            "setSystemTime",
          ].map((method) => [method, NO_MOCKS]),
        ),
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.property.name=/^(route|routeFromHAR|routeWebSocket)$/]",
          message: NO_MOCKS,
        },
      ],
    },
  },
  {
    // `up` e `down` são assíncronas no modelo do node-pg-migrate.
    files: ["infra/migrations/*.ts"],
    rules: { "@typescript-eslint/require-await": "off" },
  },
  // Desliga as regras de formatação do ESLint: quem formata é o Prettier.
  prettier,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-test/**",
    ".next-e2e/**",
    "test-results/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Skills de terceiros instaladas com `npx skills add`.
    ".claude/**",
  ]),
]);

export default eslintConfig;
