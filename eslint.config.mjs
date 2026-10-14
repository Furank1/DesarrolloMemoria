// Revisión estática de los tres paquetes: npm run lint. Solo reglas que
// detectan errores reales (variables sin uso, dependencias de hooks mal
// declaradas, promesas olvidadas en tipos); el formato no se revisa.
import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "client/test-results/**", "client/playwright-report/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      // Los nombres que empiezan con _ son descartes intencionales (por ejemplo, `_req`).
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_" }],
    },
  },
  {
    files: ["client/**/*.{ts,tsx,js}"],
    languageOptions: { globals: globals.browser },
    plugins: { "react-hooks": reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ["server/**/*.ts", "scripts/**/*.mjs", "client/*.config.ts", "client/e2e/**/*.ts"],
    languageOptions: { globals: globals.node },
  },
);
