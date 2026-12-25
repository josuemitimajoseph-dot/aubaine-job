import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: ["dist/**", "node_modules/**", ".wrangler/**", "extension/**", "public/**", "scripts/**", "*.config.*"],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      // TypeScript vérifie déjà les variables inutilisées, mais ESLint repère aussi les exports orphelins.
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }],
      "@typescript-eslint/no-explicit-any": "warn",
      "no-empty": ["error", { allowEmptyCatch: true }],
      // Les expressions volontairement affectées (ex. régularisations) sont rares et relues.
      "no-cond-assign": "off",
      // Le nettoyage des caractères nuls (\u0000) dans les textes importés est intentionnel.
      "no-control-regex": "off",
    },
  },
);
