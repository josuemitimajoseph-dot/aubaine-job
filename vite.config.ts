import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Sépare les bibliothèques lourdes pour un meilleur cache et des chargements parallèles.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("docx")) return "vendor-docx";
          if (id.includes("jszip")) return "vendor-jszip";
          if (id.includes("@supabase")) return "vendor-supabase";
          if (id.includes("lucide-react")) return "vendor-icons";
          if (id.includes("react") || id.includes("scheduler")) return "vendor-react";
          return "vendor";
        },
      },
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "worker/**/*.test.ts", "extension/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      reportsDirectory: "coverage",
      // Le point d'entrée HTTP du Worker (worker/index.ts) orchestre routage et
      // appels réseau : ses handlers déléguent aux modules testés ici et il reste
      // couvert par les tests de endpoints et les contrôles `smoke:live`.
      exclude: ["worker/index.ts"],
      // Seuils de non-régression : les tests unitaires couvrent la logique métier
      // (src/lib) et le Worker ; les parcours d'interface sont couverts par Playwright.
      thresholds: {
        statements: 85,
        branches: 75,
        functions: 85,
        lines: 88,
      },
    },
  },
});
