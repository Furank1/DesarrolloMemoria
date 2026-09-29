import { defineConfig, devices } from "@playwright/test";

/*
 * Regresión visual: capturas de las pantallas principales en ambos temas,
 * contra la instancia de verificación (base en memoria con datos de ejemplo).
 * Se ejecuta aparte de las pruebas unitarias: npm run test:visual.
 * Para aceptar un cambio visual intencional: npm run test:visual -- --update-snapshots
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  globalSetup: "./e2e/preparar.ts",
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: "disabled", caret: "hide" },
  },
  use: {
    baseURL: "http://localhost:5175",
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
    locale: "es-CL",
    timezoneId: "America/Santiago",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: "node ../scripts/dev-verificacion.mjs",
    url: "http://localhost:5175",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
