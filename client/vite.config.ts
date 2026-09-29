/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Puertos propios para correr junto al prototipo original (5173/3000).
    // La instancia de verificación (scripts/dev-verificacion.mjs) los cambia.
    port: Number(process.env.PUERTO_CLIENTE ?? 5174),
    strictPort: true,
    proxy: {
      "/api": process.env.API_DESTINO ?? "http://localhost:3001",
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./test/setup.ts"],
    include: ["test/**/*.test.{ts,tsx}"],
  },
});
